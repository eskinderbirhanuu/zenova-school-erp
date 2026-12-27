// Lighthouse (13.x) runs on the key super-admin (org-mode) console pages served by the
// standalone build behind the local proxy (127.0.0.1:3100) with a real local backend login.
// Matrix: 6 pages × widths 360 / 768 (mobile emulation) × themes light / dark.
// Theme is passed to Lighthouse via the proxy's ?__lh_theme=... injection (Lighthouse clears
// localStorage). Session cookies come from a real Playwright login and stay in memory only.
// Run from ZENOVA-ui/frontend: node ../tmp-ui/lighthouse-superadmin.mjs
import { createRequire } from "node:module";
import crypto from "node:crypto";
import path from "node:path";
import fs from "node:fs";
import { spawn, spawnSync } from "node:child_process";

const require = createRequire(path.resolve(process.cwd(), "package.json"));
const { chromium } = require("playwright");
const TOOLS = path.resolve(process.cwd(), "..", "tmp-ui", "tools");
const toolsRequire = createRequire(path.join(TOOLS, "package.json"));
const chromeLauncher = toolsRequire("chrome-launcher");
const LH_CLI = path.join(TOOLS, "node_modules", "lighthouse", "cli", "index.js");
const CHROME_PATH = "C:/Program Files/Google/Chrome/Application/chrome.exe";

const BASE = process.env.BASE_URL || "http://127.0.0.1:3110"; // anonymous proxy (no session)
const BASE_AUTH = process.env.AUTH_BASE_URL || "http://127.0.0.1:3112"; // proxy that adds the session cookie in memory
const AUTH_PROXY_PORT = new URL(BASE_AUTH).port;
const OUTDIR = path.resolve(process.cwd(), "..", "tmp-ui", "lh-results");
fs.mkdirSync(OUTDIR, { recursive: true });
const OUT = path.resolve(process.cwd(), "..", "tmp-ui", "lighthouse-results.json");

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
  { key: "login", path: "/super-admin/login" },
  { key: "dashboard", path: "/super-admin/dashboard" },
  { key: "schools", path: "/super-admin/schools" },
  { key: "licenses", path: "/super-admin/licenses" },
  { key: "card-print", path: "/super-admin/card-print" },
  { key: "settings", path: "/super-admin/settings" },
];
const VIEWPORTS = [
  { width: 360, height: 800 },
  { width: 768, height: 1024 },
];
const THEMES = ["light", "dark"];
const CATEGORIES = ["performance", "accessibility", "best-practices", "seo"];

