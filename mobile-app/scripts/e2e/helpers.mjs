// Shared helpers for the ZENOVA mobile API E2E suites.
// Each suite is a standalone script that imports these helpers, runs its
// checks, and calls finish() to exit with the right code.
import process from 'node:process';

export { config } from './config.mjs';
import { config } from './config.mjs';

export const results = [];

export function check(name, cond, detail = '') {
  results.push({ name, pass: !!cond, detail: String(detail).slice(0, 220) });
  console.log(`${cond ? 'PASS' : 'FAIL'} - ${name}${detail ? ` :: ${detail}` : ''}`);
}

export function parseCookies(res) {
  const out = {};
  for (const h of (res.headers.getSetCookie ? res.headers.getSetCookie() : [])) {
    const [pair, ...attrs] = h.split(';');
    const [k, ...v] = pair.split('=');
    out[k.trim()] = {
      value: v.join('='),
      httponly: attrs.some((a) => a.trim().toLowerCase() === 'httponly'),
    };
  }
  return out;
}

export async function login(email, { base = config.baseUrl, password = config.password } = {}) {
  const r = await fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'APU-E2E' },
    body: JSON.stringify({ email, password }),
  });
  return {
    status: r.status,
    body: await r.json().catch(() => ({})),
    cookies: parseCookies(r),
  };
}

export async function getCsrf(base = config.baseUrl) {
  const r = await fetch(`${base}/auth/csrf-token`);
  return (await r.json().catch(() => ({}))).csrf_token || '';
}

export async function csrfPair(base = config.baseUrl) {
  const CSRF = await getCsrf(base);
  return { 'X-CSRF-Token': CSRF, Cookie: `csrf_token=${CSRF}` };
}

// Local TOTP (RFC 6238, SHA-1, 30s window) — matches what mfa_service issues.
export async function totp(secret, atMs, digits = 6) {
  const base32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  const bytes = [];
  for (const c of secret.replace(/=+$/, '')) {
    const idx = base32.indexOf(c.toUpperCase());
    if (idx < 0) continue;
    bits += idx.toString(2).padStart(5, '0');
    if (bits.length >= 8) {
      bytes.push(parseInt(bits.slice(0, 8), 2));
      bits = bits.slice(8);
    }
  }
  while (bytes.length < 8) bytes.push(0);
  const counter = Math.floor(atMs / 30000);
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buf.writeUInt32BE(counter >>> 0, 4);
  const crypto = await import('node:crypto');
  const hmac = crypto.createHmac('sha1', Buffer.from(bytes)).update(buf).digest();
  const off = hmac[hmac.length - 1] & 0xf;
  const code = (((hmac[off] & 0x7f) << 24) | (hmac[off + 1] << 16) | (hmac[off + 2] << 8) | hmac[off + 3]) % 10 ** digits;
  return String(code).padStart(digits, '0');
}

export async function finish(suite = 'suite') {
  const failed = results.filter((r) => !r.pass);
  console.log(`\n== ${suite}: ${results.length - failed.length}/${results.length} checks passed ==`);
  // Await a short drain, then force-exit. An immediate process.exit() races
  // libuv handle teardown on Node 24/Windows (assertion in src\\win\\async.c)
  // and aborts with a non-zero code even when every check passed. Callers
  // must `await finish(...)` so nothing runs after it.
  process.exitCode = failed.length ? 1 : 0;
  await new Promise((ok) => setTimeout(ok, 150));
  process.exit(process.exitCode);
}

export const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
