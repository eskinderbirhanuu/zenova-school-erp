// Real-backend check of the super-admin (org-mode) console on the STANDALONE production server.
// Run from ZENOVA-ui/frontend: node ../tmp-ui/org-console-standalone-real-check.mjs
// No API mocking: the page signs in through the real local backend (127.0.0.1:8010) with a seeded
// SUPER_ADMIN account, completes the real TOTP setup flow, and then checks the console CSS.
import { createRequire } from "node:module";
import crypto from "node:crypto";
import path from "node:path";
import fs from "node:fs";

const require = createRequire(path.resolve(process.cwd(), "package.json"));
const { chromium } = require("playwright");

const BASE = process.env.BASE_URL || "http://127.0.0.1:3100";
const API_ORIGIN = process.env.API_ORIGIN || "http://127.0.0.1:8010";
// Browser calls /api/v1 on BASE; a local proxy forwards it to the real backend at API_ORIGIN (nginx role).
const OUT = process.env.OUT_DIR || path.resolve(process.cwd(), "..", "docs", "ui", "org-console-standalone-2026-12-26");
const EMAIL = process.env.ZENOVA_TEST_EMAIL || "eskinderbirhanuu@gmail.com";
const PASSWORD = process.env.ZENOVA_TEST_PASSWORD || "Zenova@2026Admin!";
fs.mkdirSync(OUT, { recursive: true });

const results = [];
function record(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}

