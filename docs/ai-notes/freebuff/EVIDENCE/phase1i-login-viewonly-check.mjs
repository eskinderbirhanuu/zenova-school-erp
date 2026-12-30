// Phase 1.16 — log in to the school on S once and check "View only mode".
// Reads the temp test account from env FB_TEST_EMAIL / FB_TEST_PW (never printed).
// Uses real Chromium (no ignoreHTTPSErrors for API; the browser context ignores
// the local CA only because W has not imported the ZENOVA root CA yet).
import { createRequire } from "node:module";
const require = createRequire("C:/Users/john/Pictures/ZENOVA.worktrees/freebuff-deploy/frontend/package.json");
const { chromium } = require("playwright");

const email = process.env.FB_TEST_EMAIL;
const pw = process.env.FB_TEST_PW;
const args = ["--host-resolver-rules=MAP www.highschool1.zenova.test 192.168.1.6, MAP highschool1.zenova.test 192.168.1.6"];
const base = "https://www.highschool1.zenova.test";
const browser = await chromium.launch({ headless: true, args });
const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 900 } });
const page = await ctx.newPage();
const api = [];
page.on("response", (r) => { const u = r.url(); if (u.includes("/api/v1/")) api.push(r.request().method() + " " + u.replace(base, "") + " -> " + r.status()); });
const bad = [];
page.on("response", (r) => { if (r.status() >= 400) bad.push(r.status() + " " + r.url().replace(base, "").slice(0, 100)); });

await page.goto(base + "/login", { waitUntil: "domcontentloaded", timeout: 30000 });
await page.waitForSelector("#login-identifier", { timeout: 20000 });
await page.fill("#login-identifier", email);
await page.fill("#login-password", pw);
await page.click('button[type="submit"]');
await page.waitForTimeout(6000);
console.log("AFTER_LOGIN_URL " + page.url().replace(base, ""));
console.log("TITLE " + (await page.title()));
const body = await page.evaluate(() => (document.body.innerText || "").replace(/\s+/g, " ").trim());
console.log("VIEWONLY_TEXT " + /view only|read[ -]?only|restricted|suspended|licen[cs]e (invalid|expired|revoked)/i.test(body));
console.log("TEXT_HEAD " + body.slice(0, 400));
console.log("BAD " + JSON.stringify(bad.slice(0, 12)));
console.log("API " + JSON.stringify(api.slice(0, 40)));
await page.screenshot({ path: process.env.FB_SHOT || "fb-school-dashboard.png", fullPage: false });

// write test: change own appearance preference (state-changing PUT; View only mode blocks these)
const r = await page.evaluate(async () => {
  const csrf = (document.cookie.match(/(?:^|;\s*)csrf_token=([^;]+)/) || [])[1] || "";
  const res = await fetch("/api/v1/users/me/preferences", { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify({ theme: "day" }) });
  let txt = ""; try { txt = await res.text(); } catch {}
  return { status: res.status, body: txt.slice(0, 200) };
});
console.log("WRITE_TEST " + JSON.stringify(r));
await browser.close();
