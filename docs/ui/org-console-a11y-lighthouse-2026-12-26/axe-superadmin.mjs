// Axe (WCAG 2.1/2.2 A/AA + best-practice) + Amharic text/clipping checks on the key
// super-admin (org-mode) console pages served by the standalone production build behind
// the local proxy (127.0.0.1:3100) with a real local backend login.
// Run from ZENOVA-ui/frontend: node ../tmp-ui/axe-superadmin.mjs
import { createRequire } from "node:module";
import crypto from "node:crypto";
import path from "node:path";
import fs from "node:fs";

const require = createRequire(path.resolve(process.cwd(), "package.json"));
const { chromium } = require("playwright");

const BASE = process.env.BASE_URL || "http://127.0.0.1:3100";
const OUT = path.resolve(process.cwd(), "..", "tmp-ui", "axe-results.json");
const SHOTS = path.resolve(process.cwd(), "..", "docs", "ui", "org-console-a11y-lighthouse-2026-12-26");
fs.mkdirSync(SHOTS, { recursive: true });
const AXE_PATH = path.resolve(process.cwd(), "node_modules", "axe-core", "axe.min.js");

const EMAIL = "eskinderbirhanuu@gmail.com";
const PASSWORD = "Zenova@2026Admin!";
const MFA_SECRET = "JBSWY3DPEHPK3PXP"; // seeded for this temp DB only

function base32Decode(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of secret.toUpperCase().replace(/=+$/, "")) bits += alphabet.indexOf(ch).toString(2).padStart(5, "0");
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

const PAGES = [
  { key: "login", path: "/super-admin/login", public: true, ready: 'button[type="submit"]' },
  { key: "dashboard", path: "/super-admin/dashboard", ready: "main h1" },
  { key: "schools", path: "/super-admin/schools", ready: "main h1" },
  { key: "licenses", path: "/super-admin/licenses", ready: "main h1" },
  { key: "card-print", path: "/super-admin/card-print", ready: "text=Card Designs by Audience" },
  { key: "settings", path: "/super-admin/settings", ready: "main h1" },
];
const WIDTHS = [{ width: 360, height: 800 }, { width: 768, height: 1024 }];
const THEMES = ["light", "dark"];
const LANGS = ["en", "am"];

// Amharic label samples used for the "am" pass (the console UI itself has no i18n yet, so the
// visible labels are replaced in the page to test Amharic glyph rendering and layout width).
const AM_MAP = {
  "Mission Control": "የቁጥጥር ማዕከል",
  "Card Printing": "ካርድ ማተም",
  "Card Designs by Audience": "የካርድ ንድፎች በተጠቃሚ ዓይነት",
  "Partner Schools": "አጋር ትምህርት ቤቶች",
  "All Schools": "ሁሉም ትምህርት ቤቶች",
  "New School": "አዲስ ትምህርት ቤት",
  "Fleet Health": "የመርከቦች ጤና",
  "License Keys": "የፈቃድ ቁልፎች",
  "Generate License": "ፈቃድ ፍጠር",
  "Device Changes": "የመሣሪያ ለውጦች",
  "Financial Control": "የፋይናንስ ቁጥጥር",
  "School Admins": "የትምህርት ቤት አስተዳዳሪዎች",
  "Internal Staff": "የውስጥ ሠራተኞች",
  "Support Center": "የድጋፍ ማዕከል",
  "System Health": "የሥርዓት ጤና",
  "Backup Manager": "የምትኬ አስተዳደር",
  "Reports": "ሪፖርቶች",
  "Audit Center": "የኦዲት ማዕከል",
  "Platform Revenue": "የመድረክ ገቢ",
  "Platform Services": "የመድረክ አገልግሎቶች",
  "Settings": "ቅንብሮች",
  "Backups": "ምትኬዎች",
  "Dashboard": "ዳሽቦርድ",
  "Sign Out": "ውጣ",
  "Search": "ፈልግ",
  "All": "ሁሉም",
  "pending": "በመጠባበቅ ላይ",
  "approved": "ጸድቋል",
  "printed": "ታትሟል",
  "rejected": "አልተቀበሉም",
  "Pending": "በመጠባበቅ ላይ",
  "Approved": "ጸድቋል",
  "Printed": "ታትሟል",
  "Rejected": "አልተቀበሉም",
  "Print Queue": "የህትመት ወረፋ",
  "Add School": "ትምህርት ቤት ጨምር",
  "New License": "አዲስ ፈቃድ",
  "Save": "አስቀምጥ",
  "Cancel": "ተወው",
  "Students": "ተማሪዎች",
  "Status": "ሁኔታ",
  "Actions": "ተግባራት",
  "Name": "ስም",
  "Code": "ኮድ",
  "Card Type": "የካርድ ዓይነት",
  "School": "ትምህርት ቤት",
  "Reference": "ማጣቀሻ",
  "Notes": "ማስታወሻ",
  "Requested": "የተጠየቀበት",
};

