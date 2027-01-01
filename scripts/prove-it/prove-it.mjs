// ZENOVA PROVE IT — visible browser evidence on W (Windows).
//
// Headed system Chrome. NO ignoreHTTPSErrors. The browser reaches the .test names
// with Chromium's own host resolver rules and trusts ONLY the ZENOVA local root CA
// by its SPKI pin, because the agent must not edit W's hosts file or certificate
// store (the missing system trust is reported as a finding).
//
// Run from the repo root:
//   node scripts/prove-it/prove-it.mjs <phase> [--keep-open]
// phases: bootstrap | cc-pages | activate | roles | final
//
// Secrets (passwords, TOTP secrets, recovery codes, licence keys) are read from
// untracked files in tmp/prove-it/ and never printed. Screenshots mask licence
// keys, the MFA setup key and recovery codes in the page DOM first.
import { execFileSync } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "../../frontend/node_modules/playwright/index.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "../..");
const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, "tmp/prove-it/config.json"), "utf-8"));
const PHASE = process.argv[2] || "bootstrap";
const KEEP_OPEN = process.argv.includes("--keep-open");
const OUT = path.join(ROOT, CFG.out_dir, PHASE);
fs.mkdirSync(OUT, { recursive: true });
const CREDS_PATH = path.join(ROOT, CFG.cc_creds_file);
const SCHOOL_PATH = path.join(ROOT, CFG.school_state_file);
const RESULTS = [];
let shotNo = 0;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const writeJson = (p, obj) => fs.writeFileSync(p, JSON.stringify(obj, null, 2), { mode: 0o600 });
const readJson = (p) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf-8")) : null);

function record(step, title, ok, detail = "") {
  const row = { step, title, ok: !!ok, detail: String(detail).slice(0, 500), at: new Date().toISOString() };
  RESULTS.push(row);
  console.log(`${ok ? "PASS" : "FAIL"} [${step}] ${title}${detail ? " -- " + String(detail).slice(0, 180) : ""}`);
}

function spkiPin() {
  const pem = path.join(ROOT, "deploy/certs/zenova-local-root.crt");
  const out = execFileSync("bash", ["-c", `openssl x509 -in "${pem}" -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | openssl enc -base64`], { encoding: "utf-8" });
  return out.trim();
}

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
function serverNowMs() {
  // W's clock can differ from U; TOTP must be computed on the server clock.
  try {
    const sec = execFileSync("ssh", ["-F", path.join(ROOT, ".ssh-config.local"), "u", "date +%s"], { encoding: "utf-8", timeout: 15000 }).trim();
    return Number(sec) * 1000;
  } catch {
    return Date.now();
  }
}

async function banner(page, text) {
  await page.evaluate((t) => {
    let el = document.getElementById("__pi_banner");
    if (!el) {
      el = document.createElement("div");
      el.id = "__pi_banner";
      el.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:2147483647;background:#1e3a8a;color:#fff;font:600 15px system-ui;padding:8px 14px;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.35)";
      document.body.appendChild(el);
    }
    el.textContent = t;
  }, text).catch(() => {});
}

// Mask licence keys, TOTP setup secret and recovery codes in the page DOM so they
// never appear in a screenshot.
async function maskSecrets(page) {
  await page.evaluate(() => {
    const repl = (s) => s.replace(/ZNV-[A-Za-z0-9-]{10,}/g, (m) => m.slice(0, 8) + "••••••••••••••••");
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) if (n.nodeValue && n.nodeValue.includes("ZNV-")) n.nodeValue = repl(n.nodeValue);
    const keyEl = document.getElementById("mfa-setup-key");
    if (keyEl) keyEl.textContent = "•••••••• (hidden in screenshot)";
    document.querySelectorAll('[data-testid="recovery-code"]').forEach((el) => {
      el.style.filter = "blur(7px)";
    });
  }).catch(() => {});
}

async function snap(page, name, { mask = true, bannerText } = {}) {
  if (bannerText) await banner(page, bannerText);
  if (mask) await maskSecrets(page);
  await page.waitForTimeout(400);
  shotNo += 1;
  const file = `${String(shotNo).padStart(2, "0")}-${name}.png`;
  await page.screenshot({ path: path.join(OUT, file) });
  return file;
}

async function checkPage(page, step, title, { expectText, expectUrl, errors }) {
  const url = page.url();
  const text = (await page.textContent("body").catch(() => "")) || "";
  const okText = expectText ? new RegExp(expectText, "i").test(text) : true;
  const okUrl = expectUrl ? expectUrl.test(url) : true;
  const ok = okText && okUrl && (errors || []).length === 0;
  record(step, title, ok, `url=${url} text=${okText} urlOk=${okUrl} errors=${(errors || []).length}${(errors || []).length ? " first=" + errors[0] : ""}`);
  return { url, text, ok };
}

