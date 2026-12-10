// Teacher E2E: /teachers/me/subjects, /teachers/me/students (+ section/subject
// filters, 403 unassigned), /timetable/by-teacher, /exam-results/marksheet.
// Requires seeded data: run `npm run test:e2e` (seeds first) or set
// E2E_SEED_IDS to the JSON file printed by scripts/seed-teacher-e2e.py.
import process from 'node:process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config, check, finish, login } from './helpers.mjs';

const BASE = config.baseUrl;
const seedPath = process.env.E2E_SEED_IDS ?? fileURLToPath(new URL('./.seed-ids.json', import.meta.url));
let seed;
try {
  seed = JSON.parse(readFileSync(seedPath, 'utf8'));
} catch {
  console.error(`Seed ids not found at ${seedPath}. Run \`npm run test:e2e\` (seeds first) or set E2E_SEED_IDS.`);
  process.exit(1);
}
const SUBJECT = seed.subject;
const SEC_OK = seed.section_assigned;
const SEC_NO = seed.section_unassigned;

// login (HttpOnly cookies via Set-Cookie, as the web flow does)
const res = await login(config.users.teacher);
check('login 200', res.status === 200, `status=${res.status}`);
const H = { Cookie: Object.entries(res.cookies).map(([k, v]) => `${k}=${v.value}`).join('; ') };
if (!Object.keys(res.cookies).length && res.body?.access_token) {
  H.Authorization = `Bearer ${res.body.access_token}`;
}

// /auth/me
const me = await (await fetch(`${BASE}/auth/me`, { headers: H })).json();
check('/auth/me role_name TEACHER', me?.role_name === 'TEACHER', JSON.stringify(me).slice(0, 160));

// subjects
const subs = await (await fetch(`${BASE}/teachers/me/subjects`, { headers: H })).json();
check('subjects 200 non-empty', Array.isArray(subs) && subs.length > 0, JSON.stringify(subs));
check('subjects has MATH-E2E', subs.some((s) => s.code === 'MATH-E2E' && s.name === 'Mathematics'));

// students (all)
const studs = await (await fetch(`${BASE}/teachers/me/students`, { headers: H })).json();
check('students 200 non-empty', Array.isArray(studs) && studs.length >= 2, JSON.stringify(studs).slice(0, 300));
check('students include STU-E2E-01 + STU-E2E-02',
  studs.some((s) => s.student_id === 'STU-E2E-01') && studs.some((s) => s.student_id === 'STU-E2E-02'));

// students filtered by assigned section
const studsSec = await (await fetch(`${BASE}/teachers/me/students?section_id=${SEC_OK}`, { headers: H })).json();
check('students section filter 200', Array.isArray(studsSec) && studsSec.length >= 2);

// students in UNASSIGNED section -> 403
const r403 = await fetch(`${BASE}/teachers/me/students?section_id=${SEC_NO}`, { headers: H });
check('students unassigned section 403', r403.status === 403, `got ${r403.status}`);

// students filtered by subject
const studsSub = await (await fetch(`${BASE}/teachers/me/students?subject_id=${SUBJECT}`, { headers: H })).json();
check('students subject filter 200', Array.isArray(studsSub) && studsSub.length >= 2);

// timetable by-teacher
const tt = await (await fetch(`${BASE}/timetable/by-teacher`, { headers: H })).json();
check('timetable 200 with 2 entries', Array.isArray(tt) && tt.length === 2, JSON.stringify(tt).slice(0, 300));
check('timetable enriched with subject name', tt.every((e) => e.subject_name === 'Mathematics'));
check('timetable ordered by day/time', tt.length === 2 && tt[0].day_of_week <= tt[1].day_of_week);

// marksheet (missing params -> 422)
const r422 = await fetch(`${BASE}/exam-results/marksheet`, { headers: H });
check('marksheet missing params 422', r422.status === 422, `got ${r422.status}`);

// marksheet happy path
const ms = await (await fetch(`${BASE}/exam-results/marksheet?subject_id=${SUBJECT}&section_id=${SEC_OK}`, { headers: H })).json();
check('marksheet 200 shape', ms?.subject_id === SUBJECT && ms?.section_id === SEC_OK && Array.isArray(ms.exams) && Array.isArray(ms.students), JSON.stringify(ms).slice(0, 200));
const abebe = ms.students?.find((s) => s.student_id === 'STU-E2E-01');
const sara = ms.students?.find((s) => s.student_id === 'STU-E2E-02');
check('marksheet Abebe avg 90', abebe?.average === 90, JSON.stringify(abebe));
check('marksheet Sara avg 70', sara?.average === 70, JSON.stringify(sara));
check('marksheet has exam with max_score 100', ms.exams?.[0]?.max_score === 100);

await finish('teacher');