async function setTheme(page, theme) {
  await page.evaluate((t) => {
    try { localStorage.setItem("zenova-theme", t); localStorage.setItem("erp_surface", "flat"); } catch {}
  }, theme);
}

async function applyAmharic(page) {
  return page.evaluate((map) => {
    const latin = /[A-Za-z]/;
    let replaced = 0;
    const walk = (root) => {
      for (const el of root.querySelectorAll("h1, h2, h3, p, span, a, button, th, td, label, li")) {
        if (el.closest("script, style")) continue;
        if (el.children.length > 0) continue;
        const txt = (el.textContent || "").trim();
        if (!txt || !latin.test(txt)) continue;
        if (map[txt]) { el.textContent = map[txt]; replaced++; }
      }
    };
    walk(document.body);
    return replaced;
  }, AM_MAP);
}

async function clipReport(page) {
  return page.evaluate(() => {
    const hasAm = (s) => /[\u1200-\u137f]/.test(s);
    const vw = window.innerWidth;
    const clipped = [];
    const offscreen = [];
    for (const el of document.querySelectorAll("body *")) {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && hasAm(n.textContent || ""));
      if (!own) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== "visible") {
        clipped.push({ tag: el.tagName.toLowerCase(), text: el.textContent.trim().slice(0, 60), scrollWidth: el.scrollWidth, clientWidth: el.clientWidth });
      }
      if (r.right > vw + 1 || r.left < -1) {
        offscreen.push({ tag: el.tagName.toLowerCase(), text: el.textContent.trim().slice(0, 60), left: Math.round(r.left), right: Math.round(r.right), viewport: vw });
      }
    }
    return {
      documentOverflowX: document.documentElement.scrollWidth > vw + 1,
      scrollWidth: document.documentElement.scrollWidth,
      viewport: vw,
      clipped,
      offscreen,
      htmlLang: document.documentElement.getAttribute("lang"),
      amharicTextNodes: document.body.innerText ? (document.body.innerText.match(/[\u1200-\u137f]/g) || []).length : 0,
      amharicSamples: Array.from(document.querySelectorAll("body *")).filter((el) => {
        const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && hasAm(n.textContent || ""));
        return own && el.textContent.trim().length > 0;
      }).slice(0, 8).map((el) => el.textContent.trim().slice(0, 60)),
    };
  });
}

async function runAxe(page) {
  await page.addScriptTag({ path: AXE_PATH });
  return page.evaluate(async () => {
    const res = await window.axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] },
      resultTypes: ["violations"],
    });
    return res.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      description: v.description,
      helpUrl: v.helpUrl,
      tags: v.tags,
      wcag: v.tags.some((t) => t.startsWith("wcag")),
      nodes: v.nodes.length,
      targets: v.nodes.slice(0, 4).map((n) => n.target.join(" ")),
      summaries: v.nodes.slice(0, 3).map((n) => (n.failureSummary || "").replace(/\s+/g, " ").slice(0, 220)),
    }));
  });
}

