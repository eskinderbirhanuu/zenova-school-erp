// Browser check of the super-admin (org-mode) console on the production build.
// Run from ZENOVA-ui/frontend: node ../tmp-ui/org-console-check.mjs
// Uses Playwright route mocking for /api/v1 (no backend needed) + a synthetic
// UNSIGNED role token cookie so the middleware renders the SUPER_ADMIN shell.
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";

const require = createRequire(path.resolve(process.cwd(), "package.json"));
const { chromium } = require("playwright");

const BASE = process.env.BASE_URL || "http://127.0.0.1:3100";
const OUT = process.env.OUT_DIR || path.resolve(process.cwd(), "..", "docs", "ui", "org-console-2026-12-26");
fs.mkdirSync(OUT, { recursive: true });

function b64url(obj) {
  return Buffer.from(JSON.stringify(obj)).toString("base64url");
}
const TOKEN = `${b64url({ alg: "none", typ: "JWT" })}.${b64url({
  sub: "00000000-0000-0000-0000-000000000001",
  email: "superadmin@zenova.test",
  role: "SUPER_ADMIN",
  roles: ["SUPER_ADMIN"],
  exp: 2000000000,
  type: "access",
})}.sig`;

const USER = {
  id: "00000000-0000-0000-0000-000000000001",
  email: "superadmin@zenova.test",
  full_name: "Synthetic Super Admin",
  role_name: "SUPER_ADMIN",
  roles: ["SUPER_ADMIN"],
  permissions: ["*"],
  school_id: null,
  is_active: true,
};

const results = [];
function record(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}