function luminance(color) {
  if (!color) return NaN;
  const s = String(color).trim();
  if (s.startsWith("oklab(")) {
    const m = s.match(/oklab\(([\d.]+)/);
    return m ? Number(m[1]) : NaN;
  }
  const m = s.match(/[\d.]+/g);
  if (!m) return NaN;
  const [r, g, b] = m.slice(0, 3).map(Number);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function base32Decode(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of secret.toUpperCase().replace(/=+$/, "").replace(/\s+/g, "")) {
    const idx = alphabet.indexOf(ch);
    if (idx < 0) throw new Error("bad base32 char: " + ch);
    bits += idx.toString(2).padStart(5, "0");
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

function totp(secret) {
  const key = base32Decode(secret);
  const counter = Math.floor(Date.now() / 1000 / 30);
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buf.writeUInt32BE(counter >>> 0, 4);
  const h = crypto.createHmac("sha1", key).update(buf).digest();
  const off = h[h.length - 1] & 0x0f;
  return ((h.readUInt32BE(off) & 0x7fffffff) % 1000000).toString().padStart(6, "0");
}

async function readConsole(page) {
  return page.evaluate(() => {
    const gs = (el, prop) => (el ? getComputedStyle(el).getPropertyValue(prop) : null);
    const aside = document.querySelector("aside");
    const header = document.querySelector("header");
    const main = document.querySelector("main");
    const card = main ? main.querySelector(".bg-card, [class*='bg-card']") : null;
    const html = document.documentElement;
    const tiles = Array.from(document.querySelectorAll("p"))
      .filter((p) => ["Student Card", "Parent Card", "Teacher / Staff Card", "ZENOVA Employee Card"].includes(p.textContent.trim()))
      .map((p) => {
        const tile = p.closest("div.relative.overflow-hidden");
        const cs = tile ? getComputedStyle(tile) : null;
        const r = tile ? tile.getBoundingClientRect() : null;
        return {
          label: p.textContent.trim(),
          backgroundImage: cs ? cs.backgroundImage : null,
          color: cs ? cs.color : null,
          width: r ? Math.round(r.width) : 0,
          height: r ? Math.round(r.height) : 0,
        };
      });
    return {
      url: location.href,
      htmlClass: html.className,
      dataTheme: html.getAttribute("data-theme"),
      bodyClass: document.body.className,
      bodyBg: getComputedStyle(document.body).backgroundColor,
      bodyColor: getComputedStyle(document.body).color,
      asideBg: gs(aside, "background-color"),
      asideColor: gs(aside, "color"),
      asideTokenBg: gs(aside, "--background"),
      headerBg: gs(header, "background-color"),
      headerColor: gs(header, "color"),
      headerDisplay: gs(header, "display"),
      asideDisplay: gs(aside, "display"),
      mainBg: gs(main, "background-color"),
      mainColor: gs(main, "color"),
      mainDisplay: gs(main, "display"),
      mainPadding: gs(main, "padding"),
      cardBg: gs(card, "background-color"),
      rootBgToken: gs(html, "--background"),
      rootCardToken: gs(html, "--card"),
      tierTokens: ["--tier-student", "--tier-parent", "--tier-staff", "--tier-employee"].map((t) => [t, gs(html, t).trim()]),
      sidebarText: aside ? aside.innerText : "",
      tiles,
    };
  });
}

async function main() {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(() => {
    try {
      if (!localStorage.getItem("zenova-theme")) localStorage.setItem("zenova-theme", "light");
      if (!localStorage.getItem("erp_surface")) localStorage.setItem("erp_surface", "flat");
    } catch {}
  });

  const apiCalls = [];
  const consoleErrors = [];
  const pageErrors = [];
  let phase = "pre-login";
  const page = await context.newPage();
  page.on("response", (res) => {
    const u = res.url();
    if (new URL(u).pathname.startsWith("/api/v1/") && (u.startsWith(BASE) || u.startsWith(API_ORIGIN))) {
      const path = new URL(u).pathname;
      apiCalls.push({ phase, method: res.request().method(), path, status: res.status() });
    }
  });
  page.on("requestfailed", (req) => {
    const u = req.url();
    if (new URL(u).pathname.startsWith("/api/v1/") && (u.startsWith(BASE) || u.startsWith(API_ORIGIN))) apiCalls.push({ phase, method: req.method(), path: new URL(u).pathname, status: "FAILED" });
  });
  page.on("console", (msg) => { if (msg.type() === "error") consoleErrors.push({ phase, text: msg.text() }); });
  page.on("pageerror", (err) => pageErrors.push({ phase, text: err.message }));

  // ---- 1. Unauthenticated visit → org-mode login redirect from the standalone server ----
  const first = await page.goto(`${BASE}/super-admin/card-print`, { waitUntil: "domcontentloaded" });
  record("standalone: /super-admin/card-print redirects to /super-admin/login (org mode, no session)",
    page.url().includes("/super-admin/login?redirect="), `status=${first.status()} url=${page.url()}`);

  // ---- 2. Real login: email + password → MFA setup (real backend) ----
  await page.fill('input[type="email"]', EMAIL);
  await page.fill('input[type="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForSelector("text=Set up two-factor authentication", { timeout: 20000 });
  record("real login: password accepted, MFA bootstrap setup card shown", true, "Set up two-factor authentication");

  const secretLoc = page.locator("code.font-mono").first();
  await secretLoc.waitFor({ timeout: 10000 });
  const secret = (await secretLoc.textContent()).trim();
  record("real login: backend returned a TOTP secret for first-time MFA setup", /^[A-Z2-7]{16,}$/.test(secret.replace(/\s+/g, "")), `length=${secret.length}`);

  const code1 = totp(secret);
  await page.fill('input[placeholder="000000"]', code1);
  await page.click('form button[type="submit"]');
  await page.waitForSelector("text=Two-factor authentication is now enabled.", { timeout: 15000 });
  const backupCount = await page.locator('ul[aria-label="Backup codes"] li').count();
  record("real login: TOTP code accepted, backup codes issued", backupCount > 0, `backup_codes=${backupCount}`);

  phase = "login-finish";
  await page.click('button:has-text("Continue")');
  await page.waitForURL("**/super-admin/dashboard**", { timeout: 30000 });
  // Let the dashboard page finish its own API calls before navigating away, so no request is aborted.
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(500);
  phase = "post-login";
  record("real login: session completed, landed on /super-admin/dashboard", page.url().includes("/super-admin/dashboard"), page.url());
  const meCall = apiCalls.find((c) => c.path.endsWith("/auth/me") && c.status === 200);
  record("real backend: /auth/me returned 200 with a real session", !!meCall, meCall ? `${meCall.method} ${meCall.path} ${meCall.status}` : "not seen");

  // ---- 3. Card-print page with the real session ----
  const resp = await page.goto(`${BASE}/super-admin/card-print`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("text=Card Designs by Audience", { timeout: 30000 });
  await page.waitForTimeout(800);
  record("standalone: /super-admin/card-print loads with the real session (no redirect)", resp.status() === 200 && page.url().endsWith("/super-admin/card-print"), `status=${resp.status()} url=${page.url()}`);

  const light = await readConsole(page);
  record("org-console body class present", light.bodyClass.includes("org-console"), `body.className="${light.bodyClass}"`);
  record("real session: sidebar shows the signed-in SUPER_ADMIN", /SUPER_ADMIN/.test(light.sidebarText), light.sidebarText.replace(/\s+/g, " ").slice(-80));
  record("light theme: html has no .dark", !light.htmlClass.split(/\s+/).includes("dark"), `data-theme=${light.dataTheme} class="${light.htmlClass}"`);
  record("light theme: sidebar is dark (bg luminance < 0.2)", luminance(light.asideBg) < 0.2, `aside bg=${light.asideBg} token=${light.asideTokenBg}`);
  record("sidebar text is light (luminance > 0.7)", luminance(light.asideColor) > 0.7, `aside color=${light.asideColor}`);
  record("header (org-sidebar) is dark", luminance(light.headerBg) < 0.25, `header bg=${light.headerBg}`);
  record("light theme: page content follows user theme (body bg light)", luminance(light.bodyBg) > 0.85, `body bg=${light.bodyBg}`);
  record("light theme: content card is light", luminance(light.cardBg) > 0.9, `card bg=${light.cardBg}`);
  record("light theme: --tier-* tokens defined on :root", light.tierTokens.every(([, v]) => v && v !== "0 0% 0%"), JSON.stringify(light.tierTokens));
  const uniqueGradients = new Set(light.tiles.map((t) => t.backgroundImage)).size;
  record("card-print tiles: 4 tiles with 4 distinct --tier-* gradients and white text",
    light.tiles.length === 4 && uniqueGradients === 4 && light.tiles.every((t) => /linear-gradient/.test(t.backgroundImage || "") && t.color === "rgb(255, 255, 255)"),
    light.tiles.map((t) => `${t.label} ${t.width}x${t.height}`).join(", "));
  await page.screenshot({ path: path.join(OUT, "card-print-light.png"), fullPage: false });

  // ---- 4. Dark theme (real reload keeps the session) ----
  await page.evaluate(() => { localStorage.setItem("zenova-theme", "dark"); });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("text=Card Designs by Audience", { timeout: 30000 });
  await page.waitForTimeout(600);
  const dark = await readConsole(page);
  record("dark theme: reload keeps the real session (still card-print, no login redirect)", dark.url.endsWith("/super-admin/card-print"), dark.url);
  record("dark theme: html has .dark + data-theme=dark", dark.htmlClass.split(/\s+/).includes("dark") && dark.dataTheme === "dark", `class="${dark.htmlClass}" data-theme=${dark.dataTheme}`);
  record("dark theme: content follows theme (dark card)", luminance(dark.cardBg) < 0.25, `card bg=${dark.cardBg} body bg=${dark.bodyBg}`);
  record("dark theme: content text is light", luminance(dark.mainColor) > 0.7 || luminance(dark.bodyColor) > 0.7, `main color=${dark.mainColor}`);
  record("dark theme: sidebar still dark with light text", luminance(dark.asideBg) < 0.2 && luminance(dark.asideColor) > 0.7, `aside bg=${dark.asideBg} color=${dark.asideColor}`);
  await page.screenshot({ path: path.join(OUT, "card-print-dark.png"), fullPage: false });

  // ---- 5. Print media while DARK theme is active ----
  await page.emulateMedia({ media: "print" });
  await page.waitForTimeout(300);
  const printDark = await readConsole(page);
  record("print (dark theme active): :root --background forced light", printDark.rootBgToken.trim() === "0 0% 100%", `--background=${printDark.rootBgToken} --card=${printDark.rootCardToken}`);
  record("print (dark theme active): body white, text dark", luminance(printDark.bodyBg) > 0.95 && luminance(printDark.bodyColor) < 0.3, `bg=${printDark.bodyBg} color=${printDark.bodyColor}`);
  record("print: sidebar and header hidden, main visible", printDark.asideDisplay === "none" && printDark.headerDisplay === "none" && printDark.mainDisplay !== "none", `aside=${printDark.asideDisplay} header=${printDark.headerDisplay} main=${printDark.mainDisplay} padding=${printDark.mainPadding}`);
  await page.screenshot({ path: path.join(OUT, "card-print-print-media-dark-theme.png"), fullPage: false });
  await page.emulateMedia({ media: "screen" });

  // ---- 6. Print media in light theme ----
  await page.evaluate(() => { localStorage.setItem("zenova-theme", "light"); });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("text=Card Designs by Audience", { timeout: 30000 });
  await page.emulateMedia({ media: "print" });
  await page.waitForTimeout(300);
  const printLight = await readConsole(page);
  record("print (light theme): body white, text dark, chrome hidden",
    luminance(printLight.bodyBg) > 0.95 && luminance(printLight.bodyColor) < 0.3 && printLight.asideDisplay === "none" && printLight.headerDisplay === "none",
    `bg=${printLight.bodyBg} color=${printLight.bodyColor} aside=${printLight.asideDisplay} header=${printLight.headerDisplay}`);
  await page.emulateMedia({ media: "screen" });

  // ---- 7. Real API summary + console errors ----
  const realApi = apiCalls.filter((c) => c.phase === "post-login");
  const badApi = realApi.filter((c) => typeof c.status === "number" && c.status >= 400);
  const apiPaths = Array.from(new Set(realApi.map((c) => `${c.method} ${c.path} ${c.status}`)));
  record("real backend: post-login API calls all succeeded", realApi.length > 0 && badApi.length === 0, `${realApi.length} calls: ${apiPaths.join(" | ")}`);
  const pageErrorsAfter = pageErrors.filter((e) => e.phase !== "pre-login");
  record("no uncaught page errors after login", pageErrorsAfter.length === 0, pageErrorsAfter.length ? JSON.stringify(pageErrorsAfter.slice(0, 3)) : "none");
  const consoleAfter = consoleErrors.filter((e) => e.phase !== "pre-login");
  record("browser console errors after login = 0", consoleAfter.length === 0, consoleAfter.length ? JSON.stringify(consoleAfter.slice(0, 5)) : "none");

  fs.writeFileSync(path.join(OUT, "check-result.json"), JSON.stringify({
    base: BASE, apiOrigin: API_ORIGIN,
    note: "Real local backend on 127.0.0.1:8010 with a fresh SQLite demo DB; no mocked API calls. The seeded SUPER_ADMIN account completed first-time TOTP setup through the login form.",
    results, apiCalls, consoleErrors, pageErrors, light, dark, printDark, printLight,
  }, null, 2));
  await browser.close();
  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  if (consoleErrors.length) console.log("console errors (all phases):", JSON.stringify(consoleErrors.slice(0, 10)));
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => { console.error(err); process.exit(2); });
