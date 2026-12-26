// ZENOVA PROVE IT — licence lifecycle matrix against the REAL Control Center (U)
// and the throwaway PI-TEST school stack on S (project zenova-pi-test, port 8444).
//
// Run from the repo root:
//   node scripts/prove-it/license-matrix.mjs setup-roles   # synthetic role accounts
//   node scripts/prove-it/license-matrix.mjs matrix        # licence lifecycle checks
//
// Secrets are read from untracked files and never printed. Results are written to
// tmp/prove-it/2026-12-25/matrix/results.json and a small markdown table.
import { execFileSync } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import fs from "node:fs";
import https from "node:https";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "../..");
const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, "tmp/prove-it/config.json"), "utf-8"));
const CC_CREDS = JSON.parse(fs.readFileSync(path.join(ROOT, CFG.cc_creds_file), "utf-8"));
const STATE = JSON.parse(fs.readFileSync(path.join(ROOT, CFG.school_state_file), "utf-8"));
const ROLE_FILE = path.join(ROOT, CFG.role_creds_file);
const OUT = path.join(ROOT, "tmp/prove-it/2026-12-25/matrix");
fs.mkdirSync(OUT, { recursive: true });
const MODE = process.argv[2] || "matrix";
const SSHF = path.join(ROOT, ".ssh-config.local");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const writeJson = (p, o) => fs.writeFileSync(p, JSON.stringify(o, null, 2), { mode: 0o600 });
const RESULTS = [];
const LICENSE_KEY = STATE.license_key;
const LICENSE_ID = STATE.license_id;
const SCHOOL_CODE = STATE.school_code;
const SCHOOL_DOMAIN = STATE.school_domain;
const ORIGIN = CFG.school_url;

const CA_CC = fs.readFileSync(path.join(ROOT, "deploy/certs/zenova-local-root.crt"));
const CHAIN_FILE = path.join(ROOT, "tmp/prove-it/pi-test-chain.pem");
if (!fs.existsSync(CHAIN_FILE)) {
  const pem = execFileSync("ssh", ["-F", SSHF, "s", "cat ~/zenova-pi-test/ssl/fullchain.pem"], { encoding: "utf-8" });
  fs.writeFileSync(CHAIN_FILE, pem, { mode: 0o600 });
}
const CA_SCHOOL = fs.readFileSync(CHAIN_FILE);

function rec(step, title, ok, detail = "") {
  RESULTS.push({ step, title, ok: !!ok, detail: String(detail).slice(0, 400) });
  console.log(`${ok ? "PASS" : "FAIL"} [${step}] ${title}${detail ? " -- " + String(detail).slice(0, 240) : ""}`);
}

// ---------- TOTP (server clock) ----------
function b32(secret) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of secret.replace(/=+$/, "").toUpperCase()) bits += A.indexOf(ch).toString(2).padStart(5, "0");
  const out = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(out);
}
function totp(secret, epochMs) {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(Math.floor(epochMs / 1000 / 30)));
  const d = createHmac("sha1", b32(secret)).update(buf).digest();
  const o = d[d.length - 1] & 15;
  return ((d.readUInt32BE(o) & 0x7fffffff) % 1000000).toString().padStart(6, "0");
}
let clockSkewMs = 0;
function serverNow() {
  return Date.now() + clockSkewMs;
}

// ---------- raw HTTPS ----------
function request({ ip, port, servername, ca, method, urlPath, body, headers = {} }) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? null : JSON.stringify(body);
    const req = https.request(
      {
        host: ip, port, servername, path: urlPath, method, ca, rejectUnauthorized: true,
        headers: {
          Host: servername, ...(payload ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) } : {}), ...headers,
        },
      },
      (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => {
          let parsed = {};
          try { parsed = data ? JSON.parse(data) : {}; } catch { parsed = { raw: data.slice(0, 300) }; }
          resolve({ status: res.statusCode, body: parsed, setCookie: res.headers["set-cookie"] || [], headers: res.headers });
        });
      },
    );
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}
const ccReq = (method, p, body, token) =>
  request({ ip: CFG.cc_ip, port: 443, servername: "www.control.zenova.test", ca: CA_CC, method, urlPath: `/api/v1${p}`, body, headers: token ? { Authorization: `Bearer ${token}` } : {} });
const schRaw = (method, p, body, headers = {}) =>
  request({ ip: CFG.school_ip, port: CFG.school_https_port, servername: CFG.school_host, ca: CA_SCHOOL, method, urlPath: `/api/v1${p}`, body, headers });

