// Phase C admin page sweep — real browser, real session.
// Logs in once, then visits every admin route and records:
//   - uncaught page errors (JS exceptions)
//   - console errors
//   - failed API responses (status >= 400)
//   - visible error-boundary text
// Usage: node scripts/qa-admin-sweep.mjs [baseUrl]
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';

const BASE = process.argv[2] || 'http://localhost:8080';
const EMAIL = process.env.QA_EMAIL || 'roleadmin@zenova.app';
const PASSWORD = process.env.QA_PASSWORD || 'DryrunTest123!';

const ROUTES_FROM_FILE = process.argv[3] || null;
const DEFAULT_ROUTES = [
  '/admin',
  '/admin/dashboard',
  '/admin/students',
  '/admin/students/register',
  '/admin/branches',
  '/admin/branches/new',
  '/admin/directors',
  '/admin/directors/new',
  '/admin/classes',
  '/admin/subjects',
  '/admin/timetable',
  '/admin/academic-years',
  '/admin/analytics',
  '/admin/announcements',
  '/admin/audit',
  '/admin/device-changes',
  '/admin/exports',
  '/admin/password-recovery',
  '/admin/report-cards',
  '/admin/reports',
  '/admin/school',
  '/admin/settings',
  '/admin/setup',
  '/admin/telegram',
];

const ROUTES = ROUTES_FROM_FILE
  ? readFileSync(ROUTES_FROM_FILE, 'utf8')
      .split('\n')
      .map((s) => s.trim())
      .filter((s) => s.startsWith('/') && !s.includes('['))
  : DEFAULT_ROUTES;

const IGNORE_API = [/\/auth\/me$/, /\/auth\/csrf-token$/, /\/config\/features$/, /\/auth\/refresh$/];
const ERROR_TEXT = /something went wrong|application error|client-side exception|unhandled runtime error/i;

const browser = await chromium.launch();
const context = await browser.newContext({ ignoreHTTPSErrors: true });
const page = await context.newPage();

let pageErrors = [];
let consoleErrors = [];
let apiFails = [];
page.on('pageerror', (e) => pageErrors.push(String(e).split('\n')[0]));
page.on('console', (m) => {
  if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200));
});
page.on('response', (r) => {
  const u = new URL(r.url());
  if (u.pathname.startsWith('/api/') && r.status() >= 400 && !IGNORE_API.some((re) => re.test(u.pathname))) {
    apiFails.push(`${r.status()} ${u.pathname}${u.search.slice(0, 40)}`);
  }
});

await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
await page.fill('input[name="email"]', EMAIL);
await page.fill('input[name="password"]', PASSWORD);
await page.click('button[type="submit"], button:has-text("Sign In")');
await page.waitForURL(process.env.QA_URL_GLOB || '**/admin/**', { timeout: 30000 });
// Let the post-login redirect + auth query settle; navigating mid-flight makes the
// client router treat the session as unauthenticated and bounce to /login.
await page.waitForTimeout(2500);
console.log(`login ok → ${page.url()}`);

const results = [];
for (const route of ROUTES) {
  pageErrors = [];
  consoleErrors = [];
  apiFails = [];
  let status = 0;
  try {
    const resp = await page.goto(BASE + route, { waitUntil: 'domcontentloaded', timeout: 45000 });
    status = resp ? resp.status() : 0;
    await page.waitForTimeout(2000);
  } catch (e) {
    pageErrors.push(`navigation: ${String(e).split('\n')[0]}`);
  }
  const bodyText = await page.evaluate(() => document.body.innerText.slice(0, 4000)).catch(() => '');
  const boundary = ERROR_TEXT.test(bodyText);
  const thin = bodyText.trim().length < 200;
  const broke = pageErrors.length || boundary;
  results.push({ route, status, boundary, thin, pageErrors, consoleErrors, apiFails, finalUrl: page.url() });
  console.log(
    `${broke ? 'FAIL' : 'ok  '} ${route.padEnd(34)} ${status}` +
      (boundary ? ' ERROR_BOUNDARY' : '') +
      (thin ? ' THIN_BODY' : '') +
      (pageErrors.length ? ` pageErrors=${JSON.stringify(pageErrors.slice(0, 2))}` : '') +
      (apiFails.length ? ` api=${JSON.stringify([...new Set(apiFails)].slice(0, 4))}` : '') +
      (consoleErrors.length ? ` console=${JSON.stringify([...new Set(consoleErrors)].slice(0, 2))}` : '')
  );
}

const failed = results.filter((r) => r.pageErrors.length || r.boundary);
console.log(`\nRESULT: ${results.length - failed.length}/${results.length} pages rendered without errors`);
if (failed.length) {
  console.log('FAILED:', failed.map((f) => f.route).join(', '));
}
await browser.close();
process.exit(0);