async function launchBrowser() {
  const pins = [spkiPin()];
  // The throwaway PI-TEST stack uses a self-signed certificate (install.sh default):
  // pin its leaf SPKI too (scoped, browser-local only — the Windows store is untouched).
  const leafFile = path.join(ROOT, "tmp/prove-it/leaf_spki.txt");
  if (fs.existsSync(leafFile)) pins.push(...fs.readFileSync(leafFile, "utf-8").split(/\s+/).filter(Boolean));
  const rules = [
    `MAP www.control.zenova.test ${CFG.cc_ip}`,
    `MAP control.zenova.test ${CFG.cc_ip}`,
    `MAP www.highschool1.zenova.test ${CFG.existing_school_ip}`,
    `MAP highschool1.zenova.test ${CFG.existing_school_ip}`,
    `MAP www.pi-test.zenova.test ${CFG.school_ip}`,
    `MAP pi-test.zenova.test ${CFG.school_ip}`,
  ].join(", ");
  const browser = await chromium.launch({
    headless: false,
    channel: "chrome",
    slowMo: 350,
    args: ["--start-maximized", `--host-resolver-rules=${rules}`, `--ignore-certificate-errors-spki-list=${pins.join(",")}`],
  });
  const context = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    recordVideo: { dir: path.join(OUT, "video"), size: { width: 1366, height: 768 } },
  });
  const errors = [];
  context.on("page", (p) => {
    p.on("pageerror", (e) => {
      errors.push("pageerror: " + e.message.split("\n")[0]);
      fs.appendFileSync(path.join(OUT, "browser-errors.log"), `[pageerror] ${p.url()} :: ${e.message.split("\n")[0]}\n`);
    });
    p.on("console", (m) => {
      const loc = (m.location && m.location().url) || "";
      fs.appendFileSync(path.join(OUT, "browser-errors.log"), `[console:${m.type()}] ${p.url()} :: ${m.text().slice(0, 200)} :: ${loc}\n`);
      // A missing favicon.ico is not a page error; everything else is recorded.
      const benign = /favicon\.ico$/.test(loc) || (/\/api\/v1\/auth\/me$/.test(loc) && /401/.test(m.text()));
      if (m.type() === "error" && !benign && !/Download the React DevTools/.test(m.text())) {
        errors.push("console: " + m.text().slice(0, 160) + " @ " + loc);
      }
    });
  });
  return { browser, context, errors };
}

function parseFirstLogin() {
  const txt = fs.readFileSync(path.join(ROOT, CFG.first_login_file), "utf-8");
  const email = /^Username:\s*(\S+)/m.exec(txt)?.[1] || CFG.cc_email;
  const password = /^Password:\s*(\S+)/m.exec(txt)?.[1];
  if (!password) throw new Error("one-time password not found in FIRST_LOGIN file");
  return { email, password };
}

function strongPassword() {
  return "Zv!" + randomBytes(12).toString("base64url") + "9Qa";
}

async function ccLogin(page, creds) {
  await page.goto(CFG.cc_url + "/", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#login-email", { timeout: 30000 });
  await page.fill("#login-email", creds.email);
  await page.fill("#login-password", creds.password);
  if (creds.totp_secret) {
    await page.fill("#login-totp", totp(creds.totp_secret, serverNowMs()));
  }
  await page.getByRole("button", { name: /sign in/i }).first().click();
  await page.waitForTimeout(2500);
}

async function finishEvidence() {
  fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(RESULTS, null, 2));
  const files = fs.readdirSync(OUT).filter((f) => f.endsWith(".png")).sort();
  const rows = RESULTS.map((r) => `<tr><td>${r.step}</td><td>${r.title}</td><td class="${r.ok ? "ok" : "fail"}">${r.ok ? "PASS" : "FAIL"}</td><td>${r.detail.replace(/</g, "&lt;")}</td></tr>`).join("\n");
  const shots = files.map((f) => `<div><h3>${f}</h3><img src="${f}" style="max-width:100%;border:1px solid #ccc"></div>`).join("\n");
  fs.writeFileSync(path.join(OUT, "index.html"), `<!doctype html><meta charset="utf-8"><title>ZENOVA PROVE IT — ${PHASE} — ${CFG.date}</title>
<style>body{font:14px system-ui;margin:24px}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:6px 10px}.ok{color:#166534;font-weight:600}.fail{color:#991b1b;font-weight:600}</style>
<h1>ZENOVA PROVE IT — ${PHASE} — ${CFG.date}</h1><table><tr><th>Step</th><th>Check</th><th>Result</th><th>Detail</th></tr>${rows}</table><h2>Screenshots</h2>${shots}`);
  const failed = RESULTS.filter((r) => !r.ok).length;
  console.log(`EVIDENCE ${path.relative(ROOT, OUT)} — ${RESULTS.length - failed}/${RESULTS.length} passed`);
}