async function getCookieHeader() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/super-admin/login`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('input[type="email"]', { timeout: 30000 });
  await page.fill('input[type="email"]', EMAIL);
  await page.fill('input[type="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForSelector('input[placeholder="000000"]', { timeout: 20000 });
  await page.fill('input[placeholder="000000"]', totp(MFA_SECRET));
  await page.click('form button[type="submit"]');
  await page.waitForURL("**/super-admin/dashboard**", { timeout: 30000 });
  await page.waitForLoadState("networkidle").catch(() => {});
  const cookies = await ctx.cookies();
  // pre-flight: the proxy's ?__lh_theme=dark injection must actually activate dark mode
  await page.goto(`${BASE}/super-admin/dashboard?__lh_theme=dark`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("main h1", { timeout: 25000 });
  await page.waitForTimeout(500);
  const dark = await page.evaluate(() => ({ cls: document.documentElement.className, dt: document.documentElement.getAttribute("data-theme") }));
  await page.goto(`${BASE}/super-admin/dashboard?__lh_theme=light`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("main h1", { timeout: 25000 });
  await page.waitForTimeout(500);
  const light = await page.evaluate(() => ({ cls: document.documentElement.className, dt: document.documentElement.getAttribute("data-theme") }));
  console.log("theme preflight dark:", JSON.stringify(dark), "light:", JSON.stringify(light));
  await browser.close();
  if (!String(dark.dt).includes("dark") || !String(light.dt).includes("light") && String(light.dt) === "dark") {
    throw new Error("theme injection preflight failed");
  }
  return cookies.filter((c) => c.domain === "127.0.0.1" || c.domain === "localhost").map((c) => `${c.name}=${c.value}`).join("; ");
}

function summarize(lhr) {
  const cats = {};
  for (const [k, v] of Object.entries(lhr.categories || {})) cats[k] = v.score == null ? null : Math.round(v.score * 100);
  const failing = [];
  for (const cat of Object.values(lhr.categories || {})) {
    for (const ref of cat.auditRefs || []) {
      const a = lhr.audits?.[ref.id];
      if (!a) continue;
      if ((ref.weight || 0) > 0 && a.score !== null && a.score !== undefined && a.score < 1) {
        failing.push({
          category: cat.id,
          id: a.id,
          title: a.title,
          score: a.score,
          weight: ref.weight,
          displayValue: a.displayValue || "",
          items: (a.details?.items || []).length,
        });
      }
    }
  }
  // accessibility audit failures also exist without weight (informational)
  const a11yFails = Object.values(lhr.audits || {})
    .filter((a) => a.score !== null && a.score !== undefined && a.score < 1 && a.id !== "color-contrast" &&
      Object.keys(lhr.categories?.accessibility?.auditRefs ? Object.fromEntries(lhr.categories.accessibility.auditRefs.map((r) => [r.id, r])) : {}).includes(a.id));
  for (const a of a11yFails) {
    if (!failing.some((f) => f.id === a.id)) {
      failing.push({ category: "accessibility", id: a.id, title: a.title, score: a.score, weight: 0, displayValue: a.displayValue || "", items: (a.details?.items || []).length });
    }
  }
  const raw = (key) => lhr.audits?.[key]?.displayValue || null;
  return {
    scores: cats,
    metrics: {
      lcp: raw("largest-contentful-paint"),
      fcp: raw("first-contentful-paint"),
      cls: lhr.audits?.["cumulative-layout-shift"]?.numericValue ?? null,
      tbt: raw("total-blocking-time"),
      si: raw("speed-index"),
    },
    failing,
  };
}

async function main() {
  const cookieHeader = await getCookieHeader();
  console.log("login ok, cookies:", cookieHeader.split("; ").length);

  const chrome = await chromeLauncher.launch({
    chromePath: CHROME_PATH,
    chromeFlags: ["--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--disable-extensions", "--no-first-run"],
  });
  console.log("chrome port", chrome.port);

  // Authenticated proxy on :3102 for the logged-in pages (cookie added in memory from env).
  const proxyPath = path.resolve(process.cwd(), "..", "tmp-ui", "nginx-proxy-lh.mjs");
  const authProxy = spawn(process.execPath, [proxyPath], {
    env: { ...process.env, PROXY_PORT: AUTH_PROXY_PORT, LH_COOKIE: cookieHeader },
    stdio: "ignore",
  });
  let proxyUp = false;
  for (let i = 0; i < 40 && !proxyUp; i++) {
    await new Promise((r) => setTimeout(r, 250));
    proxyUp = await fetch(`${BASE_AUTH}/api/v1/health/live`).then((r) => r.ok).catch(() => false);
  }
  if (!proxyUp) throw new Error(`auth proxy did not start on :${AUTH_PROXY_PORT}`);
  console.log(`auth proxy :${AUTH_PROXY_PORT} ready`);

  const runs = [];
  try {
    for (const pg of PAGES) {
      const base = pg.key === "login" ? BASE : BASE_AUTH;
      for (const vp of VIEWPORTS) {
        for (const theme of THEMES) {
          const url = `${base}${pg.path}?__lh_theme=${theme}`;
          const outPath = path.join(OUTDIR, `${pg.key}-${vp.width}-${theme}.json`);
          const args = [
            LH_CLI, url,
            "--output=json", `--output-path=${outPath}`, "--quiet",
            `--port=${chrome.port}`,
            "--only-categories=" + CATEGORIES.join(","),
            "--form-factor=mobile",
            "--screenEmulation.mobile=true",
            `--screenEmulation.width=${vp.width}`,
            `--screenEmulation.height=${vp.height}`,
            "--screenEmulation.deviceScaleFactor=2",
            "--throttling-method=simulate",
          ];
          const t0 = Date.now();
          const res = spawnSync(process.execPath, args, { encoding: "utf8", timeout: 180000 });
          const secs = ((Date.now() - t0) / 1000).toFixed(1);
          if (res.status !== 0 || !fs.existsSync(outPath)) {
            console.log(`${pg.key} ${vp.width} ${theme}: FAILED status=${res.status} ${(res.stderr || res.stdout || "").slice(-400)}`);
            runs.push({ page: pg.key, path: pg.path, width: vp.width, theme, url, error: `exit ${res.status}`, stderr: (res.stderr || "").slice(-500) });
            continue;
          }
          const lhr = JSON.parse(fs.readFileSync(outPath, "utf8"));
          const finalPath = (() => { try { return new URL(lhr.finalDisplayedUrl).pathname; } catch { return ""; } })();
          const redirectedToLogin = pg.key !== "login" && finalPath === "/super-admin/login";
          if (redirectedToLogin) {
            console.log(`${pg.key} ${vp.width} ${theme}: ERROR redirected to login`);
            runs.push({ page: pg.key, path: pg.path, width: vp.width, theme, url, error: "redirected to login", finalUrl: lhr.finalDisplayedUrl });
            continue;
          }
          const sum = summarize(lhr);
          runs.push({
            page: pg.key, path: pg.path, width: vp.width, theme, url, seconds: Number(secs),
            lighthouseVersion: lhr.lighthouseVersion, finalUrl: lhr.finalDisplayedUrl,
            fetchTime: lhr.fetchTime, scores: sum.scores, metrics: sum.metrics, failing: sum.failing,
            runtimeError: lhr.runtimeError ? lhr.runtimeError.message : null,
          });
          console.log(`${pg.key} ${vp.width} ${theme}: P=${sum.scores.performance} A=${sum.scores.accessibility} BP=${sum.scores["best-practices"]} SEO=${sum.scores.seo} fails=${sum.failing.length} (${secs}s)`);
          fs.writeFileSync(OUT, JSON.stringify({ base: BASE, pages: PAGES.map((p) => p.path), widths: VIEWPORTS.map((v) => v.width), themes: THEMES, categories: CATEGORIES, runs }, null, 2));
        }
      }
    }
  } finally {
    try { await chrome.kill(); } catch {}
    try { authProxy.kill(); } catch {}
  }
  fs.writeFileSync(OUT, JSON.stringify({ base: BASE, pages: PAGES.map((p) => p.path), widths: VIEWPORTS.map((v) => v.width), themes: THEMES, categories: CATEGORIES, runs }, null, 2));
  console.log("wrote", OUT);
}

main().catch((e) => { console.error(e); process.exit(2); });
