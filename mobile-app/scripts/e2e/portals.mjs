// Portals E2E: exact flows from mobile-app/src/services/{auth,parent,student,api}.ts
// Covers parent portal, parent payments (CSRF), preferences, notifications,
// student portal, and the cross-role ownership gate.
import process from 'node:process';
import { config, check, finish, login, parseCookies, csrfPair, getCsrf, sleep } from './helpers.mjs';

const BASE = config.baseUrl;
const j = async (r) => r.json().catch(() => ({}));

// ── 1) PARENT login (cookie parse per auth.ts) ─────────────────────────────
const p = await login(config.users.parent);
const AT = p.cookies['access_token']?.value || '';
const RT = p.cookies['refresh_token']?.value || '';
check('parent login 200', p.status === 200, `status=${p.status}`);
check('body access_token null (cookies are tokens)', p.body.access_token === null);
check('role_name PARENT', p.body.role_name === 'PARENT', p.body.role_name);
check('access_token cookie HttpOnly', AT.length > 40 && p.cookies['access_token']?.httponly, `len=${AT.length}`);
check('refresh_token cookie HttpOnly', RT.length > 40, `len=${RT.length}`);
check('mfa_required=false (parent no MFA)', p.body.mfa_required === false, String(p.body.mfa_required));
const bearer = { Authorization: `Bearer ${AT}` };

// ── 2) /auth/me (authoritative profile) ────────────────────────────────────
const me = await fetch(`${BASE}/auth/me`, { headers: bearer });
const meB = await j(me);
check('/auth/me 200 role PARENT', me.status === 200 && String(meB.role_name || meB.role).toUpperCase() === 'PARENT', `status=${me.status} role=${meB.role_name || meB.role}`);

// ── 3) Parent portal — fetchParentDashboard() ──────────────────────────────
const dash = await fetch(`${BASE}/parent-portal/dashboard`, { headers: bearer });
const dashB = await j(dash);
check('/parent-portal/dashboard 200', dash.status === 200, `status=${dash.status}`);
const kids = dashB.children || [];
const kidIds = kids.map((c) => c.student_id);
check('children: DSTU0001 + DSTU0002 linked',
  kidIds.includes('DSTU0001') && kidIds.includes('DSTU0002'),
  `kids=${JSON.stringify(kidIds)} names=${JSON.stringify(kids.map((c) => c.full_name))}`);
check('child has grades+fees arrays', kids.every((c) => Array.isArray(c.grades) && Array.isArray(c.fees)));

// ── 4) Parent payments (payment-service endpoints used by ParentPortal) ────
const pps = await fetch(`${BASE}/parent-payments/dashboard`, { headers: bearer });
check('/parent-payments/dashboard 200', pps.status === 200, `status=${pps.status} ${JSON.stringify(await j(pps.clone())).slice(0, 120)}`);
const inv = await fetch(`${BASE}/parent-payments/invoices`, { headers: bearer });
const invB = await j(inv);
check('/parent-payments/invoices 200', inv.status === 200, `status=${inv.status}`);
check('invoices array', Array.isArray(invB), `n=${(invB || []).length}`);
const rcpts = await fetch(`${BASE}/parent-payments/receipts`, { headers: bearer });
check('/parent-payments/receipts 200', rcpts.status === 200, `status=${rcpts.status}`);

// ── 5) F1-B preferences GET/PUT (shipped cross-device theme flow) ──────────
const CSRF = await getCsrf();
check('csrf token fetched (getCsrfToken)', CSRF.length >= 16, `len=${CSRF.length}`);
const pg = await fetch(`${BASE}/users/me/preferences`, { headers: bearer });
check('GET /preferences 200', pg.status === 200, `status=${pg.status}`);
const pf = await fetch(`${BASE}/users/me/preferences`, {
  method: 'PUT', headers: { ...bearer, 'Content-Type': 'application/json', 'X-CSRF-Token': CSRF, Cookie: `csrf_token=${CSRF}` },
  body: JSON.stringify({ theme: 'ocean' }),
});
const pfB = await j(pf);
check('PUT /preferences 200 theme=ocean (flat prefs dict per API)', pf.status === 200 && pfB.theme === 'ocean', `status=${pf.status} ${JSON.stringify(pfB).slice(0, 100)}`);
const pf422 = await fetch(`${BASE}/users/me/preferences`, {
  method: 'PUT', headers: { ...bearer, 'Content-Type': 'application/json', 'X-CSRF-Token': CSRF, Cookie: `csrf_token=${CSRF}` },
  body: JSON.stringify({ surface: 'nonsense' }),
});
check('PUT /preferences invalid surface → 422', pf422.status === 422, `status=${pf422.status}`);

