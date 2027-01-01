// HTTP helpers for the ZENOVA mobile-app contract suite.
//
// Mirrors the app's transport exactly: cookie-auth (HttpOnly cookies), CSRF
// double-submit for non-exempt mutations, and JSON bodies. Node fetch does
// not store cookies, so a CookieJar parses Set-Cookie and replays Cookie.
//
// The school backend returns {detail, code} (and request_id) on failure.
// Never prints secrets or cookie values.
const { fetch } = globalThis;

export class CookieJar {
  constructor(initial) {
    // initial: "k=v; k2=v2" string
    this.cookies = new Map();
    if (initial) this.setFromString(initial);
  }

  setFromString(s) {
    for (const part of s.split(';')) {
      const [k, ...v] = part.trim().split('=');
      if (k && v.length > 0) this.cookies.set(k.trim(), v.join('='));
    }
  }

  setFromResponse(res) {
    const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const h of setCookies) {
      const [pair, ...attrs] = h.split(';');
      const [k, ...v] = pair.split('=');
      if (!k || v.length === 0) continue;
      const key = k.trim();
      const val = v.join('=');
      // honour deletion (Max-Age=0, or expires in the past)
      const deleted = attrs.some((a) => /max-age=0/i.test(a));
      if (deleted && !attrs.some((a) => /max-age=[1-9]/i.test(a))) {
        this.cookies.delete(key);
      } else {
        this.cookies.set(key, val);
      }
    }
  }

  get(name) {
    return this.cookies.get(name) ?? null;
  }

  has(name) {
    return this.cookies.has(name);
  }

  header() {
    return Array.from(this.cookies.entries()).map(([k, v]) => `${k}=${v}`).join('; ');
  }

  get size() {
    return this.cookies.size;
  }

  // redacted names for safe logging
  get names() {
    return Array.from(this.cookies.keys()).sort().join(',');
  }
}

// Low-level request. Does NOT auto-refresh on 401. 10s timeout so a hung
// server fails a check instead of stalling the whole suite.
export async function req(url, { method = 'GET', headers = {}, body, jar, timeoutMs = 10000 } = {}) {
  const h = { ...headers };
  if (body !== undefined && !h['Content-Type']) h['Content-Type'] = 'application/json';
  const cookieHeader = jar ? jar.header() : '';
  if (cookieHeader) h['Cookie'] = cookieHeader;
  const init = { method, headers: h, signal: AbortSignal.timeout(timeoutMs) };
  if (body !== undefined) init.body = typeof body === 'string' ? body : JSON.stringify(body);
  const res = await fetch(url, init);
  if (jar) jar.setFromResponse(res);
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, ok: res.ok, headers: res.headers, json };
}

// GET a school API path with cookie auth (mirrors app web transport).
export async function apiGet(base, path, jar) {
  return req(`${base}/api/v1${path}`, { method: 'GET', jar });
}

// POST/PATCH/DELETE with CSRF double-submit (mirrors app web transport).
export async function apiSend(method, base, path, body, jar, extraHeaders = {}) {
  return req(`${base}/api/v1${path}`, {
    method,
    jar,
    body,
    headers: {
      ...extraHeaders,
      'X-CSRF-Token': jar.get('csrf_token') || '',
    },
  });
}

export function apiPost(base, path, body, jar, extraHeaders) {
  return apiSend('POST', base, path, body, jar, extraHeaders);
}

export function apiPatch(base, path, body, jar) {
  return apiSend('PATCH', base, path, body, jar);
}

// POST /auth/csrf-token to seed the jar with csrf_token cookie.
export async function seedCsrf(base, jar) {
  return req(`${base}/api/v1/auth/csrf-token`, { method: 'GET', jar });
}

// Login. Returns { status, json, jar } — jar holds access/refresh cookies.
export async function login(base, email, password) {
  const jar = new CookieJar();
  const res = await req(`${base}/api/v1/auth/login`, {
    method: 'POST',
    jar,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return { ...res, jar };
}

// Build a jar from a saved "k=v; k2=v2" session cookie string.
export function jarFromCookieString(cookieString) {
  return new CookieJar(cookieString);
}

// TOTP (RFC 6238) for MFA contract tests. SHA1, 6 digits, 30s step.
import crypto from 'node:crypto';

function base32Decode(b32) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of b32.replace(/=+$/, '').toUpperCase()) {
    const idx = alphabet.indexOf(c);
    if (idx === -1) continue;
    bits += idx.toString(2).padStart(5, '0');
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  return Buffer.from(bytes);
}

export function totp(secret, forTime = Date.now(), step = 30) {
  const key = base32Decode(secret);
  const counter = Math.floor(forTime / 1000 / step);
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buf.writeUInt32BE(counter % 2 ** 32 >>> 0, 4);
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code = (
    ((hmac[offset] & 0x7f) << 24)
    | ((hmac[offset + 1] & 0xff) << 16)
    | ((hmac[offset + 2] & 0xff) << 8)
    | (hmac[offset + 3] & 0xff)
  ) % 1_000_000;
  return String(code).padStart(6, '0');
}

// Accepts current or previous step (clock-skew tolerance, matches server).
export function totpWindow(secret) {
  return [totp(secret), totp(secret, Date.now() - 30_000)];
}

export function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
