// Runner for the ZENOVA mobile API E2E suites.
// 1. Seeds the E2E identity graph (school, roles, 4 role users, parent +
//    student profiles + links) via scripts/seed-e2e-users.py — idempotent,
//    so the suite works even after a DB reset.
// 2. Seeds teacher E2E data via scripts/seed-teacher-e2e.py (idempotent,
//    additive) and writes the printed ids to .seed-ids.json for the
//    teacher/attendance suites.
// 3. Cleans attendance E2E residue so the attendance suite is re-runnable.
// 4. Runs each suite (portals, mfa, teacher, attendance) as a child process
//    and exits with the union of failures.
// Usage:  npm run test:e2e   (from mobile-app/)
// Env:    E2E_BASE_URL, E2E_PASSWORD, E2E_{PARENT,STUDENT,ADMIN,TEACHER}_EMAIL,
//         E2E_PYTHON (python interpreter for seeding, default: repo venv)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const mobileApp = path.resolve(here, '..');
const repoRoot = path.resolve(here, '..', '..', '..');

function findPython() {
  if (process.env.E2E_PYTHON) return process.env.E2E_PYTHON;
  const candidates = [
    '.venv312/Scripts/python.exe', '.venv312/bin/python',
    'backend/.venv/Scripts/python.exe', 'backend/.venv/bin/python',
  ];
  for (const c of candidates) {
    const p = path.join(repoRoot, c);
    if (fs.existsSync(p)) return p;
  }
  return 'python';
}

const failures = [];
const SEED_IDS = path.join(here, '.seed-ids.json');

// ── 0) seed role users (idempotent; makes the suite work after a DB reset) ──
const py = findPython();
console.log('== seeding E2E role users ==');
const seedUsers = spawnSync(py, [path.join('scripts', 'seed-e2e-users.py')], {
  cwd: repoRoot, encoding: 'utf8',
});
if (seedUsers.status !== 0) {
  console.error(seedUsers.stdout || '');
  console.error(seedUsers.stderr || '');
  failures.push('seed-users');
} else {
  console.log('role users ready (school + 4 users + parent/student profiles)');
}

// ── 1) seed teacher E2E data (teacher + attendance suites depend on it) ─────
console.log('== seeding teacher E2E data ==');
const seed = spawnSync(py, [path.join('scripts', 'seed-teacher-e2e.py')], {
  cwd: repoRoot, encoding: 'utf8',
});
if (seed.status !== 0) {
  console.error(seed.stdout || '');
  console.error(seed.stderr || '');
  failures.push('seed');
} else {
  const lines = (seed.stdout || '').trim().split('\n');
  const last = lines[lines.length - 1];
  try {
    const ids = JSON.parse(last);
    fs.writeFileSync(SEED_IDS, JSON.stringify(ids, null, 2));
    console.log(`seed ids written: subject=${ids.subject} section=${ids.section_assigned}`);
  } catch {
    console.error(`could not parse seed output last line: ${last}`);
    failures.push('seed-parse');
  }
}

// ── 2) clean attendance residue (best-effort) ───────────────────────────────
const cleanup = spawnSync(py, [path.join(here, 'cleanup-attendance.py')], {
  cwd: repoRoot, encoding: 'utf8',
});
if (cleanup.stdout) console.log(cleanup.stdout.trim());
if (cleanup.status !== 0) {
  console.error('attendance cleanup failed (continuing):', (cleanup.stderr || '').trim());
}

// ── 3) run suites ───────────────────────────────────────────────────────────
const suites = ['portals', 'mfa', 'teacher', 'attendance'];
for (const s of suites) {
  console.log(`\n━━━ ${s} ━━━`);
  const r = spawnSync(process.execPath, [path.join(here, `${s}.mjs`)], {
    cwd: mobileApp,
    encoding: 'utf8',
    env: { ...process.env, E2E_SEED_IDS: SEED_IDS },
  });
  if (r.stdout) process.stdout.write(r.stdout);
  if (r.stderr) process.stderr.write(r.stderr);
  if (r.status !== 0) failures.push(s);
}

// ── 4) summary ──────────────────────────────────────────────────────────────
console.log('\n=============================');
if (failures.length) {
  console.error(`E2E FAILURES: ${failures.join(', ')}`);
  process.exit(1);
}
console.log('All E2E suites passed.');
process.exit(0);
