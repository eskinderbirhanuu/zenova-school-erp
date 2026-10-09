// MFA E2E: exact flow from MFAScreen + services/auth.ts:
// login(mfa_enabled user) -> mfa_required+mfa_token -> POST /auth/mfa/login {mfa_token, mfa_code}
// TOTP code computed locally from the base32 secret (30s window, server
// accepts current+previous). Cleans up by disabling MFA at the end so the
// suite is re-runnable.
import process from 'node:process';
import { config, check, finish, login, parseCookies, csrfPair, totp, sleep } from './helpers.mjs';

const BASE = config.baseUrl;
const j = async (r) => r.json().catch(() => ({}));

// 0) sanity: /auth/mfa/login with garbage token -> 401
const hdr = await csrfPair();
const junk = await fetch(`${BASE}/auth/mfa/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...hdr }, body: JSON.stringify({ mfa_token: 'x.y.z', mfa_code: '000000' }) });
check('mfa/login junk mfa_token -> 401', junk.status === 401, `status=${junk.status} body=${JSON.stringify(await j(junk)).slice(0, 100)}`);

// 1) login as roleadmin (MFA off) to enable MFA via real APIs
const pre = await login(config.users.admin);
const PRE = pre.cookies['access_token']?.value || '';
check('roleadmin pre-MFA login 200, mfa_required=false', pre.status === 200 && pre.body.mfa_required === false, `status=${pre.status} mfa=${pre.body.mfa_required}`);
const pb = { Authorization: `Bearer ${PRE}` };

// 2) mfaSetup -> secret
const h2 = await csrfPair();
const setup = await fetch(`${BASE}/auth/mfa/setup`, { method: 'POST', headers: { ...pb, 'Content-Type': 'application/json', ...h2 }, body: '{}' });
const setupB = await j(setup);
check('mfa/setup returns secret', setup.status === 200 && (setupB.secret || '').length >= 16, `status=${setup.status} secretLen=${(setupB.secret || '').length}`);
const SECRET = setupB.secret || '';

// 3) mfaVerify with real TOTP
const code = await totp(SECRET, Date.now());
const h3 = await csrfPair();
const ver = await fetch(`${BASE}/auth/mfa/verify`, { method: 'POST', headers: { ...pb, 'Content-Type': 'application/json', ...h3 }, body: JSON.stringify({ code }) });
const verB = await j(ver);
check('mfa/verify enables MFA, backup codes', ver.status === 200 && Array.isArray(verB.backup_codes) && verB.backup_codes.length === 10, `status=${ver.status} n=${(verB.backup_codes || []).length}`);

// 4) re-login -> mfa_required=true + mfa_token (what MFAScreen receives)
await sleep(1000);
const mfa = await login(config.users.admin);
check('re-login mfa_required=true, access_token null', mfa.status === 200 && mfa.body.mfa_required === true && mfa.body.access_token === null, `status=${mfa.status} mfa=${mfa.body.mfa_required}`);
const MFA_TOKEN = mfa.body.mfa_token || '';
check('mfa_token present (5-min step-up JWT)', MFA_TOKEN.length > 40, `len=${MFA_TOKEN.length}`);

// negative: wrong TOTP code -> 401
const h4 = await csrfPair();
const wrong = await fetch(`${BASE}/auth/mfa/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h4 }, body: JSON.stringify({ mfa_token: MFA_TOKEN, mfa_code: '000000' }) });
check('mfa/login wrong code -> 401 Invalid MFA code', wrong.status === 401, `status=${wrong.status} ${JSON.stringify(await j(wrong)).slice(0, 80)}`);

// positive: correct TOTP -> session cookies (current window + fallback to previous window on 401)
let mfaOK = false;
for (const at of [Date.now(), Date.now() - 30000]) {
  const c = await totp(SECRET, at);
  const hx = await csrfPair();
  const ml = await fetch(`${BASE}/auth/mfa/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...hx }, body: JSON.stringify({ mfa_token: MFA_TOKEN, mfa_code: c }) });
  if (ml.status === 200) {
    const mc = parseCookies(ml);
    const mb = await j(ml);
    const NICE = mc['access_token']?.value || '';
    check('mfa/login 200 -> session cookies set', NICE.length > 40, `len=${NICE.length}`);
    check('mfa/login body access_token still null (cookies only)', mb.access_token === null);
    const me2 = await fetch(`${BASE}/auth/me`, { headers: { Authorization: `Bearer ${NICE}` } });
    const me2B = await j(me2);
    check('/auth/me after MFA login', me2.status === 200 && String(me2B.role_name || '').toUpperCase() === 'ADMIN', `status=${me2.status} role=${me2B.role_name}`);
    mfaOK = true;
    break;
  } else {
    console.log(`  window ${at === Date.now() ? 'current' : 'previous'} -> ${ml.status}, trying fallback`);
  }
}
check('mfa/login succeeded within TOTP windows', mfaOK);

// 5) cleanup: disable MFA with password (as SecurityScreen does)
const h5 = await csrfPair();
const dis = await fetch(`${BASE}/auth/mfa/disable`, { method: 'POST', headers: { ...pb, 'Content-Type': 'application/json', ...h5 }, body: JSON.stringify({ password: config.password }) });
check('mfa/disable cleanup -> MFA off', dis.status === 200, `status=${dis.status}`);

// 6) confirm login returns to normal (no mfa_required)
await sleep(500);
const post = await login(config.users.admin);
check('login after cleanup: mfa_required back to false', post.status === 200 && post.body.mfa_required === false, `status=${post.status} mfa=${post.body.mfa_required}`);

await finish('mfa');
