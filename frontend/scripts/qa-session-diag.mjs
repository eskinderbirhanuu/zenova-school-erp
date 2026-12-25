// Diagnostic: log in as a role, then report cookies + /auth/me + page access.
import { chromium } from 'playwright';

const BASE = 'http://localhost:8080';
const EMAIL = process.env.QA_EMAIL;
const PASSWORD = process.env.QA_PASSWORD || 'DryrunTest123!';

const browser = await chromium.launch();
const ctx = await browser.newContext();
const page = await ctx.newPage();
const events = [];
page.on('response', (r) => {
  const u = new URL(r.url());
  if (u.pathname.includes('/api/v1/auth/')) events.push(`${r.status()} ${u.pathname}`);
});

await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
await page.fill('input[name="email"]', EMAIL);
await page.fill('input[name="password"]', PASSWORD);
await page.click('button[type="submit"], button:has-text("Sign In")');
await page.waitForTimeout(6000);

const cookies = (await ctx.cookies()).map((c) => ({ name: c.name, valueLen: (c.value || '').length, secure: c.secure, sameSite: c.sameSite }));
const me = await page.evaluate(async () => {
  const r = await fetch('/api/v1/auth/me', { credentials: 'include' });
  return { status: r.status, body: (await r.text()).slice(0, 160) };
});
const tokenPayload = await page.evaluate(() => {
  const raw = document.cookie; // access_token is HttpOnly, so this only shows csrf
  return raw;
});
console.log(JSON.stringify({ email: EMAIL, url: page.url(), cookies, me, docCookie: tokenPayload, authCalls: events }, null, 1));
await browser.close();