function luminance(color) {
  if (!color) return NaN;
  const s = String(color).trim();
  if (s.startsWith("oklab(")) {
    // oklab L is perceptual lightness 0..1 — close enough for light/dark checks.
    const m = s.match(/oklab\(([\d.]+)/);
    return m ? Number(m[1]) : NaN;
  }
  const m = s.match(/[\d.]+/g);
  if (!m) return NaN;
  const [r, g, b] = m.slice(0, 3).map(Number);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

async function main() {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addCookies([
    { name: "access_token", value: TOKEN, url: BASE },
    { name: "csrf_token", value: "synthetic-csrf", url: BASE },
  ]);
  await context.addInitScript(() => {
    try {
      if (!localStorage.getItem("zenova-theme")) localStorage.setItem("zenova-theme", "light");
      if (!localStorage.getItem("erp_surface")) localStorage.setItem("erp_surface", "flat");
    } catch {}
  });

  const consoleErrors = [];
  const page = await context.newPage();
  page.on("console", (msg) => { if (msg.type() === "error") consoleErrors.push(msg.text()); });
  page.on("pageerror", (err) => consoleErrors.push("pageerror: " + err.message));

  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname;
    const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (p.endsWith("/auth/me")) return json(USER);
    if (p.endsWith("/nfc/print-requests")) return json([]);
    if (p.endsWith("/schools/lookup")) return json([]);
    if (p.includes("/notifications")) return json({ items: [], unread_count: 0, total: 0 });
    return json([]);
  });

  // ---- 1. Light theme on /super-admin/card-print ----
  const resp = await page.goto(`${BASE}/super-admin/card-print`, { waitUntil: "domcontentloaded" });
  record("HTTP 200 /super-admin/card-print (org mode, no redirect)", resp.status() === 200 && !page.url().includes("/login"), `status=${resp.status()} url=${page.url()}`);
  await page.waitForSelector("text=Card Designs by Audience", { timeout: 30000 });
  await page.waitForTimeout(500);

  const light = await page.evaluate(() => {
    const gs = (el, prop) => (el ? getComputedStyle(el).getPropertyValue(prop) : null);
    const aside = document.querySelector("aside");
    const header = document.querySelector("header");
    const main = document.querySelector("main");
    const card = main ? main.querySelector(".bg-card, [class*='bg-card']") : null;
    const html = document.documentElement;
    const tiles = Array.from(document.querySelectorAll("p")).filter((p) => ["Student Card", "Parent Card", "Teacher / Staff Card", "ZENOVA Employee Card"].includes(p.textContent.trim())).map((p) => {
      const tile = p.closest("div.relative.overflow-hidden");
      const cs = tile ? getComputedStyle(tile) : null;
      const r = tile ? tile.getBoundingClientRect() : null;
      return {
        label: p.textContent.trim(),
        backgroundImage: cs ? cs.backgroundImage : null,
        color: cs ? cs.color : null,
        width: r ? Math.round(r.width) : 0,
        height: r ? Math.round(r.height) : 0,
        x: r ? Math.round(r.x) : 0,
      };
    });
    return {
      htmlClass: html.className,
      dataTheme: html.getAttribute("data-theme"),
      bodyClass: document.body.className,
      bodyBg: getComputedStyle(document.body).backgroundColor,
      bodyColor: getComputedStyle(document.body).color,
      asideBg: gs(aside, "background-color"),
      asideColor: gs(aside, "color"),
      asideBorder: gs(aside, "border-right-color"),
      asideTokenBg: gs(aside, "--background"),
      asideTokenFg: gs(aside, "--foreground"),
      headerBg: gs(header, "background-color"),
      headerColor: gs(header, "color"),
      mainBg: gs(main, "background-color"),
      mainColor: gs(main, "color"),
      cardBg: gs(card, "background-color"),
      rootBgToken: gs(html, "--background"),
      tierTokens: ["--tier-student", "--tier-parent", "--tier-staff", "--tier-employee"].map((t) => [t, gs(html, t).trim()]),
      tiles,
    };
  });

  record("org-console body class present", light.bodyClass.includes("org-console"), `body.className="${light.bodyClass}"`);
  record("light theme: html has no .dark", !light.htmlClass.split(/\s+/).includes("dark"), `class="${light.htmlClass}" data-theme=${light.dataTheme}`);
  record("light theme: sidebar is dark (bg luminance < 0.2)", luminance(light.asideBg) < 0.2, `aside bg=${light.asideBg} token=${light.asideTokenBg}`);
  record("sidebar text is light (luminance > 0.7)", luminance(light.asideColor) > 0.7, `aside color=${light.asideColor}`);
  record("header (org-sidebar) is dark", luminance(light.headerBg) < 0.25, `header bg=${light.headerBg}`);
  record("light theme: page content follows user theme (light body bg)", luminance(light.bodyBg) > 0.85, `body bg=${light.bodyBg}`);
  record("light theme: content card is light", luminance(light.cardBg) > 0.9, `card bg=${light.cardBg}`);
  record("light theme: --tier-* tokens defined on :root", light.tierTokens.every(([, v]) => v && v !== "0 0% 0%"), JSON.stringify(light.tierTokens));

  const expectedTiers = { "Student Card": "214 70% 46%", "Parent Card": "160 55% 36%", "Teacher / Staff Card": "32 80% 48%", "ZENOVA Employee Card": "262 60% 50%" };
  record("card-print tiles: 4 tiles rendered", light.tiles.length === 4, light.tiles.map((t) => `${t.label} ${t.width}x${t.height}`).join(", "));
  record("card-print tiles: each tile has a gradient background from --tier-*", light.tiles.length === 4 && light.tiles.every((t) => /linear-gradient/.test(t.backgroundImage || "")), light.tiles.map((t) => t.backgroundImage?.slice(0, 70)).join(" | "));
  record("card-print tiles: white text on tiles", light.tiles.every((t) => t.color === "rgb(255, 255, 255)"), light.tiles.map((t) => t.color).join(", "));
  // the tile gradients encode the tier HSL values; check each tile color slightly differs
  const uniqueGradients = new Set(light.tiles.map((t) => t.backgroundImage)).size;
  record("card-print tiles: four distinct tier colours", uniqueGradients === 4, `unique=${uniqueGradients} expected=${JSON.stringify(expectedTiers)}`);

  await page.screenshot({ path: path.join(OUT, "card-print-light.png"), fullPage: false });

  // ---- 2. Dark theme: content must follow user theme (dark), chrome stays dark ----
  await page.evaluate(() => { localStorage.setItem("zenova-theme", "dark"); });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("text=Card Designs by Audience", { timeout: 30000 });
  await page.waitForTimeout(500);
  const dark = await page.evaluate(() => {
    const gs = (el, prop) => (el ? getComputedStyle(el).getPropertyValue(prop) : null);
    const aside = document.querySelector("aside");
    const main = document.querySelector("main");
    const card = main ? main.querySelector(".bg-card, [class*='bg-card']") : null;
    return {
      htmlClass: document.documentElement.className,
      dataTheme: document.documentElement.getAttribute("data-theme"),
      bodyBg: getComputedStyle(document.body).backgroundColor,
      bodyColor: getComputedStyle(document.body).color,
      asideBg: gs(aside, "background-color"),
      mainBg: gs(main, "background-color"),
      mainColor: gs(main, "color"),
      cardBg: gs(card, "background-color"),
    };
  });
  record("dark theme: html has .dark + data-theme=dark", dark.htmlClass.split(/\s+/).includes("dark") && dark.dataTheme === "dark", `class="${dark.htmlClass}" data-theme=${dark.dataTheme}`);
  record("dark theme: content follows theme (main card is dark) (luminance < 0.25)", luminance(dark.cardBg) < 0.25, `card bg=${dark.cardBg} body bg=${dark.bodyBg}`);
  record("dark theme: content text is light (luminance > 0.7)", luminance(dark.mainColor) > 0.7 || luminance(dark.bodyColor) > 0.7, `main color=${dark.mainColor} body color=${dark.bodyColor}`);
  record("dark theme: sidebar still dark", luminance(dark.asideBg) < 0.2, `aside bg=${dark.asideBg}`);
  await page.screenshot({ path: path.join(OUT, "card-print-dark.png"), fullPage: false });

  // ---- 3. Print media while DARK theme is active: must be light + chrome hidden ----
  await page.emulateMedia({ media: "print" });
  await page.waitForTimeout(300);
  const printDark = await page.evaluate(() => {
    const gs = (el, prop) => (el ? getComputedStyle(el).getPropertyValue(prop) : null);
    const aside = document.querySelector("aside");
    const header = document.querySelector("header");
    const main = document.querySelector("main");
    const html = document.documentElement;
    return {
      htmlClass: html.className,
      rootBgToken: gs(html, "--background"),
      rootFgToken: gs(html, "--foreground"),
      rootCardToken: gs(html, "--card"),
      bodyBg: gs(document.body, "background-color"),
      bodyColor: gs(document.body, "color"),
      asideDisplay: aside ? gs(aside, "display") : "none",
      headerDisplay: header ? gs(header, "display") : "none",
      mainDisplay: main ? gs(main, "display") : null,
      mainPadding: main ? gs(main, "padding") : null,
    };
  });
  record("print (dark theme active): :root --background forced light", printDark.rootBgToken.trim() === "0 0% 100%", `--background=${printDark.rootBgToken} --card=${printDark.rootCardToken}`);
  record("print (dark theme active): body background is white", luminance(printDark.bodyBg) > 0.95, `body bg=${printDark.bodyBg}`);
  record("print (dark theme active): body text is dark", luminance(printDark.bodyColor) < 0.3, `body color=${printDark.bodyColor}`);
  record("print: sidebar hidden (display: none)", printDark.asideDisplay === "none", `aside display=${printDark.asideDisplay}`);
  record("print: header hidden (display: none)", printDark.headerDisplay === "none", `header display=${printDark.headerDisplay}`);
  record("print: main content still visible", printDark.mainDisplay !== "none", `main display=${printDark.mainDisplay} padding=${printDark.mainPadding}`);
  await page.screenshot({ path: path.join(OUT, "card-print-print-media-dark-theme.png"), fullPage: false });
  await page.emulateMedia({ media: "screen" });

  // ---- 4. Print media in light theme (normal user) ----
  await page.evaluate(() => { localStorage.setItem("zenova-theme", "light"); });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("text=Card Designs by Audience", { timeout: 30000 });
  await page.emulateMedia({ media: "print" });
  await page.waitForTimeout(300);
  const printLight = await page.evaluate(() => {
    const gs = (el, prop) => (el ? getComputedStyle(el).getPropertyValue(prop) : null);
    const aside = document.querySelector("aside");
    const header = document.querySelector("header");
    return {
      rootBgToken: gs(document.documentElement, "--background").trim(),
      bodyBg: gs(document.body, "background-color"),
      bodyColor: gs(document.body, "color"),
      asideDisplay: aside ? gs(aside, "display") : "none",
      headerDisplay: header ? gs(header, "display") : "none",
    };
  });
  record("print (light theme): body white, text dark, chrome hidden", luminance(printLight.bodyBg) > 0.95 && luminance(printLight.bodyColor) < 0.3 && printLight.asideDisplay === "none" && printLight.headerDisplay === "none", JSON.stringify(printLight));
  await page.emulateMedia({ media: "screen" });

  // ---- 5. Console errors ----
  record("browser console errors = 0", consoleErrors.length === 0, consoleErrors.length ? JSON.stringify(consoleErrors.slice(0, 5)) : "none");

  fs.writeFileSync(path.join(OUT, "check-result.json"), JSON.stringify({ base: BASE, results, light, dark, printDark, printLight, consoleErrors }, null, 2));
  await browser.close();
  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => { console.error(err); process.exit(2); });