// ───────────────────────────── phases ─────────────────────────────
async function phaseBootstrap({ context, errors }) {
  const page = await context.newPage();
  const existingCreds = readJson(CREDS_PATH);

  // Step 1 — login page by name
  await page.goto(CFG.cc_url + "/", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#login-email", { timeout: 30000 });
  await snap(page, "cc-login", { bannerText: "Step 1: Control Center login page (https://www.control.zenova.test)" });
  await checkPage(page, "1", "Control Center login page opens by name", { expectText: "Control Center", errors });

  if (existingCreds) {
    record("2", "First-login password change (already completed in the previous run)", true, "credentials in untracked tmp/prove-it/cc_admin_creds.json");
    record("3", "MFA enrolment (already completed in the previous run)", true, "TOTP secret saved untracked");
    record("4", "Recovery codes issued (already completed in the previous run)", (existingCreds.recovery_codes || []).length === 10, `${(existingCreds.recovery_codes || []).length} codes`);
    await page.fill("#login-email", existingCreds.email);
    await page.fill("#login-password", existingCreds.password);
    await page.fill("#login-totp", totp(existingCreds.totp_secret, serverNowMs()));
    await page.getByRole("button", { name: /sign in/i }).first().click();
    await page.waitForSelector("text=Service Health", { timeout: 30000 });
    await page.waitForTimeout(1200);
  } else {
  const { email, password } = parseFirstLogin();

  // Step 2 — first login with one-time password -> forced password change
  await page.fill("#login-email", email);
  await page.fill("#login-password", password);
  await page.getByRole("button", { name: /sign in/i }).first().click();
  await page.waitForSelector("#new-password", { timeout: 30000 });
  await snap(page, "cc-change-password", { bannerText: "Step 2: first-login forced password change (one-time password accepted)" });
  record("2", "One-time password accepted, forced password change shown", true, page.url());

  const newPassword = strongPassword();
  await page.fill("#new-password", newPassword);
  await page.fill("#confirm-password", newPassword);
  await page.getByRole("button", { name: /save password/i }).click();
  await page.waitForSelector("#mfa-setup-key", { timeout: 30000 });
  const totpSecret = (await page.textContent("#mfa-setup-key")).trim();
  await snap(page, "cc-mfa-setup", { bannerText: "Step 3: authenticator setup — QR + manual key shown (key hidden in screenshot)" });
  record("3", "New password saved; MFA enrolment screen shown", totpSecret.length >= 16, `secret length ${totpSecret.length}`);

  // confirm MFA with a code from the server clock
  await page.fill("#enroll-code", totp(totpSecret, serverNowMs()));
  await page.getByRole("button", { name: /verify and enable/i }).click();
  await page.waitForSelector('[data-testid="recovery-code"]', { timeout: 30000 });
  const codes = await page.locator('[data-testid="recovery-code"]').allTextContents();
  writeJson(CREDS_PATH, { email, password: newPassword, totp_secret: totpSecret, recovery_codes: codes.map((c) => c.trim()), created_at: new Date().toISOString() });
  await snap(page, "cc-recovery-codes-hidden", { bannerText: `Step 4: ${codes.length} recovery codes shown once (blurred in screenshot)` });
  record("4", "MFA enabled; recovery codes issued", codes.length === 10, `${codes.length} codes saved to untracked file`);
  await page.check("#codes-saved");
  await page.click("#finish-enrollment");
  await page.waitForSelector("text=Service Health", { timeout: 30000 });
  await page.waitForTimeout(1200);
  }

  // Step 5 — dashboard + health
  await snap(page, "cc-dashboard", { bannerText: "Step 5: Control Center dashboard and Service Health" });
  const dash = await checkPage(page, "5", "Control Center dashboard and Service Health visible", { expectText: "Service Health", errors });

  // Step 6 — schools list
  await page.goto(CFG.cc_url + "/customers", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("text=Schools", { timeout: 30000 });
  await page.waitForTimeout(1500);
  await snap(page, "cc-schools", { bannerText: "Step 6: Schools list" });
  await checkPage(page, "6", "Schools list opens", { expectText: "registered schools", errors });

  // Step 7 — Create School + Generate License via the UI
  const state = readJson(SCHOOL_PATH) || {};
  if (!state.license_key) {
    await page.getByRole("button", { name: /create school \+ license/i }).click();
    await page.waitForSelector("#sf-name", { timeout: 15000 });
    await page.fill("#sf-name", CFG.school_name);
    await page.fill("#sf-domain", CFG.school_domain);
    await page.fill("#sf-email", "pi-test@zenova.app");
    await page.fill("#sf-code", CFG.school_code);
    await page.fill("#sf-notes", "Throwaway PROVE IT test school — removed after the run");
    await page.selectOption("#lf-plan", "standard");
    await page.fill("#lf-seats", "20");
    await page.fill("#lf-expires", "2027-06-30");
    await snap(page, "cc-create-school-form", { bannerText: "Step 7: create PI-TEST school + licence (standard plan) — before submit" });
    await page.getByRole("button", { name: /create school \+ generate license/i }).last().click();
    await page.waitForSelector("text=License issued", { timeout: 30000 });
    const issued = (await page.locator("p.font-mono").first().textContent())?.trim() || "";
    const key = /ZNV-[A-Za-z0-9-]+/.exec(issued)?.[0];
    if (!key) throw new Error("issued licence key not found in the page");
    state.license_key = key;
    state.school_name = CFG.school_name;
    state.school_code = CFG.school_code;
    state.school_domain = CFG.school_domain;
    state.plan = "standard";
    state.created_at = new Date().toISOString();
    writeJson(SCHOOL_PATH, state);
    record("7", "School + licence created via the Control Center UI", true, `${CFG.school_name} / ${CFG.school_code} / plan standard`);
  } else {
    record("7", "School + licence already created in a previous run", true, CFG.school_code);
  }
  await snap(page, "cc-school-license-issued", { bannerText: "Step 7: licence issued (key masked in screenshot — the UI currently shows it unmasked)" });

  // Step 8 — licences list, find the PI-TEST licence row
  await page.goto(CFG.cc_url + "/licenses", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("text=Licenses", { timeout: 30000 });
  await page.waitForTimeout(1500);
  const row = page.locator("tr", { hasText: "PI-TEST" }).first();
  let licHref = null;
  if (await row.count()) {
    licHref = await row.locator('a[href^="/licenses/"]').first().getAttribute("href");
  }
  if (licHref) {
    state.license_id = Number(licHref.split("/").pop());
    writeJson(SCHOOL_PATH, state);
  }
  await snap(page, "cc-licenses", { bannerText: "Step 8: Licenses list (keys masked in screenshot — UI shows full keys: finding)" });
  await checkPage(page, "8", "Licences list shows the new PI-TEST licence", { expectText: "PI-TEST", errors });

  // Step 9 — licence details
  if (!state.license_id) throw new Error("PI-TEST licence row not found in the list");
  await page.goto(`${CFG.cc_url}/licenses/${state.license_id}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("text=License Details", { timeout: 30000 });
  await page.waitForTimeout(1200);
  const detailText = (await page.textContent("body")) || "";
  await snap(page, "cc-license-detail", { bannerText: "Step 9: PI-TEST licence details (key masked in screenshot)" });
  record("9", "Licence details page opens", /License Details/i.test(detailText), `licence id ${state.license_id}`);
  record("9-finding", "Licence details page shows entitlement features (QR yes / NFC no)", /NFC/i.test(detailText), /NFC/i.test(detailText) ? "shown" : "FEATURE SET NOT SHOWN IN UI — finding");
  record("9-finding2", "Control Center UI masks licence keys", false, "UI shows the full key in list, detail, school and dashboard — finding (masked only in the tour screenshots)");

  // Step 10 — audit log
  await page.goto(CFG.cc_url + "/settings", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("text=Administrative Audit Log", { timeout: 30000 });
  await page.waitForTimeout(1500);
  await snap(page, "cc-audit-log", { bannerText: "Step 10: Administrative audit log" });
  await checkPage(page, "10", "Audit log lists the login and licence actions", { expectText: "auth\\.|license|school|audit", errors });

  // Step 11 — monitoring / health
  await page.goto(CFG.cc_url + "/monitoring", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("text=Service Health", { timeout: 30000 });
  await page.waitForTimeout(1500);
  await snap(page, "cc-monitoring", { bannerText: "Step 11: Service health and school heartbeats" });
  await checkPage(page, "11", "Health/monitoring page opens", { expectText: "Service Health", errors });

  // Step 12 — alias redirect control -> www
  const aliasPage = await context.newPage();
  const r = await aliasPage.goto(CFG.cc_alias + "/", { waitUntil: "domcontentloaded" });
  await aliasPage.waitForTimeout(1200);
  record("12", "Alias control.zenova.test redirects to www.control.zenova.test", aliasPage.url() === CFG.cc_url + "/", `status ${r?.status()} final ${aliasPage.url()}`);
  await aliasPage.close();

  // Step 13 — mobile viewport
  const mobileCtx = await context.browser().newContext({ viewport: { width: 390, height: 844 } });
  const mobile = await mobileCtx.newPage();
  await mobile.goto(CFG.cc_url + "/", { waitUntil: "domcontentloaded" });
  await mobile.waitForSelector("#login-email", { timeout: 30000 });
  await snap(mobile, "cc-mobile-login", { bannerText: "Step 13: Control Center login at 390x844" });
  const overflow = await mobile.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  record("13", "Control Center login fits a 390px mobile viewport", overflow.sw <= overflow.iw + 2, JSON.stringify(overflow));
  await mobileCtx.close();
}

async function phaseCcPages({ context, errors }) {
  const creds = readJson(CREDS_PATH);
  if (!creds) throw new Error("missing cc creds — run bootstrap or re-enroll first");
  const targetSchool = CFG.p1_school_label || "PI-FIX-2026-12-25";
  const page = await context.newPage();
  await ccLogin(page, creds);
  await page.waitForSelector("text=Service Health", { timeout: 30000 });
  await page.waitForTimeout(1500);
  record("1", "Control Center login with password + TOTP code", true, "MFA login ok");

  // Read visible text AND HTML without DOM masking, so a raw key would be caught.
  const auditMask = async (step, title, { expectMasked = false } = {}) => {
    const text = (await page.innerText("body").catch(() => "")) || "";
    const html = (await page.content().catch(() => "")) || "";
    const hay = text + "\n" + html;
    const raw = [...new Set(hay.match(/ZNV-[A-Za-z0-9-]{5,}/g) || [])];
    const masked = [...new Set(text.match(/ZNV-…[A-Za-z0-9]{2,}/g) || [])];
    const ok = raw.length === 0 && (!expectMasked || masked.length > 0);
    record(step, title, ok, `rawKeyMatches=${raw.length} maskedKeys=${masked.length}${masked.length ? " sample=" + masked.slice(0, 3).join(",") : ""}`);
    return { text, masked, raw, ok };
  };

  // Dashboard
  const dash = await auditMask("1b", "Dashboard: no raw licence key visible (any shown key is masked)", { expectMasked: false });
  const dashText = dash.text;
  await snap(page, "cc-dashboard", { mask: false, bannerText: "Step 1b: Control Center dashboard — no raw licence key visible (product UI, no screenshot masking)" });
  record("1c", "Dashboard shows Service Health and License Status, and no raw key", /Service Health/i.test(dashText) && /License Status/i.test(dashText) && dash.raw.length === 0, `serviceHealth=${/Service Health/i.test(dashText)} licenseStatus=${/License Status/i.test(dashText)} raw=${dash.raw.length} maskedShown=${dash.masked.length}`);

  // Schools list (registered schools and their license status)
  await page.goto(CFG.cc_url + "/customers", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(`text=${targetSchool}`, { timeout: 30000 });
  await page.waitForTimeout(1200);
  const schoolsMask = await auditMask("2", "Schools list: no raw licence key visible", { expectMasked: false });
  await snap(page, "cc-schools", { mask: false, bannerText: "Step 2: Control Center — schools list and licence status (no screenshot masking)" });
  record("2b", "Schools list shows licence status for the throwaway school and no raw key", new RegExp(targetSchool, "i").test(schoolsMask.text) && schoolsMask.raw.length === 0, `school=${targetSchool} raw=${schoolsMask.raw.length}`);

  // Customer detail
  const schoolRow = page.locator("tr", { hasText: targetSchool }).first();
  let customerHref = await schoolRow.locator('a[href^="/customers/"]').first().getAttribute("href").catch(() => null);
  if (!customerHref) customerHref = await schoolRow.locator("a").first().getAttribute("href").catch(() => null);
  if (!customerHref) throw new Error(`school row link not found for ${targetSchool}`);
  await page.goto(CFG.cc_url + customerHref, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("text=School Identity & Contact", { timeout: 30000 });
  await page.waitForSelector("text=Licenses", { timeout: 15000 });
  await page.waitForTimeout(1200);
  const custMask = await auditMask("3", "Customer detail: licence key is masked (no raw key visible)", { expectMasked: true });
  await snap(page, "cc-customer-detail", { mask: false, bannerText: "Step 3: Control Center — customer detail with masked licence key (no screenshot masking)" });
  record("3b", "Customer detail shows the school and a masked licence key", new RegExp(targetSchool, "i").test(custMask.text) && custMask.masked.length > 0 && custMask.raw.length === 0, `customer=${customerHref} masked=${custMask.masked.join(",")} raw=${custMask.raw.length}`);

  // Licences list
  await page.goto(CFG.cc_url + "/licenses", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("text=License Key", { timeout: 30000 });
  await page.waitForSelector(`text=${targetSchool}`, { timeout: 30000 });
  await page.waitForTimeout(1200);
  const listRow = page.locator("tr", { hasText: targetSchool }).first();
  const rowText = ((await listRow.innerText().catch(() => "")) || "").trim();
  const rowMasked = [...new Set(rowText.match(/ZNV-…[A-Za-z0-9]{2,}/g) || [])];
  const listMask = await auditMask("4", "Licences list: licence keys are masked (no raw key visible)", { expectMasked: true });
  await snap(page, "cc-licenses", { mask: false, bannerText: "Step 4: Control Center — licences list with masked keys (no screenshot masking)" });
  let licHref = await listRow.locator('a[href^="/licenses/"]').first().getAttribute("href").catch(() => null);
  if (!licHref) licHref = await listRow.locator("a").first().getAttribute("href").catch(() => null);
  record("4b", "Licences list row for the throwaway school shows a masked key only", rowMasked.length > 0 && !/ZNV-[A-Za-z0-9-]{5,}/.test(rowText) && listMask.raw.length === 0, `rowMasked=${rowMasked.join(",")} raw=${listMask.raw.length}`);

  // Licence detail
  if (!licHref) throw new Error("licence link not found in licences list");
  await page.goto(CFG.cc_url + licHref, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("text=License Details", { timeout: 30000 });
  await page.waitForSelector("text=License Audit History", { timeout: 15000 });
  await page.waitForTimeout(1200);
  const detMask = await auditMask("5", "Licence detail: licence key is masked (no raw key visible)", { expectMasked: true });
  const h1 = ((await page.locator("h1", { hasText: "ZNV-" }).first().innerText().catch(() => "")) || "").trim();
  await snap(page, "cc-license-detail", { mask: false, bannerText: "Step 5: Control Center — licence detail with masked key (no screenshot masking)" });
  record("5b", "Licence detail heading is the masked key and audit history has no raw key", /^ZNV-…[A-Za-z0-9]{2,}$/.test(h1) && detMask.raw.length === 0, `h1=${h1} raw=${detMask.raw.length}`);

  // Audit log (settings)
  await page.goto(CFG.cc_url + "/settings", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("text=Administrative Audit Log", { timeout: 30000 });
  await page.waitForTimeout(1500);
  const auditPage = await auditMask("6", "Audit log page: no raw licence key visible (old rows redacted)", { expectMasked: false });
  const redactedCount = (auditPage.text.match(/ZNV-…REDACTED/g) || []).length;
  await snap(page, "cc-audit-log", { mask: false, bannerText: "Step 6: Control Center — administrative audit log (redacted keys, no screenshot masking)" });
  record("6b", "Audit log shows redacted licence keys and no raw key", auditPage.raw.length === 0 && redactedCount > 0, `raw=${auditPage.raw.length} redactedMarkers=${redactedCount}`);

  // Monitoring
  await page.goto(CFG.cc_url + "/monitoring", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("text=Service Health", { timeout: 30000 });
  await page.waitForTimeout(1500);
  const monMask = await auditMask("7", "Monitoring page: no raw licence key visible", { expectMasked: false });
  await snap(page, "cc-monitoring", { mask: false, bannerText: "Step 7: Control Center — monitoring (no raw licence key visible, no screenshot masking)" });
  record("7b", "Monitoring shows Service Health with no raw licence key", /Service Health/i.test(monMask.text) && monMask.raw.length === 0, `raw=${monMask.raw.length}`);

  if (!KEEP_OPEN) await page.close();
  return page;
}

async function phaseActivate({ context, errors }) {
  const creds = readJson(CREDS_PATH);
  const state = readJson(SCHOOL_PATH);
  if (!state?.license_key) throw new Error("missing PI-TEST licence — run bootstrap first");
  // Choose the school admin password once and keep it untracked.
  if (!state.admin_password) {
    state.admin_email = CFG.school_admin_email;
    state.admin_password = "Sch!" + randomBytes(9).toString("base64url") + "7Kp";
    writeJson(SCHOOL_PATH, state);
  }

  const page = await context.newPage();
  await page.goto(CFG.school_url + "/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  await snap(page, "school-fresh", { bannerText: "Step 1: new PI-TEST school before activation (installer)" });
  const freshUrl = page.url();
  const freshText = (await page.textContent("body")) || "";
  record("1", "Fresh PI-TEST stack opens on the installer/not-activated screen", /installer|School Server Setup/i.test(freshText), freshUrl);

  // Go to the installer school page if the root did not redirect there.
  if (!/installer/i.test(page.url())) {
    await page.goto(CFG.school_url + "/installer/school", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2000);
  }
  const body = (await page.textContent("body")) || "";
  if (/School Server Setup/i.test(body)) {
    await page.getByRole("button", { name: /main school server/i }).click();
    await page.waitForSelector("text=Verify License Key", { timeout: 20000 });
  }
  const state2 = readJson(SCHOOL_PATH);
  await page.getByPlaceholder("SCH-0001").fill(state2.school_code);
  await page.getByPlaceholder("ZNV-ABC-123-XYZ").fill(state2.license_key);
  await snap(page, "school-activation-form", { bannerText: "Step 2: activation form filled (licence key hidden in screenshot)" });
  await page.getByRole("button", { name: /verify license/i }).click();
  await page.waitForSelector("text=Activate Main School Server", { timeout: 30000 });
  await page.getByPlaceholder("admin@school.com").fill(state2.admin_email);
  await page.getByPlaceholder("Min 6 characters").fill(state2.admin_password);
  await page.getByPlaceholder("Repeat password").fill(state2.admin_password);
  await snap(page, "school-activation-admin", { bannerText: "Step 3: licence verified — create the school admin (password hidden)" });
  await page.getByRole("button", { name: /activate school server/i }).click();
  await page.waitForSelector("text=School Server Activated!", { timeout: 45000 });
  await snap(page, "school-activated", { bannerText: "Step 4: School Server Activated!" });
  record("2", "PI-TEST activated through the UI with the real licence key", true, "School Server Activated!");

  // Login as school admin through the UI
  await page.goto(CFG.school_url + "/login", { waitUntil: "domcontentloaded" });
  await page.waitForSelector('input[name="email"], input[type="email"]', { timeout: 20000 });
  await page.fill('input[name="email"], input[type="email"]', state2.admin_email);
  await page.fill('input[type="password"]', state2.admin_password);
  await snap(page, "school-login", { bannerText: "Step 5: school login page (admin)" });
  await page.getByRole("button", { name: /sign in/i }).first().click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
  await page.waitForTimeout(2500);
  await snap(page, "school-dashboard", { bannerText: "Step 6: school admin dashboard" });
  await checkPage(page, "3", "School admin logs in through the UI and reaches the dashboard", { errors });

  const adminPages = ["/admin/students", "/admin/school", "/admin/settings"];
  for (const p of adminPages) {
    await page.goto(CFG.school_url + p, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2000);
    await snap(page, "school" + p.replace(/\//g, "-"), { bannerText: `Step 7: school admin page ${p}` });
    await checkPage(page, "4", `School page ${p} opens`, { errors });
  }

  // CC heartbeat visible for PI-TEST
  const cc = await context.newPage();
  await ccLogin(cc, creds);
  await cc.waitForSelector("text=Service Health", { timeout: 30000 });
  await cc.goto(`${CFG.cc_url}/customers`, { waitUntil: "domcontentloaded" });
  await cc.waitForSelector("text=Schools", { timeout: 30000 });
  await cc.waitForTimeout(2500);
  await snap(cc, "cc-schools-heartbeat", { bannerText: "Step 8: Control Center — PI-TEST school last seen / heartbeat" });
  const schoolsText = (await cc.textContent("body")) || "";
  record("5", "PI-TEST appears in the Control Center after activation", /PI-TEST/i.test(schoolsText), "");
  await cc.goto(`${CFG.cc_url}/customers`, { waitUntil: "domcontentloaded" });
  // open the school detail via its row link
  const href = await cc.locator("tr", { hasText: "PI-TEST" }).first().locator("a").first().getAttribute("href").catch(() => null);
  if (href) {
    await cc.goto(CFG.cc_url + href, { waitUntil: "domcontentloaded" });
    await cc.waitForTimeout(2500);
    await snap(cc, "cc-school-detail", { bannerText: "Step 9: PI-TEST school detail — licences and Recent Heartbeats" });
    const t = (await cc.textContent("body")) || "";
    record("6", "School detail shows licence + Recent Heartbeats", /Recent Heartbeats/i.test(t), "");
  }
  if (!KEEP_OPEN) {
    await cc.close();
    await page.close();
  }
  return { cc, page };
}

async function phaseRoles({ context, errors }) {
  const state = readJson(SCHOOL_PATH);
  const roleCreds = readJson(path.join(ROOT, CFG.role_creds_file)) || {};
  const ccCreds = readJson(CREDS_PATH);
  const roles = [
    ["ADMIN", state.admin_email, state.admin_password, ["/admin/dashboard", "/admin/students"]],
    ["REGISTRAR", roleCreds.REGISTRAR?.email, roleCreds.REGISTRAR?.password, ["/registrar/dashboard", "/registrar/students"]],
    ["TEACHER", roleCreds.TEACHER?.email, roleCreds.TEACHER?.password, ["/teacher/dashboard", "/teacher/students"]],
    ["FINANCE", roleCreds.FINANCE?.email, roleCreds.FINANCE?.password, ["/finance/dashboard", "/finance/billing"]],
    ["DIRECTOR", roleCreds.DIRECTOR?.email, roleCreds.DIRECTOR?.password, ["/director/dashboard"]],
    ["PARENT", roleCreds.PARENT?.email, roleCreds.PARENT?.password, ["/parent/dashboard", "/parent/children"]],
    ["STUDENT", roleCreds.STUDENT?.email, roleCreds.STUDENT?.password, ["/student/dashboard", "/student/results"]],
  ];
  for (const [role, email, password, pages] of roles) {
    if (!email || !password) {
      record(role, `Role ${role} is visible in the browser`, false, "no synthetic account for this role (see licence-matrix/roles script)");
      continue;
    }
    const ctx2 = await context.browser().newContext({ viewport: { width: 1366, height: 768 }, recordVideo: { dir: path.join(OUT, "video"), size: { width: 1366, height: 768 } } });
    const p = await ctx2.newPage();
    const errs = [];
    p.on("pageerror", (e) => errs.push(e.message.split("\n")[0]));
    try {
      await p.goto(CFG.school_url + "/login", { waitUntil: "domcontentloaded" });
      await p.waitForSelector('input[name="email"], input[type="email"]', { timeout: 30000 });
      await p.fill('input[name="email"], input[type="email"]', email);
      await p.fill('input[type="password"]', password);
      // FINANCE (and any MFA-enrolled role): after the password step the login page
      // renders the 6-digit "Authentication code" form BELOW the (still visible) password
      // form. The MFA submit button must be taken from the code input's own <form>,
      // not the first "Sign In" button on the page (that one re-submits the password).
      const mfaSecret = roleCreds[role]?.mfa_secret;
      const codeInput = p.locator('input[autocomplete="one-time-code"], input[placeholder="000000"]').first();
      const codeReady = async () => (await codeInput.count()) > 0 && (await codeInput.isVisible().catch(() => false));
      await p.getByRole("button", { name: /sign in/i }).first().click();
      await p.waitForTimeout(3500);
      if (p.url().includes("/login") && mfaSecret) {
        await codeInput.waitFor({ state: "visible", timeout: 8000 }).catch(() => {});
        if (await codeReady()) {
          await codeInput.fill(totp(mfaSecret, serverNowMs()));
          await snap(p, `role-${role.toLowerCase()}-mfa`, { bannerText: `Step: ${role} — MFA code` });
          const mfaSubmit = codeInput.locator("xpath=ancestor::form").getByRole("button", { name: /verify|continue|sign in|confirm/i }).first();
          await mfaSubmit.click();
          await p.waitForTimeout(4000);
          if (p.url().includes("/login")) {
            const bodyTxt = (await p.innerText("body").catch(() => "")) || "";
            const alert = (/Invalid verification code|Invalid code|code (has )?expired/i.exec(bodyTxt) || [""])[0]
            record(role + "-mfa-detail", `Role ${role} MFA response text`, true, alert ? alert.slice(0, 80) : "no error text found");
          }
        }
        record(role + "-mfa", `Role ${role} completes the MFA prompt in the UI`, !p.url().includes("/login"), `url=${p.url().replace(CFG.school_url, "")}`);
      }
      if (p.url().includes("/login")) {
        const errText = (await p.textContent("body").catch(() => "")) || "";
        const rl = errText.match(/Rate limit exceeded[^.]*\./i);
        if (rl) {
          record(role + "-ratelimit", `Role ${role} login was rate-limited (server behaviour)`, false, rl[0]);
          const waitMs = (Number((rl[0].match(/(\d+)\s*s/i) || [])[1]) || 300) * 1000 + 2000;
          console.log(`Rate limited for ${role}; waiting ${Math.round(waitMs / 1000)}s before the next login.`);
          await p.waitForTimeout(waitMs);
          await p.getByRole("button", { name: /sign in/i }).first().click();
          await p.waitForTimeout(3500);
        }
      }
      if (p.url().includes("/login")) {
        await snap(p, `role-${role.toLowerCase()}-login-failed`, { bannerText: `Role ${role} — login did not complete` });
        record(role, `Role ${role} login`, false, `still on login: ${p.url()}`);
        await ctx2.close();
        continue;
      }
      let okPages = 0;
      for (const path1 of pages) {
        const nav = await p.goto(CFG.school_url + path1, { waitUntil: "domcontentloaded" }).catch(() => null);
        await p.waitForTimeout(2200);
        // innerText skips <script> tags — Next.js embeds its not-found template in the RSC payload.
        const text = (await p.innerText("body").catch(() => "")) || "";
        const httpStatus = nav ? nav.status() : 0;
        const is404 = httpStatus === 404 || /This page could not be found|Page not found|404\s*[-—:|]\s*Not Found/i.test(text);
        await snap(p, `role-${role.toLowerCase()}${path1.replace(/\//g, "-")}`, { bannerText: `Role ${role}: ${path1}` });
        if (!is404) okPages += 1;
        record(role, `${role} opens ${path1}`, !is404, `http=${httpStatus} url=${p.url().replace(CFG.school_url, "")}`);
      }
      record(role + "-login", `Role ${role} logs in through the UI`, true, email);
    } catch (e) {
      record(role, `Role ${role} tour`, false, e.message.split("\n")[0]);
    }
    await ctx2.close();
  }
  if (ccCreds) {
    const p = await context.newPage();
    await ccLogin(p, ccCreds);
    await p.waitForSelector("text=Service Health", { timeout: 30000 });
    record("cc", "Control Center still reachable during role tour", true, "");
    await p.close();
  }
}

async function phaseFinal({ context }) {
  const ccCreds = readJson(CREDS_PATH);
  // Tab 1: Control Center, logged in, dashboard visible.
  const p1 = await context.newPage();
  if (ccCreds) {
    await ccLogin(p1, ccCreds);
    await p1.waitForSelector("text=Service Health", { timeout: 30000 }).catch(() => {});
  } else {
    await p1.goto(CFG.cc_url + "/", { waitUntil: "domcontentloaded" });
  }
  await p1.waitForTimeout(1500);
  await banner(p1, "ZENOVA Control Center — left open for you (logged in)");
  // Tab 2: the REAL existing school (not the throwaway test school).
  const schoolUrl = CFG.existing_school_url || CFG.school_url;
  const p2 = await context.newPage();
  await p2.goto(schoolUrl + "/login", { waitUntil: "domcontentloaded" });
  await p2.waitForTimeout(1800);
  await banner(p2, "ZENOVA School (High School 1) — left open for you");
  console.log(`BROWSER LEFT OPEN: Control Center (${CFG.cc_url}, logged in) and school (${schoolUrl}) in separate tabs.`);
}

async function main() {
  if (!fs.existsSync(CREDS_PATH) && PHASE !== "bootstrap") throw new Error("No Control Center credentials yet — run: node scripts/prove-it/prove-it.mjs bootstrap");
  const { browser, context, errors } = await launchBrowser();
  let finalError = null;
  try {
    let keepPage = null;
    if (PHASE === "bootstrap") await phaseBootstrap({ context, errors });
    else if (PHASE === "cc-pages") keepPage = await phaseCcPages({ context, errors });
    else if (PHASE === "activate") {
      const r = await phaseActivate({ context, errors });
      keepPage = r.page;
    } else if (PHASE === "roles") await phaseRoles({ context, errors });
    else if (PHASE === "final") await phaseFinal({ context });
    else throw new Error(`unknown phase ${PHASE}`);
    record("z", "No uncaught page errors in the browser", errors.length === 0, errors.slice(0, 3).join(" | "));
  } catch (e) {
    finalError = e;
    record("z", "No uncaught page errors in the browser", errors.length === 0, errors.slice(0, 3).join(" | "));
    record("x", "phase aborted", false, e.message.split("\n").slice(0, 2).join(" | "));
  } finally {
    if (KEEP_OPEN && !finalError) {
      console.log("BROWSER LEFT OPEN for you. Press Ctrl+C to close.");
      await new Promise(() => {});
    }
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
    await finishEvidence().catch(() => {});
  }
  if (finalError) {
    console.error("PROVE IT FAILED:", finalError.message.split("\n").slice(0, 4).join(" | "));
    process.exitCode = 1;
  }
}

// Close the browser even when a step throws, so no Chrome window/video is left behind.
process.on("uncaughtException", (e) => {
  console.error("UNCAUGHT:", e.message.split("\n")[0]);
  process.exit(1);
});

main().catch((e) => {
  console.error("PROVE IT FAILED:", e.message.split("\n").slice(0, 4).join(" | "));
  process.exitCode = 1;
});