async function login(page) {
  await page.goto(`${BASE}/super-admin/login`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('input[type="email"]', { timeout: 30000 });
  await page.fill('input[type="email"]', EMAIL);
  await page.fill('input[type="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForSelector("text=Two-factor authentication", { timeout: 20000 });
  await page.waitForSelector('input[placeholder="000000"]', { timeout: 15000 });
  await page.fill('input[placeholder="000000"]', totp(MFA_SECRET));
  await page.click('form button[type="submit"]');
  await page.waitForURL("**/super-admin/dashboard**", { timeout: 30000 });
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(500);
}

async function main() {
  const browser = await chromium.launch();
  const runs = [];

  // Logged-in context for the console pages
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const consoleErrors = [];
  page.on("pageerror", (e) => consoleErrors.push(`pageerror: ${e.message}`));
  await login(page);
  console.log("logged in:", page.url());

  // Public login page context (no cookies)
  const anonCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const anonPage = await anonCtx.newPage();

  for (const pg of PAGES) {
    for (const vp of WIDTHS) {
      for (const theme of THEMES) {
        for (const lang of LANGS) {
          const target = pg.public ? anonPage : page;
          await target.setViewportSize({ width: vp.width, height: vp.height });
          if (pg.public) {
            await target.goto(`${BASE}${pg.path}`, { waitUntil: "domcontentloaded" });
            await setTheme(target, theme);
            await target.reload({ waitUntil: "domcontentloaded" });
          } else {
            await setTheme(target, theme);
            await target.goto(`${BASE}${pg.path}`, { waitUntil: "domcontentloaded" });
          }
          try {
            await target.waitForSelector(pg.ready, { timeout: 25000 });
          } catch (e) {
            console.log(`ready timeout ${pg.key} ${vp.width} ${theme} ${lang}: ${e.message.slice(0, 80)}`);
          }
          await target.waitForLoadState("networkidle").catch(() => {});
          await target.waitForTimeout(400);

          let replaced = 0;
          if (lang === "am") replaced = await applyAmharic(target);
          const state = await target.evaluate(() => ({
            htmlClass: document.documentElement.className,
            dataTheme: document.documentElement.getAttribute("data-theme"),
            h1: (document.querySelector("main h1, h1") || {}).textContent || "",
            url: location.href,
          }));
          const clip = await clipReport(target);
          const violations = await runAxe(target);

          const run = {
            page: pg.key, path: pg.path, width: vp.width, theme, lang, replaced,
            state, clip, violations,
          };
          runs.push(run);
          console.log(`${pg.key} ${vp.width} ${theme} ${lang}: violations=${violations.length} (${violations.reduce((n, v) => n + v.nodes, 0)} nodes) amNodes=${clip.amharicTextNodes} overflowX=${clip.documentOverflowX} clipped=${clip.clipped.length} offscreen=${clip.offscreen.length} theme=${state.dataTheme} dark=${state.htmlClass.includes("dark")}`);

          if (["dashboard", "card-print", "settings", "login"].includes(pg.key) && vp.width === 360 && lang === "am" && theme === "dark") {
            await target.screenshot({ path: path.join(SHOTS, `axe-${pg.key}-360-dark-am.png`), fullPage: false });
          }
          if (pg.key === "dashboard" && vp.width === 768 && lang === "am" && theme === "light") {
            await target.screenshot({ path: path.join(SHOTS, "axe-dashboard-768-light-am.png"), fullPage: false });
          }
        }
      }
    }
  }

  fs.writeFileSync(OUT, JSON.stringify({ base: BASE, pages: PAGES.map((p) => p.path), widths: WIDTHS.map((w) => w.width), themes: THEMES, langs: LANGS, runs, pageErrors: consoleErrors }, null, 2));
  console.log("wrote", OUT);
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(2); });