// Clock skew from the Control Center's Date header.
async function measureSkew() {
  const r = await request({ ip: CFG.cc_ip, port: 443, servername: "www.control.zenova.test", ca: CA_CC, method: "GET", urlPath: "/api/v1/health/live" });
  const server = r.headers.date ? Date.parse(r.headers.date) : NaN;
  if (!Number.isNaN(server)) clockSkewMs = server - Date.now();
  return r;
}

// ---------- Control Center admin ----------
async function ccLogin(password = CC_CREDS.password, code = null) {
  const body = { email: CC_CREDS.email, password };
  if (code !== null) body.totp_code = code;
  const r = await ccReq("POST", "/auth/login", body);
  return { status: r.status, token: r.body.access_token, body: r.body };
}
async function ccToken() {
  const code = totp(CC_CREDS.totp_secret, serverNow());
  const r = await ccLogin(CC_CREDS.password, code);
  if (r.status !== 200 || !r.token) throw new Error(`CC login failed: ${r.status} ${JSON.stringify(r.body).slice(0, 120)}`);
  return r.token;
}

// ---------- School API (cookie + CSRF) ----------
let csrf = null;
let csrfCookie = null;
async function ensureCsrf() {
  if (csrf) return;
  const r = await schRaw("GET", "/auth/csrf-token", undefined, {});
  csrf = r.body.csrf_token;
  const c = r.setCookie.find((x) => x.startsWith("csrf_token="));
  csrfCookie = c ? c.split(";")[0] : `csrf_token=${csrf}`;
}
function tokenFrom(res) {
  for (const c of res.setCookie) {
    const m = /^access_token=([^;]+)/.exec(c);
    if (m) return decodeURIComponent(m[1]);
  }
  return res.body?.access_token || null;
}
async function schLogin(email, password, extra = {}) {
  await ensureCsrf();
  const r = await schRaw("POST", "/auth/login", { email, password, ...extra }, {
    Cookie: csrfCookie, "X-CSRF-Token": csrf, Origin: ORIGIN,
  });
  return { status: r.status, token: tokenFrom(r), body: r.body, setCookie: r.setCookie };
}
async function schApi(method, p, body, token) {
  await ensureCsrf();
  const headers = { Cookie: [csrfCookie, token ? `access_token=${token}` : null].filter(Boolean).join("; ") };
  if (method !== "GET") {
    headers["X-CSRF-Token"] = csrf;
    headers.Origin = ORIGIN;
  }
  return schRaw(method, p, body, headers);
}

// ---------- ssh helpers on S (test stack only) ----------
function sshS(script, timeout = 120000) {
  return execFileSync("ssh", ["-F", SSHF, "s", "bash -s"], { input: script, encoding: "utf-8", timeout });
}
function sPy(code, timeout = 120000) {
  const b64 = Buffer.from(code).toString("base64");
  const script = `set -e
cd ~/zenova-pi-test
docker compose exec -T -e B64='${b64}' backend sh -c 'tr "\\0" "\\n" < /proc/1/environ | grep -E "^(SSL_CERT_FILE|REQUESTS_CA_BUNDLE|LICENSE_SERVER_URL|ZENOVA_AUTHORITY_URLS|ZENOVA_EXTRA_CA_FILE|REDIS_URL|DATABASE_URL|SCHOOL_ID|ZENOVA_LICENSE_KEY|SYNC_SECRET)=" | sed "s/^/export /" > /tmp/zenova-exec.env; . /tmp/zenova-exec.env; echo "$B64" | base64 -d > /tmp/zenova_exec.py; PYTHONPATH=/app python /tmp/zenova_exec.py'
`;
  return sshS(script, timeout);
}
function piPsql(sql) {
  const b64 = Buffer.from(sql).toString("base64");
  const script = `set -e
cd ~/zenova-pi-test
docker compose exec -T -e SQLB64='${b64}' db sh -c 'echo "$SQLB64" | base64 -d | psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At'
`;
  return sshS(script).trim();
}
function clearRl() {
  try {
    sPy(`from app.core.redis_client import get_redis
r = get_redis()
for k in r.scan_iter("ratelimit:*"):
    r.delete(k)
print("RL-CLEARED")`);
  } catch { /* best effort */ }
}
function sHeartbeat() {
  const out = sPy(`import json
from app.database import SessionLocal
from app.services.heartbeat_service import send_heartbeat
db = SessionLocal()
r = send_heartbeat(db)
print("HEARTBEAT " + json.dumps(r, default=str)[:700])`);
  const line = out.split("\n").find((l) => l.startsWith("HEARTBEAT "));
  if (!line) throw new Error("no HEARTBEAT line: " + out.slice(-200));
  return JSON.parse(line.slice(10));
}
const CHECK_KEYS = ["valid", "restrict_nfc", "restrict_qr", "restrict_import", "restrict_id_card", "message", "policy_rejected", "features", "expires_at", "valid_until", "status"];
function sCheck() {
  const out = sPy(`import json
from app.database import SessionLocal
from app.services import license_crypto as lc
db = SessionLocal()
lc.invalidate_license_cache()
r = lc.validate_license_at_startup(db)
db.commit()
keys = ${JSON.stringify(CHECK_KEYS)}
print("CHECK " + json.dumps({k: r.get(k) for k in keys if k in r}, default=str))`);
  const line = out.split("\n").find((l) => l.startsWith("CHECK "));
  if (!line) throw new Error("no CHECK line: " + out.slice(-300));
  return JSON.parse(line.slice(6));
}
function sLogs(n = 400) {
  return sshS(`cd ~/zenova-pi-test && docker compose logs --tail=${n} backend 2>&1 | tail -${n}\n`);
}

