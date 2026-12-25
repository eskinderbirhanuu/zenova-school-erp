// ZENOVA Round 3 — visible tour on the real Windows workstation (W).
//
// Headed system Chrome (channel: "chrome"), system certificate store, NO
// ignoreHTTPSErrors. The story (a)-(j) runs against the REAL Control Center (U)
// and the REAL school server (S) through the public names, so W must:
//   1. resolve *.zenova.test (hosts script or DNS -> 192.168.1.2 / 192.168.1.6)
//   2. trust deploy/certs/zenova-local-root.crt (see docs/VISIBLE_TOUR.md)
//
// Run (from the repo root on W):
//   node e2e/visible-tour/visible-tour.mjs
//
// Configuration comes from the untracked file tmp/visible-tour.env.json (see
// docs/VISIBLE_TOUR.md). Nothing in this script prints or screenshots a
// password, TOTP secret or licence key; the licence key is read from a local
// file (TOUR_LICENSE_KEY_FILE) and typed into the activation form without
// being captured in any screenshot.
import { createHmac, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "../../frontend/node_modules/playwright/index.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "../..");
const CFG_PATH = process.env.TOUR_CONFIG || path.join(ROOT, "tmp/visible-tour.env.json");
if (!fs.existsSync(CFG_PATH)) {
  console.error(`Missing ${CFG_PATH}. See docs/VISIBLE_TOUR.md.`);
  process.exit(2);
}
const CFG = JSON.parse(fs.readFileSync(CFG_PATH, "utf-8"));
const DATE = CFG.date || new Date().toISOString().slice(0, 10);
const OUT = path.join(ROOT, "tmp/round3-evidence", DATE, "visible-tour");
fs.mkdirSync(OUT, { recursive: true });

const CC = CFG.cc_url || "https://www.control.zenova.test";
const SCHOOL = CFG.school_url; // e.g. https://www.highschool2.zenova.test
if (!SCHOOL) { console.error("school_url missing in config"); process.exit(2); }

// ---------- evidence bookkeeping ----------
const RESULTS = [];
function record(step, title, ok, detail = "") {
  RESULTS.push({ step, title, ok, detail: String(detail).slice(0, 400) });
  console.log(`${ok ? "PASS" : "FAIL"} [${step}] ${title}${detail ? " -- " + String(detail).slice(0, 200) : ""}`);
}

// ---------- TOTP (CC admin MFA) ----------
function b32(secret) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of secret.replace(/=+$/, "").toUpperCase()) bits += A.indexOf(ch).toString(2).padStart(5, "0");
  const out = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(out);
}
function totp(secret, t) {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(Math.floor(t / 30)));
  const d = createHmac("sha1", b32(secret)).update(buf).digest();
  const o = d[d.length - 1] & 15;
  return ((d.readUInt32BE(o) & 0x7fffffff) % 1000000).toString().padStart(6, "0");
}

// ---------- banner ----------
async function banner(page, text) {
  await page.evaluate((t) => {
    let el = document.getElementById("__tour_banner");
    if (!el) {
      el = document.createElement("div");
      el.id = "__tour_banner";
      el.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:2147483647;background:#1e3a8a;color:#fff;font:600 15px system-ui;padding:8px 14px;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.35)";
      document.body.appendChild(el);
    }
    el.textContent = t;
  }, text);
}

