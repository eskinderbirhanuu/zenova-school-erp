// Supplemental: axe + clipping on the public /super-admin/login page with Amharic labels
// (the login page is English-only in the app; labels are replaced in the page to test Amharic).
// Run from ZENOVA-ui/frontend: node ../tmp-ui/axe-login-am.mjs
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";

const require = createRequire(path.resolve(process.cwd(), "package.json"));
const { chromium } = require("playwright");
const BASE = process.env.BASE_URL || "http://127.0.0.1:3100";
const OUT = path.resolve(process.cwd(), "..", "tmp-ui", "axe-login-am.json");
const AXE_PATH = path.resolve(process.cwd(), "node_modules", "axe-core", "axe.min.js");
const MAP = {
  "ZENOVA Control Center": "የዘኖቫ ቁጥጥር ማዕከል",
  "Enterprise platform access": "የድርጅት መድረክ መዳረሻ",
  "Authorized personnel only": "ለተፈቀደላቸው ሠራተኞች ብቻ",
  "Email": "ኢሜይል",
  "Password": "የይለፍ ቃል",
  "Sign In": "ግባ",
  "Two-factor authentication": "ሁለት-ደረጃ ማረጋገጫ",
  "Authentication code": "የማረጋገጫ ኮድ",
  "Verify & Sign In": "አረጋግጥና ግባ",
};

async function main() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const runs = [];
  for (const vp of [{ width: 360, height: 800 }, { width: 768, height: 1024 }]) {
    for (const theme of ["light", "dark"]) {
      await page.setViewportSize(vp);
      await page.goto(`${BASE}/super-admin/login`, { waitUntil: "domcontentloaded" });
      await page.evaluate((t) => { try { localStorage.setItem("zenova-theme", t); } catch {} }, theme);
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector('button[type="submit"]', { timeout: 20000 });
      await page.waitForLoadState("networkidle").catch(() => {});
      await page.waitForTimeout(400);
      const replaced = await page.evaluate((map) => {
        let n = 0;
        const walk = (root) => {
          for (const el of root.querySelectorAll("h1, h2, h3, p, span, a, button, th, td, label, li")) {
            if (el.children.length > 0 || el.closest("script, style")) continue;
            const txt = (el.textContent || "").trim();
            if (map[txt]) { el.textContent = map[txt]; n++; }
          }
        };
        walk(document.body);
        return n;
      }, MAP);
      const clip = await page.evaluate(() => {
        const hasAm = (s) => /[\u1200-\u137f]/.test(s);
        const vw = innerWidth; const clipped = []; const offscreen = [];
        for (const el of document.querySelectorAll("body *")) {
          const cs = getComputedStyle(el);
          if (cs.display === "none" || cs.visibility === "hidden") continue;
          const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && hasAm(n.textContent || ""));
          if (!own) continue;
          const r = el.getBoundingClientRect(); if (r.width === 0 || r.height === 0) continue;
          if (el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== "visible") clipped.push({ text: el.textContent.trim().slice(0, 60) });
          if (r.right > vw + 1 || r.left < -1) offscreen.push({ text: el.textContent.trim().slice(0, 60), right: Math.round(r.right), viewport: vw });
        }
        return {
          documentOverflowX: document.documentElement.scrollWidth > vw + 1,
          clipped, offscreen, htmlLang: document.documentElement.getAttribute("lang"),
          amharicTextNodes: (document.body.innerText.match(/[\u1200-\u137f]/g) || []).length,
          amharicSamples: []
        };
      });
      await page.addScriptTag({ path: AXE_PATH });
      const violations = await page.evaluate(async () => {
        const res = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] }, resultTypes: ["violations"] });
        return res.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, helpUrl: v.helpUrl, tags: v.tags, wcag: v.tags.some((t) => t.startsWith("wcag")), nodes: v.nodes.length, targets: v.nodes.slice(0, 4).map((n) => n.target.join(" ")), summaries: v.nodes.slice(0, 3).map((n) => (n.failureSummary || "").replace(/\s+/g, " ").slice(0, 220)) }));
      });
      runs.push({ page: "login", width: vp.width, theme, lang: "am", replaced, clip, violations });
      console.log(`login ${vp.width} ${theme} am: replaced=${replaced} violations=${violations.length} amNodes=${clip.amharicTextNodes} overflowX=${clip.documentOverflowX} clipped=${clip.clipped.length} offscreen=${clip.offscreen.length}`);
    }
  }
  fs.writeFileSync(OUT, JSON.stringify({ runs }, null, 2));
  await browser.close();
}
main().catch((e) => { console.error(e); process.exit(2); });
