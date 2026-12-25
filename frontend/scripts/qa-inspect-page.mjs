// Inspect what a portal page actually renders (text + key DOM markers).
import { chromium } from 'playwright';

const BASE = process.env.QA_BASE || 'http://localhost:8080';
const EMAIL = process.env.QA_EMAIL;
const PASSWORD = process.env.QA_PASSWORD || 'DryrunTest123!';
const GLOB = process.env.QA_URL_GLOB || '**/admin/**';
const PAGE = process.env.QA_PAGE;

const HEADED = process.env.QA_HEADED === '1';
const browser = await chromium.launch({ headless: !HEADED });
const page = await (await browser.newContext()).newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).split('\n')[0]));
page.on('console', (m) => m.type() === 'error' && errs.push(m.text().slice(0, 160)));

await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
await page.fill('input[name="email"]', EMAIL);
await page.fill('input[name="password"]', PASSWORD);
await page.click('button[type="submit"], button:has-text("Sign In")');
await page.waitForURL(GLOB, { timeout: 30000 });
const target = BASE + '/' + String(PAGE).replace(/^\/+/, '');
const cookiesBefore = (await page.context().cookies()).map((c) => c.name);
const chain = [];
page.on('response', (r) => {
  const u = new URL(r.url());
  if (u.pathname.startsWith('/api/') || r.status() >= 400) chain.push(`RESP ${r.status()} ${r.url()}`);
});
page.on('requestfailed', (r) => {
  const u = new URL(r.url());
  if (u.pathname.startsWith('/api/')) chain.push(`FAIL ${r.failure()?.errorText} ${u.pathname}`);
});
page.on('request', (r) => {
  const u = new URL(r.url());
  if (u.pathname.startsWith('/api/') || /auth|\/me/.test(u.pathname)) chain.push(`REQ  ${r.url()}`);
});
const resp = await page.goto(target, { waitUntil: 'domcontentloaded' });
console.log('GOTO status:', resp ? resp.status() : 'none', '| cookies:', JSON.stringify(cookiesBefore));
await page.waitForTimeout(4000);
console.log('CHAIN:', JSON.stringify(chain.slice(0, 25)));
const text = await page.evaluate(() => document.body.innerText);
const html = await page.evaluate(() => document.body.innerHTML.slice(0, 1200));
console.log('URL:', page.url());
console.log('TEXT_LEN:', text.length);
console.log('TEXT:', JSON.stringify(text.slice(0, 1200)));
console.log('ERRORS:', JSON.stringify(errs.slice(0, 6)));
console.log('HTML_HEAD:', html.slice(0, 600));
await browser.close();