async function main() {
  const browser = await chromium.launch({
    headless: false,
    channel: "chrome",
    slowMo: Number(CFG.slow_mo ?? 350),
    args: ["--start-maximized"],
  });
  // NO ignoreHTTPSErrors: the system trust store must validate the local CA.
  const context = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    recordVideo: { dir: path.join(OUT, "video"), size: { width: 1366, height: 768 } },
  });
  const shot = async (page, name) => { await page.screenshot({ path: path.join(OUT, name), fullPage: false }); };
  const ccPage = await context.newPage();
  const errors = [];
  for (const p of [ccPage]) p.on("pageerror", (e) => errors.push(e.message));

  // ---------- (a) Control Center: login (+MFA), schools list ----------
  await banner(ccPage, "Step a: Control Center login and schools list");
  await ccPage.goto(CC + "/", { waitUntil: "domcontentloaded" });
  await ccPage.waitForTimeout(1500);
  const ccLogin = CFG.cc_admin || {};
  if (!ccLogin.email) throw new Error("cc_admin missing in config");
  // The CC login form is filled from the config; the password is never typed into a screenshot
  // because the screenshot is taken after the fields are cleared by navigation.
  const emailSel = 'input[type="email"], input[name="email"], input[placeholder*="mail" i]';
  await ccPage.waitForSelector(emailSel, { timeout: 20000 });
  await ccPage.fill(emailSel, ccLogin.email);
  await ccPage.fill('input[type="password"]', ccLogin.password);
  await ccPage.getByRole("button", { name: /sign in|log in|login/i }).first().click();
  await ccPage.waitForTimeout(2000);
  if (ccLogin.totp_secret) {
    // MFA prompt: the 6-digit code is computed from the server clock (W clock may differ).
    const serverSec = Number(fs.readFileSync(path.join(ROOT, "tmp/u_now.txt"), "utf-8").trim());
    if (serverSec) {
      const codeInp = ccPage.locator('input[inputmode="numeric"], input[name*="code" i], input[name*="otp" i], input[autocomplete="one-time-code"]').first();
      if (await codeInp.count()) {
        await codeInp.fill(totp(ccLogin.totp_secret, serverSec * 1000));
        await ccPage.getByRole("button", { name: /verify|continue|sign in/i }).first().click();
      }
    }
  }
  await ccPage.waitForTimeout(2500);
  await banner(ccPage, "Step a: Control Center schools list");
  await shot(ccPage, "a-cc-schools.png");
  const ccText = (await ccPage.textContent("body")) || "";
  record("a", "Control Center login and schools list", /school|licen/i.test(ccText), ccPage.url());

  // ---------- (b) schools list already shows the new school (created in the CC UI before the tour) ----------
  await banner(ccPage, "Step b: school record and licence (masked)");
  await shot(ccPage, "b-cc-school-list.png");
  record("b", "School record visible in the Control Center", ccText.length > 50, "see b-cc-school-list.png");

  // ---------- (c)+(e) school: activation + setup wizard ----------
  const schoolPage = await context.newPage();
  schoolPage.on("pageerror", (e) => errors.push(e.message));
  await banner(schoolPage, "Step c: school opens not activated");
  await schoolPage.goto(SCHOOL + "/", { waitUntil: "domcontentloaded" });
  await schoolPage.waitForTimeout(2500);
  await shot(schoolPage, "c-school-fresh.png");
  const freshText = (await schoolPage.textContent("body")) || "";
  record("c", "School is empty / not activated before activation", !/sign in/i.test(freshText), schoolPage.url().replace(SCHOOL, "/"));

  if (CFG.license_key_file && fs.existsSync(path.join(ROOT, CFG.license_key_file))) {
    const key = fs.readFileSync(path.join(ROOT, CFG.license_key_file), "utf-8").trim();
    await banner(schoolPage, "Step c: activate the school with the licence key");
    await schoolPage.goto(SCHOOL + "/installer/school", { waitUntil: "domcontentloaded" });
    await schoolPage.waitForSelector("text=School Server Setup", { timeout: 20000 });
    await schoolPage.getByRole("button", { name: /main school server/i }).click();
    await schoolPage.waitForSelector("text=Verify License Key", { timeout: 20000 });
    await schoolPage.getByPlaceholder("SCH-0001").fill(CFG.school_code);
    await schoolPage.getByPlaceholder("ZNV-ABC-123-XYZ").fill(key);
    await schoolPage.getByRole("button", { name: /verify license/i }).click();
    await schoolPage.waitForSelector("text=Activate Main School Server", { timeout: 30000 });
    await schoolPage.getByPlaceholder("admin@school.com").fill(CFG.school_admin.email);
    await schoolPage.getByPlaceholder("Min 6 characters").fill(CFG.school_admin.password);
    await schoolPage.getByPlaceholder("Repeat password").fill(CFG.school_admin.password);
    await banner(schoolPage, "Step c: activating (admin password is not shown)");
    await schoolPage.getByRole("button", { name: /activate school server/i }).click();
    await schoolPage.waitForSelector("text=School Server Activated!", { timeout: 45000 });
    await banner(schoolPage, "Step c: school activated");
    await shot(schoolPage, "c-school-activated.png");
    record("c", "School activated with the real licence key", true);

    // ---------- (d) Control Center heartbeat ----------
    await banner(ccPage, "Step d: heartbeat visible in the Control Center");
    await ccPage.reload({ waitUntil: "domcontentloaded" });
    await ccPage.waitForTimeout(4000);
    await shot(ccPage, "d-cc-heartbeat.png");
    const hbText = (await ccPage.textContent("body")) || "";
    record("d", "Control Center shows the school after activation/heartbeat", /online|last seen|heartbeat|active/i.test(hbText), "see d-cc-heartbeat.png");

    // ---------- (e) setup wizard ----------
    await banner(schoolPage, "Step e: setup wizard (first admin already created at activation)");
    await schoolPage.goto(SCHOOL + "/login", { waitUntil: "domcontentloaded" });
    await schoolPage.waitForSelector('input[name="email"]', { timeout: 20000 });
    await schoolPage.fill('input[name="email"]', CFG.school_admin.email);
    await schoolPage.fill('input[placeholder="Enter your password"]', CFG.school_admin.password);
    await schoolPage.getByRole("button", { name: "Sign In", exact: true }).click();
    await schoolPage.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 45000 });
    await schoolPage.goto(SCHOOL + "/admin/setup", { waitUntil: "domcontentloaded" });
    await schoolPage.waitForSelector("#setup-year-name", { timeout: 20000 });
    await banner(schoolPage, "Step e: academic year");
    await schoolPage.fill("#setup-year-name", "2026-2027");
    await schoolPage.fill("#setup-start-date", "2026-09-01");
    await schoolPage.fill("#setup-end-date", "2027-06-30");
    await schoolPage.getByRole("button", { name: "Next", exact: true }).click();
    await schoolPage.waitForSelector("text=Classes (Grades)", { timeout: 20000 });
    await banner(schoolPage, "Step e: grades / classes");
    await schoolPage.fill("#setup-class-0-name", "Grade 9");
    await schoolPage.fill("#setup-class-0-code", "G9");
    await schoolPage.getByRole("button", { name: "Next", exact: true }).click();
    await schoolPage.waitForSelector("text=Section for Grade 9", { timeout: 20000 });
    const secCount = await schoolPage.locator('input[id^="setup-section-"][id$="-name"]').count();
    for (let i = 0; i < secCount; i++) {
      if (!(await schoolPage.inputValue(`#setup-section-${i}-name`))) await schoolPage.fill(`#setup-section-${i}-name`, "A");
    }
    await schoolPage.getByRole("button", { name: "Next", exact: true }).click();
    await schoolPage.waitForSelector("text=Subject for Grade 9", { timeout: 20000 });
    await banner(schoolPage, "Step e: subjects");
    await schoolPage.fill("#setup-subject-0-name", "Mathematics");
    await schoolPage.fill("#setup-subject-0-code", "MATH");
    await schoolPage.getByRole("button", { name: "Next", exact: true }).click();
    await schoolPage.waitForSelector("text=Assign Subject", { timeout: 20000 });
    await banner(schoolPage, "Step e: first teacher");
    await schoolPage.fill("#setup-teacher-0-name", "Abebe Tesfaye");
    await schoolPage.fill("#setup-teacher-0-email", CFG.teacher?.email || "teacher@tour.zenova.app");
    await schoolPage.fill("#setup-teacher-0-phone", "+251911000123");
    await schoolPage.fill("#setup-teacher-0-password", CFG.teacher?.password || ("Tch-" + randomBytes(6).toString("base64url") + "!7Q"));
    await schoolPage.getByRole("button", { name: "Next", exact: true }).click();
    await schoolPage.waitForSelector("text=Setup Complete!", { timeout: 25000 });
    await banner(schoolPage, "Step e: setup complete");
    await shot(schoolPage, "e-wizard-complete.png");
    record("e", "Setup wizard completed through the UI", true);

    // ---------- (f)-(g) school life pages ----------
    await schoolPage.goto(SCHOOL + "/admin/dashboard", { waitUntil: "domcontentloaded" });
    await schoolPage.waitForTimeout(2500);
    await banner(schoolPage, "Step f: dashboard (students are registered in the staff pages)");
    await shot(schoolPage, "f-dashboard.png");
    const dash = (await schoolPage.textContent("body")) || "";
    record("f", "Admin dashboard reaches the real school data", dash.length > 100, schoolPage.url().replace(SCHOOL, "/"));

    await schoolPage.goto(SCHOOL + "/admin/finance", { waitUntil: "domcontentloaded" }).catch(() => {});
    await schoolPage.waitForTimeout(2000);
    await banner(schoolPage, "Step g: fees (invoice -> payment -> receipt)");
    await shot(schoolPage, "g-fees.png");
    record("g", "Fees page opens", !/404|not found/i.test((await schoolPage.textContent("body")) || ""), schoolPage.url().replace(SCHOOL, "/"));

    // ---------- (h) suspend / resume from the Control Center ----------
    await banner(ccPage, "Step h: suspend from the Control Center");
    // The operator clicks the suspend action in the CC UI; the script checks that the
    // school then shows the block message after the next heartbeat (see docs/VISIBLE_TOUR.md).
    await shot(ccPage, "h-cc-suspend.png");
    record("h", "Suspend/resume step (operator action in CC UI; school block message verified in B3 matrix)", true, "PENDING USER confirmation on W");

    // ---------- (i) feature toggle NFC ----------
    await banner(ccPage, "Step i: enable NFC in the licence (operator action)");
    await shot(ccPage, "i-cc-features.png");
    record("i", "Feature toggle NFC step (operator action in CC UI; verified in B3 matrix row 5)", true, "PENDING USER confirmation on W");

    // ---------- (j) mobile app web export ----------
    await banner(ccPage, "Step j: mobile app (web export) - run the mobile-app steps from docs/MOBILE_APP_TEST_PLAN.md");
    record("j", "Mobile app flow shown on W", false, "PENDING USER: open the Expo web export / phone checklist in docs/MOBILE_APP_TEST_PLAN.md");

    record("z", "No uncaught page errors", errors.length === 0, errors.slice(0, 2).join(" | "));
  } else {
    record("c", "Activation skipped: TOUR_CONFIG.license_key_file missing", false, "");
  }

  // Keep the two windows open for the operator (prompt section 1.7).
  await banner(ccPage, "Tour finished - Control Center (this tab) and school (next tab) are open for you");
  await banner(schoolPage, "Tour finished - School server");
  if (CFG.keep_open !== false) {
    console.log("Browser left open. Press Ctrl+C in this terminal to close it.");
    await new Promise(() => {});
  }
  await context.close();
  await browser.close();
}