// ---------- role accounts ----------
async function setupRoles() {
  const admin = await schLogin(STATE.admin_email, STATE.admin_password);
  if (admin.status !== 200 || !admin.token) throw new Error(`school admin login failed: ${admin.status} ${JSON.stringify(admin.body).slice(0, 200)}`);
  const adminTok = admin.token;
  const creds = fs.existsSync(ROLE_FILE) ? JSON.parse(fs.readFileSync(ROLE_FILE, "utf-8")) : {};
  const save = () => writeJson(ROLE_FILE, creds);
  const newPassword = () => "Synth-" + randomBytes(6).toString("base64url") + "!7Q";
  const schoolId = sPy(`import json
print("SCHOOLID " + json.load(open("/data/server_id.json"))["school_id"])`).split("SCHOOLID ")[1].trim().split("\n")[0];
  rec("roles", "School identity readable", !!schoolId, `school_id=${schoolId}`);
  const rolesRes = await schApi("GET", "/roles", undefined, adminTok);
  const roleId = Object.fromEntries((rolesRes.body || []).map((r) => [r.name, r.id]));
  rec("roles", "Role list from the school API", rolesRes.status === 200, Object.keys(roleId).join(","));

  const specs = [
    ["REGISTRAR", "registrar@pi-test.zenova.app", "Synth Registrar"],
    ["FINANCE", "finance@pi-test.zenova.app", "Synth Finance"],
    ["DIRECTOR", "director@pi-test.zenova.app", "Synth Director"],
  ];
  for (const [role, email, fullName] of specs) {
    creds[role] ||= { email, role, password: newPassword() };
    save();
    if (creds[role].created) { rec("roles", `Create ${role} account`, true, "already exists"); continue; }
    clearRl();
    const r = await schApi("POST", "/staff", { full_name: fullName, email, phone: "+2519000000" + (10 + specs.findIndex((s) => s[0] === role)), role_name: role, password: creds[role].password }, adminTok);
    creds[role].created = r.status < 300;
    save();
    rec("roles", `Create ${role} account`, r.status < 300, `status ${r.status}`);
  }
  // TEACHER
  creds.TEACHER ||= { email: "teacher@pi-test.zenova.app", role: "TEACHER", password: newPassword() };
  save();
  if (!creds.TEACHER.created) {
    clearRl();
    const r = await schApi("POST", "/teachers", { full_name: "Synth Teacher", email: creds.TEACHER.email, phone: "+251900000099", password: creds.TEACHER.password }, adminTok);
    creds.TEACHER.created = r.status < 300;
    save();
    rec("roles", "Create TEACHER account", r.status < 300, `status ${r.status}`);
  } else rec("roles", "Create TEACHER account", true, "already exists");

  // PARENT portal account
  creds.PARENT ||= { email: "parent@pi-test.zenova.app", role: "PARENT", password: newPassword() };
  save();
  if (!creds.PARENT.user_id) {
    clearRl();
    let r = await schApi("POST", "/auth/register", { email: creds.PARENT.email, password: creds.PARENT.password, full_name: "Synth Parent", phone: "+251900000011", role_id: roleId.PARENT, school_id: schoolId }, null);
    let userId = r.body?.id;
    if (r.status === 409) {
      const me = await schLogin(creds.PARENT.email, creds.PARENT.password);
      const meRes = await schApi("GET", "/auth/me", undefined, me.token);
      userId = meRes.body?.id;
    }
    if (!userId) throw new Error(`parent register -> ${r.status} ${JSON.stringify(r.body).slice(0, 160)}`);
    const pr = await schApi("POST", "/parents", { full_name: "Synth Parent", relationship: "father", phone_1: "+251900000011" }, adminTok);
    if (pr.status !== 201) throw new Error(`parent create -> ${pr.status} ${JSON.stringify(pr.body).slice(0, 160)}`);
    creds.PARENT.parent_id = pr.body.id;
    creds.PARENT.user_id = userId;
    save();
    const link = await schApi("PATCH", `/parents/${creds.PARENT.parent_id}`, { user_id: userId }, adminTok);
    if (link.status >= 300) piPsql(`UPDATE parents SET user_id='${userId}' WHERE id='${creds.PARENT.parent_id}'`);
    rec("roles", "Create + link PARENT portal account", true, `register ${r.status}, link ${link.status}`);
  } else rec("roles", "PARENT portal account", true, "already exists");

  // STUDENT portal account
  creds.STUDENT ||= { email: "student@pi-test.zenova.app", role: "STUDENT", password: newPassword() };
  save();
  if (!creds.STUDENT.user_id) {
    clearRl();
    let r = await schApi("POST", "/auth/register", { email: creds.STUDENT.email, password: creds.STUDENT.password, full_name: "Synth Student", phone: "+251900000012", role_id: roleId.STUDENT, school_id: schoolId }, null);
    let userId = r.body?.id;
    if (r.status === 409) {
      const me = await schLogin(creds.STUDENT.email, creds.STUDENT.password);
      const meRes = await schApi("GET", "/auth/me", undefined, me.token);
      userId = meRes.body?.id;
    }
    if (!userId) throw new Error(`student register -> ${r.status} ${JSON.stringify(r.body).slice(0, 160)}`);
    const sr = await schApi("POST", "/students", { first_name: "Synth", last_name: "Student", gender: "male", date_of_birth: "2010-01-01" }, adminTok);
    if (sr.status !== 201) throw new Error(`student create -> ${sr.status} ${JSON.stringify(sr.body).slice(0, 160)}`);
    creds.STUDENT.student_id = sr.body.id;
    creds.STUDENT.user_id = userId;
    save();
    rec("roles", "Create + link STUDENT portal account", true, `register ${r.status}, student ${sr.status}`);
  } else rec("roles", "STUDENT portal account", true, "already exists");
  // Idempotent link (safe to repeat on a re-run).
  if (creds.STUDENT.user_id && creds.STUDENT.student_id) {
    piPsql(`UPDATE students SET user_id='${creds.STUDENT.user_id}' WHERE id='${creds.STUDENT.student_id}'`);
    rec("roles", "STUDENT portal login linked to the student profile", true, "updated");
  }

  // FINANCE requires MFA: bootstrap it now so the browser tour can sign in with TOTP.
  if (!creds.FINANCE.mfa_secret) {
    clearRl();
    let r = await schLogin(creds.FINANCE.email, creds.FINANCE.password, {});
    if (r.body.mfa_setup_required) {
      const setup = await schApi("POST", "/auth/mfa/bootstrap/setup", { mfa_token: r.body.mfa_token }, null);
      creds.FINANCE.mfa_secret = setup.body.secret;
      save();
      const code = totp(creds.FINANCE.mfa_secret, serverNow());
      const ver = await schApi("POST", "/auth/mfa/bootstrap/verify", { mfa_token: r.body.mfa_token, code }, null);
      rec("roles", "FINANCE MFA bootstrap", ver.status === 200, `verify ${ver.status}`);
    } else {
      rec("roles", "FINANCE MFA bootstrap", false, `unexpected login reply: ${JSON.stringify(r.body).slice(0, 120)}`);
    }
  }
  rec("roles", "Synthetic role accounts ready", true, "saved to untracked tmp/prove-it/pi_role_creds.json");
}

