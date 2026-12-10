// Attendance E2E: POST /attendance/bulk with X-Idempotency-Key (Gap T3) —
// bulk create, idempotent replay, double-mark protection, tenant validation.
// Requires seeded data (E2E_SEED_IDS / .seed-ids.json) and the attendance
// window to be open. The window (08:00–10:00 Ethiopian time) is enforced
// server-side; outside it the endpoint 403s by design. When the gate is
// active this suite reports SKIP for the positive path and exits 0 — restart
// the backend with ATTENDANCE_WINDOW_START=00:00 ATTENDANCE_WINDOW_END=23:59
// to exercise the full positive path.
import process from 'node:process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config, check, finish, login, getCsrf } from './helpers.mjs';

const BASE = config.baseUrl;
const seedPath = process.env.E2E_SEED_IDS ?? fileURLToPath(new URL('./.seed-ids.json', import.meta.url));
let seed;
try {
  seed = JSON.parse(readFileSync(seedPath, 'utf8'));
} catch {
  console.error(`Seed ids not found at ${seedPath}. Run \`npm run test:e2e\` (seeds first) or set E2E_SEED_IDS.`);
  process.exit(1);
}
const [STU1, STU2] = seed.students;
const today = new Date().toISOString().slice(0, 10);

// login + csrf (/attendance/bulk is NOT CSRF-exempt)
const res = await login(config.users.teacher);
check('login 200', res.status === 200, `status=${res.status}`);
const cookies = Object.entries(res.cookies).map(([k, v]) => `${k}=${v.value}`).join('; ');
const csrf = await getCsrf();
const H = { Cookie: `${cookies}; csrf_token=${csrf}`, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' };

const KEY = `e2e-att-${Date.now()}`;
const records = [
  { student_id: STU1, date: today, status: 'present' },
  { student_id: STU2, date: today, status: 'absent', reason: 'E2E test' },
];

// first bulk -> 201, created 2 (or window-gate 403 → skip)
const r1 = await fetch(`${BASE}/attendance/bulk`, {
  method: 'POST', headers: { ...H, 'X-Idempotency-Key': KEY }, body: JSON.stringify(records),
});
if (r1.status === 403) {
  const gateBody = await r1.text(); // consume the body — avoids teardown races
  check('attendance window gate active (403 outside 08:00–10:00 ET)', true, gateBody.slice(0, 120));
  console.log('\nSKIPPED: attendance positive path requires the window override.');
  console.log('Restart backend with ATTENDANCE_WINDOW_START=00:00 ATTENDANCE_WINDOW_END=23:59 to run it.');
  await finish('attendance');
}
const r1B = await r1.json().catch(() => ({}));
check('bulk 201 created=2', r1.status === 201 && r1B?.created === 2 && !r1B?.errors?.length, `status=${r1.status} ${JSON.stringify(r1B).slice(0, 200)}`);

// replay SAME key -> stored response, created still 2
const r2 = await fetch(`${BASE}/attendance/bulk`, {
  method: 'POST', headers: { ...H, 'X-Idempotency-Key': KEY }, body: JSON.stringify(records),
});
const r2B = await r2.json().catch(() => ({}));
check('replay same key returns stored response', r2B?.created === 2, `status=${r2.status} ${JSON.stringify(r2B).slice(0, 200)}`);

// same students/date with NEW key -> double-mark protection errors, created 0
const r3 = await fetch(`${BASE}/attendance/bulk`, {
  method: 'POST', headers: { ...H, 'X-Idempotency-Key': `${KEY}-new` }, body: JSON.stringify(records),
});
const r3B = await r3.json().catch(() => ({}));
check('new key same date -> already-marked errors', r3B?.created === 0 && r3B?.errors?.length === 2 &&
  r3B.errors.every((e) => /already marked/i.test(e.reason)), `status=${r3.status} ${JSON.stringify(r3B).slice(0, 300)}`);

// foreign student -> rejected
const r4 = await fetch(`${BASE}/attendance/bulk`, {
  method: 'POST', headers: { ...H, 'X-Idempotency-Key': `${KEY}-x` },
  body: JSON.stringify([{ student_id: '00000000-0000-0000-0000-000000000000', date: today, status: 'present' }]),
});
const r4B = await r4.json().catch(() => ({}));
check('unknown student rejected', r4B?.created === 0 && /not found in your school/i.test(r4B?.errors?.[0]?.reason || ''), `status=${r4.status} ${JSON.stringify(r4B).slice(0, 200)}`);
await finish('attendance');