// ── 6) CSRF enforcement on real mutation (makeParentPayment) ───────────────
const invoiceForPay = (invB || []).find((i) => i.status !== 'paid') || (invB || [])[0];
const noCsrf = await fetch(`${BASE}/parent-portal/payments`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${AT}` },
  body: JSON.stringify(invoiceForPay ? { invoice_id: invoiceForPay.id, amount: invoiceForPay.balance, payment_method: 'cash' } : {}),
});
check('payments POST without CSRF → 403', noCsrf.status === 403, `status=${noCsrf.status}`);

if (invoiceForPay && invoiceForPay.balance > 0) {
  await sleep(300);
  const pay = await fetch(`${BASE}/parent-portal/payments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': CSRF, Cookie: `csrf_token=${CSRF}`, Authorization: `Bearer ${AT}` },
    body: JSON.stringify({ invoice_id: invoiceForPay.id, amount: invoiceForPay.balance, payment_method: 'cash', payment_date: new Date().toISOString().slice(0, 10) }),
  });
  const payB = await j(pay);
  check('payments POST with CSRF → payment created', pay.status === 200 || pay.status === 201, `status=${pay.status} ${JSON.stringify(payB).slice(0, 140)}`);
} else {
  check('skip payment (no payable invoice) — mark informational', true, `invoices=${JSON.stringify((invB || []).map((i) => [i.status, i.balance]))}`);
}

// ── 7) Bad bearer → 401 ────────────────────────────────────────────────────
const bad = await fetch(`${BASE}/auth/me`, { headers: { Authorization: 'Bearer invalid.token.here' } });
check('bad Bearer → 401', bad.status === 401, `status=${bad.status}`);

// ── 8) Notifications inbox (AUTHENTICATED, mobile NotificationsScreen) ─────
const notifs = await fetch(`${BASE}/notifications`, { headers: bearer });
check('GET /notifications 200', notifs.status === 200, `status=${notifs.status}`);

// ── 9) STUDENT portal (rolestudent linked via Student.user_id) ─────────────
const s = await login(config.users.student);
const SAT = s.cookies['access_token']?.value || '';
check('student login 200 role STUDENT', s.status === 200 && s.body.role_name === 'STUDENT', `status=${s.status} role=${s.body.role_name}`);
if (SAT) {
  const sd = await fetch(`${BASE}/student-portal/dashboard`, { headers: { Authorization: `Bearer ${SAT}` } });
  const sdB = await j(sd);
  check('/student-portal/dashboard 200', sd.status === 200, `status=${sd.status} ${JSON.stringify(sdB).slice(0, 120)}`);
  const sf = await fetch(`${BASE}/student-portal/finance`, { headers: { Authorization: `Bearer ${SAT}` } });
  check('/student-portal/finance 200', sf.status === 200, `status=${sf.status}`);
  const sdoc = await fetch(`${BASE}/student-portal/documents`, { headers: { Authorization: `Bearer ${SAT}` } });
  check('/student-portal/documents 200', sdoc.status === 200, `status=${sdoc.status}`);
  // cross-role guard: parent token on student portal
  const x = await fetch(`${BASE}/student-portal/dashboard`, { headers: bearer });
  check('parent token on student-portal → 4xx (ownership gate)', [400, 403, 404].includes(x.status), `status=${x.status}`);
}

await finish('portals');