// ---------- licence matrix ----------
async function matrix() {
  const health = await measureSkew();
  rec("1", "Control Center /health/live 200 {status:ok}", health.status === 200 && health.body.status === "ok", JSON.stringify(health.body));
  const ready = await ccReq("GET", "/health/ready");
  rec("1b", "Control Center /health/ready database ok", ready.status === 200 && ready.body.database === "ok", JSON.stringify(ready.body));
  // CC auth
  const wrongPw = await ccLogin("Wrong-" + randomBytes(4).toString("hex"), null);
  rec("2a", "CC login with a wrong password is refused (401)", wrongPw.status === 401, `status ${wrongPw.status}`);
  const wrongTotp = await ccLogin(CC_CREDS.password, "000000");
  rec("2b", "CC login with a wrong authenticator code is refused (401)", wrongTotp.status === 401, `status ${wrongTotp.status}`);
  const token = await ccToken();
  const svc = await ccReq("GET", "/health/services", undefined, token);
  rec("1c", "Service health: license server reachable", svc.status === 200 && svc.body.license_server?.reachable === true, `database=${svc.body.database} ls_reachable=${svc.body.license_server?.reachable}`);
  const me = await ccReq("GET", "/auth/me", undefined, token);
  rec("2c", "CC admin login with password + TOTP code works", me.status === 200 && me.body.mfa_enabled === true, `mfa_enabled=${me.body.mfa_enabled} recovery_left=${me.body.recovery_codes_remaining}`);
  const noTok = await ccReq("GET", "/customers", undefined, null);
  rec("2d", "CC admin API refuses requests without a token (401)", noTok.status === 401, `status ${noTok.status}`);

  // School login + initial licence state
  clearRl();
  const admin = await schLogin(STATE.admin_email, STATE.admin_password);
  rec("3a", "School admin login works", admin.status === 200 && !!admin.token, `status ${admin.status}`);
  const schTok = admin.token;
  const st0 = await schApi("GET", "/licenses/status/current", undefined, schTok);
  const chk0 = sCheck();
  rec("3b", "School licence status: active, not expired; QR allowed, NFC not included", st0.status === 200 && st0.body.status === "active" && st0.body.is_expired === false && chk0.valid === true && chk0.features?.qr === true && chk0.features?.nfc === false, `api_status=${st0.body.status} is_expired=${st0.body.is_expired} features=${JSON.stringify(chk0.features)}`);
  rec("3c", "School licence status response does not contain the licence key", !("key" in st0.body) && !JSON.stringify(st0.body).includes(LICENSE_KEY), `keys=${Object.keys(st0.body).slice(0, 12).join(",")}`);

  // NFC gate (nfc=false)
  const nfc1 = await schApi("GET", "/nfc/card/PI-NOPE-0001", undefined, schTok);
  rec("4a", "NFC blocked by feature gate (403, clear message, not 500)", nfc1.status === 403 && /does not include nfc/i.test(JSON.stringify(nfc1.body)), `status ${nfc1.status} msg=${(nfc1.body.detail || nfc1.body.message || JSON.stringify(nfc1.body)).slice(0, 110)}`);
  const nfc1b = await schApi("POST", "/nfc/validate", { uid: "PI-NOPE-0001" }, schTok);
  rec("4b", "NFC validate endpoint blocked too (403)", nfc1b.status === 403, `status ${nfc1b.status}`);

  // Enable NFC in the Control Center -> heartbeat -> works
  const patch = await ccReq("PATCH", `/licenses/${LICENSE_ID}`, { features: { qr: true, nfc: true, import: true, id_card: false } }, token);
  rec("4c", "Enable NFC in the Control Center licence (PATCH features)", patch.status === 200 && patch.body.features?.nfc === true, `status ${patch.status} features=${JSON.stringify(patch.body.features)}`);
  const hb1 = sHeartbeat();
  const chk1 = sCheck();
  rec("4d", "Heartbeat delivers NFC=true to the school", chk1.restrict_nfc === false && chk1.features?.nfc === true, `restrict_nfc=${chk1.restrict_nfc} hb=${JSON.stringify(hb1).slice(0, 90)}`);
  const nfc2 = await schApi("GET", "/nfc/card/PI-NOPE-0001", undefined, schTok);
  rec("4e", "NFC endpoint is no longer blocked after the toggle (not 403)", nfc2.status !== 403 && nfc2.status < 500, `status ${nfc2.status} msg=${(nfc2.body.detail || nfc2.body.message || "").slice(0, 80)}`);

  // Restore NFC=false
  await ccReq("PATCH", `/licenses/${LICENSE_ID}`, { features: { qr: true, nfc: false, import: true, id_card: false } }, token);
  sHeartbeat();
  const chk2 = sCheck();
  const nfc3 = await schApi("GET", "/nfc/card/PI-NOPE-0001", undefined, schTok);
  rec("4f", "NFC off again: gate blocks (403) after heartbeat", chk2.restrict_nfc === true && nfc3.status === 403, `restrict_nfc=${chk2.restrict_nfc} nfc_status=${nfc3.status}`);

  // Suspend -> block message, data kept -> Resume
  const before = piPsql("select count(*) from students");
  const susp = await ccReq("POST", `/licenses/${LICENSE_ID}/suspend`, undefined, token);
  rec("5a", "Suspend licence in the Control Center", susp.status === 200 && susp.body.status === "suspended", `status ${susp.status} ${susp.body.status}`);
  const hb2 = sHeartbeat();
  const chk3 = sCheck();
  rec("5b", "Heartbeat carries the suspend directive", String(hb2.control?.suspend) === "True" || hb2.control?.suspend === true, `control=${JSON.stringify(hb2.control).slice(0, 120)}`);
  rec("5c", "School reports licence invalid + restricted with a clear message", chk3.valid === false && /suspend/i.test(String(chk3.message)), `valid=${chk3.valid} msg=${String(chk3.message).slice(0, 90)}`);
  const stuSusp = await schApi("POST", "/students", { first_name: "Blocked", last_name: "Write", gender: "male", date_of_birth: "2011-01-01" }, schTok);
  rec("5d", "Suspended school blocks writes with a clear message (view only)", stuSusp.status === 403 && /view only|suspend/i.test(JSON.stringify(stuSusp.body)), `status ${stuSusp.status} msg=${(stuSusp.body.detail || stuSusp.body.message || "").slice(0, 100)}`);
  rec("5e", "Data is kept while suspended", piPsql("select count(*) from students") === before, `students before=${before} after=${piPsql("select count(*) from students")}`);
  const res = await ccReq("POST", `/licenses/${LICENSE_ID}/activate`, undefined, token);
  rec("5f", "Resume (activate) licence in the Control Center", res.status === 200 && res.body.status === "active", `status ${res.status} ${res.body.status}`);
  sHeartbeat();
  const chk4 = sCheck();
  const stuRes = await schApi("GET", "/students?limit=1", undefined, schTok);
  rec("5g", "Resume: school valid again and API answers 200", chk4.valid === true && stuRes.status === 200, `valid=${chk4.valid} students=${stuRes.status}`);

  // Extend / renew
  const renew1 = await ccReq("POST", `/licenses/${LICENSE_ID}/renew`, { expires_at: "2028-06-30T23:59:59Z" }, token);
  rec("6a", "Extend (renew) licence in the Control Center", renew1.status === 200 && String(renew1.body.expires_at).startsWith("2028-06-30"), `status ${renew1.status} expires=${String(renew1.body.expires_at).slice(0, 19)}`);
  sHeartbeat();
  const chk5 = sCheck();
  const ccLic = await ccReq("GET", `/licenses/${LICENSE_ID}`, undefined, token);
  rec("6b", "Renewal reaches the licence server and the school", chk5.valid === true && String(ccLic.body.expires_at).startsWith("2028-06-30"), `school_valid=${chk5.valid} cc_expires=${String(ccLic.body.expires_at).slice(0, 19)}`);

  // Expire -> restriction (set expiry 70 s ahead, wait, heartbeat)
  const soon = new Date(Date.now() + 70_000).toISOString().replace(/\.\d+Z$/, "Z");
  const renewSoon = await ccReq("POST", `/licenses/${LICENSE_ID}/renew`, { expires_at: soon }, token);
  rec("6c", "Set a short expiry to test expiry handling", renewSoon.status === 200, `status ${renewSoon.status}`);
  await sleep(80000);
  const hb3 = sHeartbeat();
  const chk6 = sCheck();
  rec("6d", "After expiry the school is restricted with a clear message", chk6.valid === false && /expir/i.test(String(chk6.message)), `valid=${chk6.valid} msg=${String(chk6.message).slice(0, 90)} hb_suspend=${JSON.stringify(hb3.control?.suspend)}`);
  const stuExp = await schApi("POST", "/students", { first_name: "Blocked", last_name: "Expired", gender: "male", date_of_birth: "2011-01-01" }, schTok);
  rec("6d2", "Expired licence blocks writes with 403 and a clear message", stuExp.status === 403 && /view only|expir/i.test(JSON.stringify(stuExp.body)), `status ${stuExp.status} msg=${(stuExp.body.detail || stuExp.body.message || "").slice(0, 110)}`);
  const renewBack = await ccReq("POST", `/licenses/${LICENSE_ID}/renew`, { expires_at: "2028-06-30T23:59:59Z" }, token);
  sHeartbeat();
  const chk7 = sCheck();
  rec("6e", "Renewing back to a future date restores the school", renewBack.status === 200 && chk7.valid === true, `valid=${chk7.valid} msg=${String(chk7.message).slice(0, 80)}`);

  // Wrong key / other school / tampered / fingerprint
  const wrongKey = LICENSE_KEY.slice(0, 12) + "XXXXXX" + LICENSE_KEY.slice(18);
  const vWrong = await ccReq("POST", "/licenses/validate-public", { license_key: wrongKey, school_id: SCHOOL_CODE, domain: SCHOOL_DOMAIN });
  rec("7a", "Wrong licence key is refused", vWrong.status === 200 && vWrong.body.valid === false, `valid=${vWrong.body.valid} msg=${vWrong.body.message}`);
  const vOther = await ccReq("POST", "/licenses/validate-public", { license_key: LICENSE_KEY, school_id: "HS1-R2", domain: SCHOOL_DOMAIN });
  rec("7b", "Our key with another school's code is refused", vOther.status === 200 && vOther.body.valid === false, `valid=${vOther.body.valid} msg=${vOther.body.message}`);
  const tampered = LICENSE_KEY.slice(0, -1) + (LICENSE_KEY.endsWith("A") ? "B" : "A");
  const vTampered = await ccReq("POST", "/licenses/validate-public", { license_key: tampered, school_id: SCHOOL_CODE, domain: SCHOOL_DOMAIN });
  rec("7c", "Tampered licence key is refused", vTampered.status === 200 && vTampered.body.valid === false, `valid=${vTampered.body.valid} msg=${vTampered.body.message}`);
  const vFp = await ccReq("POST", "/licenses/validate-public", { license_key: LICENSE_KEY, school_id: SCHOOL_CODE, domain: SCHOOL_DOMAIN, machine_fingerprint: "f".repeat(64) });
  rec("7d", "Same key with a different machine fingerprint is refused", vFp.status === 200 && vFp.body.valid === false, `valid=${vFp.body.valid} msg=${vFp.body.message || vFp.body.detail}`);
  const vGood = await ccReq("POST", "/licenses/validate-public", { license_key: LICENSE_KEY, school_id: SCHOOL_CODE, domain: SCHOOL_DOMAIN });
  rec("7e", "The real key for the right school is valid", vGood.status === 200 && vGood.body.valid === true, `valid=${vGood.body.valid} msg=${vGood.body.message}`);

  // Audit log
  const audit = await ccReq("GET", "/licenses/audit?limit=200", undefined, token);
  const events = audit.body.events || [];
  const actions = new Set(events.map((e) => e.action));
  const need = ["license.issue", "license.suspend", "license.activate", "license.renew"];
  const missing = need.filter((a) => !actions.has(a));
  const hasWhoWhen = events.length > 0 && events.every((e) => e.actor && e.created_at);
  rec("8a", "Audit log records who/when for licence actions", missing.length === 0 && hasWhoWhen, `events=${events.length} actions=${[...actions].filter((a) => a.startsWith("license") || a.startsWith("school")).join(",")}`);
  const auditText = JSON.stringify(events);
  rec("8b", "Audit log does not expose the licence key", !auditText.includes(LICENSE_KEY), `events=${events.length}`);
  rec("8c", "Audit log contains no full licence key at all (old rows redacted too)", !/ZNV-[A-Za-z0-9-]{20,}/.test(auditText), `RAWKEY_MATCHES=${((auditText.match(/ZNV-[A-Za-z0-9-]{20,}/g) || []).length)}`);
  const ccList = await ccReq("GET", "/licenses?limit=200", undefined, token);
  const myRow = (ccList.body.items || []).find((x) => x.id === LICENSE_ID);
  rec("8d", "CC licence list returns a masked key, not the raw key", ccList.status === 200 && !!myRow && myRow.license_key.includes("…") && !JSON.stringify(ccList.body).includes(LICENSE_KEY), `status ${ccList.status} key=${myRow?.license_key || "missing"}`);
  const ccDet = await ccReq("GET", `/licenses/${LICENSE_ID}`, undefined, token);
  rec("8e", "CC licence detail returns a masked key, not the raw key", ccDet.status === 200 && String(ccDet.body.license_key || "").includes("…") && !JSON.stringify(ccDet.body).includes(LICENSE_KEY), `status ${ccDet.status} key=${ccDet.body.license_key}`);

  // Secrets in school logs
  const logs = sLogs(600);
  rec("9", "School backend logs do not contain the licence key or the admin password", !logs.includes(LICENSE_KEY) && !logs.includes(STATE.admin_password), `log bytes=${logs.length}`);

  // Revoke (last: permanent)
  const rev = await ccReq("POST", `/licenses/${LICENSE_ID}/revoke`, undefined, token);
  rec("10a", "Revoke licence in the Control Center", rev.status === 200 && rev.body.status === "revoked", `status ${rev.status} ${rev.body.status}`);
  const hb4 = sHeartbeat();
  const chk8 = sCheck();
  rec("10b", "School is blocked after revoke with a clear message", chk8.valid === false && /revoke/i.test(String(chk8.message)), `valid=${chk8.valid} msg=${String(chk8.message).slice(0, 90)}`);
  const vRevoked = await ccReq("POST", "/licenses/validate-public", { license_key: LICENSE_KEY, school_id: SCHOOL_CODE, domain: SCHOOL_DOMAIN });
  rec("10c", "Revoked key no longer validates", vRevoked.status === 200 && vRevoked.body.valid === false, `valid=${vRevoked.body.valid} msg=${vRevoked.body.message}`);
}