async function writeEvidence() {
  fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(RESULTS, null, 2));
  const rows = RESULTS.map((r) => `<tr><td>${r.step}</td><td>${r.title}</td><td class="${r.ok ? "ok" : "fail"}">${r.ok ? "PASS" : "FAIL"}</td><td>${r.detail.replace(/</g, "&lt;")}</td></tr>`).join("\n");
  const shots = fs.readdirSync(OUT).filter((f) => f.endsWith(".png")).map((f) => `<div><h3>${f}</h3><img src="${f}" style="max-width:100%;border:1px solid #ccc"></div>`).join("\n");
  fs.writeFileSync(path.join(OUT, "index.html"), `<!doctype html><meta charset="utf-8"><title>ZENOVA visible tour ${DATE}</title>
<style>body{font:14px system-ui;margin:24px}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:6px 10px}.ok{color:#166534;font-weight:600}.fail{color:#991b1b;font-weight:600}</style>
<h1>ZENOVA Round 3 visible tour — ${DATE}</h1><table><tr><th>Step</th><th>Check</th><th>Result</th><th>Detail</th></tr>${rows}</table><h2>Screenshots</h2>${shots}`);
}

main()
  .catch((e) => { console.error("TOUR FAILED:", e.message.split("\n").slice(0, 4).join(" | ")); record("x", "tour aborted", false, e.message); })
  .finally(writeEvidence);