async function postChecks() {
  // Run after the matrix: the PI-TEST licence is revoked, so the school is in
  // view-only mode. Confirms the status payload shape and that writes are blocked.
  await measureSkew();
  clearRl();
  const admin = await schLogin(STATE.admin_email, STATE.admin_password);
  const tok = admin.token;
  rec("p1", "School admin login still works after revoke (reads allowed)", admin.status === 200 && !!tok, `status ${admin.status}`);
  const st = await schApi("GET", "/licenses/status/current", undefined, tok);
  rec("p2", "Status payload shape: status / is_expired / valid_until present", st.status === 200 && "status" in st.body && "is_expired" in st.body && "valid_until" in st.body, `keys=${Object.keys(st.body).slice(0, 10).join(",")} status=${st.body.status} is_expired=${st.body.is_expired}`);
  const exposesKey = "key" in st.body || JSON.stringify(st.body).includes(LICENSE_KEY);
  rec("p3", "Status payload does NOT expose the raw licence key (P1 fixed)", !exposesKey, exposesKey ? "FINDING: /licenses/status/current returns the raw licence key to an authenticated user" : "no key in payload");
  rec("p2b", "Revoked licence: status API reports the live state, not the stale local row", st.body.status === "revoked" && st.body.valid === false && /revoke/i.test(String(st.body.message || "").toLowerCase()), `status=${st.body.status} valid=${st.body.valid} msg=${String(st.body.message || "").slice(0, 80)}`);
  const chk = sCheck();
  rec("p4", "Revoked licence: school invalid, message names the revoke", chk.valid === false && /revoke/i.test(String(chk.message)), `valid=${chk.valid} msg=${String(chk.message).slice(0, 80)}`);
  const write = await schApi("POST", "/students", { first_name: "Blocked", last_name: "Write", gender: "male", date_of_birth: "2011-01-01" }, tok);
  rec("p5", "View-only mode blocks a write with 403 and a clear message", write.status === 403 && /view only|revoke|suspend|licen/i.test(JSON.stringify(write.body)), `status ${write.status} msg=${(write.body.detail || write.body.message || JSON.stringify(write.body)).slice(0, 120)}`);
  const read = await schApi("GET", "/students?limit=1", undefined, tok);
  rec("p6", "Reads stay allowed in view-only mode (data is kept visible)", read.status === 200, `status ${read.status}`);
}

async function main() {
  try {
    if (MODE === "setup-roles") await setupRoles();
    else if (MODE === "matrix") await matrix();
    else if (MODE === "post") await postChecks();
    else throw new Error(`unknown mode ${MODE}`);
  } catch (e) {
    rec("x", "run aborted", false, e.message.split("\n").slice(0, 2).join(" | "));
    process.exitCode = 1;
  }
  const safe = JSON.stringify(RESULTS, null, 2).split(LICENSE_KEY).join("<licence-key-redacted>");
  fs.writeFileSync(path.join(OUT, `results-${MODE}.json`), safe);
  const md = ["| Step | Check | Result | Detail |", "|---|---|---|---|", ...RESULTS.map((r) => `| ${r.step} | ${r.title.replace(/\|/g, "/")} | ${r.ok ? "PASS" : "FAIL"} | ${r.detail.replace(/\|/g, "/")} |`)].join("\n");
  fs.writeFileSync(path.join(OUT, `results-${MODE}.md`), md + "\n");
  const failed = RESULTS.filter((r) => !r.ok).length;
  console.log(`EVIDENCE matrix/${MODE} — ${RESULTS.length - failed}/${RESULTS.length} passed`);
}

main();
