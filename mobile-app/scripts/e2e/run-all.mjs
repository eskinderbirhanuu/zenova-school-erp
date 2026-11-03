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
// Usage:  npm run test:e2e               (from mobile-app/)
//         npm run test:e2e -- --in-container   (all seeding + suites inside
//         the deployment containers; see below)
// Env:    E2E_BASE_URL, E2E_PASSWORD, E2E_{PARENT,STUDENT,ADMIN,TEACHER}_EMAIL,
//         E2E_PYTHON (python interpreter for seeding, default: repo venv)
//
// --in-container mode (avoids host port ambiguity: a host localhost:8000 may
// hit a DIFFERENT running backend and localhost:5432 the wrong postgres):
//   - seeds run in the BACKEND container via `docker compose exec` (the
//     container has DATABASE_URL in its env — no host venv needed)
//   - the node suites run in the FRONTEND container (Next standalone ships
//     node with global fetch) talking to http://backend:8000/api/v1 over the
//     compose network — the service name is unambiguous
//   - behavior mirrors deploy/e2e-verify.sh; exit 2 = precondition failure
//   - compose file default deploy/docker-compose.vps.yml (the only stack with
//     a frontend container), override with --compose F / --env-file F
//
// Git Bash note: container paths are only ever passed mid-string via
// `sh -c "cd /dir && ..."` or after a `cid:` prefix in docker cp — leading-
// slash arguments would be mangled by MSYS path conversion.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const argv = process.argv.slice(2);
const IN_CONTAINER = argv.includes('--in-container') || argv.includes('--docker');
const argValue = (flag) => {
  const i = argv.indexOf(flag);
  return i >= 0 && i + 1 < argv.length ? argv[i + 1] : undefined;
};

const here = path.dirname(fileURLToPath(import.meta.url));
const mobileApp = path.resolve(here, '..');
const repoRoot = path.resolve(here, '..', '..', '..');

function composeArgs() {
  const composeFile = argValue('--compose') ?? path.join(repoRoot, 'deploy', 'docker-compose.vps.yml');
  const envFile = argValue('--env-file') ?? path.join(repoRoot, 'deploy', '.env.vps');
  return ['-f', composeFile, '--env-file', envFile];
}

// docker cp the given host file into `cid:<dir>/<name>` (cid: prefix keeps the
// leading-slash path away from MSYS path conversion in Git Bash)
function dockerCpTmp(hostPath, cid, name, dir = '/tmp') {
  const r = spawnSync('docker', ['cp', hostPath, `${cid}:${dir}/${name}`], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`docker cp ${name} failed: ${(r.stderr || '').trim()}`);
}

// docker cp needs the destination directory to already exist
function ensureDir(cid, dir) {
  const r = spawnSync('docker', ['exec', cid, 'mkdir', '-p', dir], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`mkdir ${dir} failed: ${(r.stderr || '').trim()}`);
}

function composeExec(container, args, { env = {} } = {}) {
  return spawnSync('docker', ['compose', ...composeArgs(), 'exec', '-T', ...envEntries(env), container, ...args], {
    encoding: 'utf8',
  });
}

const envEntries = (env) =>
  Object.entries(env).flatMap(([k, v]) => ['-e', `${k}=${v}`]);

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

if (IN_CONTAINER) {
  await runInContainer();
  process.exit(0);
}

// ── in-container mode (mirrors deploy/e2e-verify.sh) ────────────────────────
async function runInContainer() {
  const composeFile = argValue('--compose') ?? path.join(repoRoot, 'deploy', 'docker-compose.vps.yml');
  console.log('== in-container E2E: all seeding + suites inside the deployment containers ==');
  console.log(`   compose: ${composeFile}`);

  // 0) precondition: backend + frontend containers running
  const cid = (svc) => {
    const r = spawnSync('docker', ['compose', ...composeArgs(), 'ps', '-q', svc], { encoding: 'utf8' });
    const id = (r.stdout || '').trim();
    if (!id) throw new Error(`${svc} container not running — is the stack up? (docker compose -f ${composeFile} ps)`);
    const st = spawnSync('docker', ['inspect', id, '--format', '{{.State.Running}}'], { encoding: 'utf8' });
    if ((st.stdout || '').trim() !== 'true') throw new Error(`${svc} container is not running`);
    return id;
  };
  let be, fe;
  try {
    be = cid('backend');
    fe = cid('frontend');
  } catch (e) {
    console.error(e.message);
    process.exit(2);
  }

  // node with global fetch inside the frontend container
  if (composeExec('frontend', ['node', '-e', "process.exit(typeof fetch === 'function' ? 0 : 1)"]).status !== 0) {
    console.error('frontend container node lacks global fetch (needs node >= 18) — cannot run suites');
    process.exit(2);
  }

  // 1) seed inside the backend container (DATABASE_URL already in its env);
  //    the seed scripts must be docker cp'd in first (host /tmp ≠ container /tmp)
  console.log('== seeding E2E role users (backend container) ==');
  try {
    dockerCpTmp(path.join(repoRoot, 'scripts', 'seed-e2e-users.py'), be, 'seed-e2e-users.py');
    dockerCpTmp(path.join(repoRoot, 'scripts', 'seed-teacher-e2e.py'), be, 'seed-teacher-e2e.py');
    dockerCpTmp(path.join(here, 'cleanup-attendance.py'), be, 'cleanup-attendance.py');
  } catch (e) {
    console.error(e.message);
    process.exit(2);
  }
  const seedUsersOut = composeExec('backend', ['sh', '-c', 'cd /tmp && python seed-e2e-users.py']);
  if (seedUsersOut.status !== 0) {
    console.error(seedUsersOut.stdout || '');
    console.error(seedUsersOut.stderr || '');
    console.error('seed-e2e-users failed in backend container');
    process.exit(1);
  }
  console.log('role users ready (school + 4 users + parent/student profiles)');

  console.log('== seeding teacher E2E data (backend container) ==');
  const seedOut = composeExec('backend', ['sh', '-c', 'cd /tmp && python seed-teacher-e2e.py']);
  if (seedOut.status !== 0) {
    console.error(seedOut.stdout || '');
    console.error(seedOut.stderr || '');
    console.error('seed-teacher-e2e failed in backend container');
    process.exit(1);
  }
  const lines = (seedOut.stdout || '').trim().split('\n');
  const last = lines[lines.length - 1];
  let ids;
  try {
    ids = JSON.parse(last);
  } catch {
    console.error(`could not parse seed output last line: ${last}`);
    process.exit(1);
  }
  console.log(`seed ids: subject=${ids.subject} section=${ids.section_assigned}`);

  // capture the ids fresh (the host .seed-ids.json may be stale from a
  // previous run) and hand them to the frontend container via a temp file
  const seedIdsTmp = path.join(os.tmpdir(), `e2e-seed-ids-${process.pid}.json`);
  fs.writeFileSync(seedIdsTmp, JSON.stringify(ids, null, 2));

  // cleanup attendance residue (best-effort)
  const cleanup = composeExec('backend', ['sh', '-c', 'cd /tmp && python cleanup-attendance.py']);
  if (cleanup.stdout) console.log(cleanup.stdout.trim());
  if (cleanup.status !== 0) console.error('attendance cleanup failed (continuing):', (cleanup.stderr || '').trim());

  // 2) copy suites + seed ids into the frontend container
  //    (/tmp/e2e — the dir the suites run from; they resolve .seed-ids.json
  //     relative to their own location)
  const suiteFiles = ['config.mjs', 'helpers.mjs', 'portals.mjs', 'mfa.mjs', 'teacher.mjs', 'attendance.mjs'];
  try {
    ensureDir(fe, '/tmp/e2e');
    for (const f of suiteFiles) dockerCpTmp(path.join(here, f), fe, f, '/tmp/e2e');
    dockerCpTmp(seedIdsTmp, fe, '.seed-ids.json', '/tmp/e2e');
  } catch (e) {
    console.error(e.message);
    process.exit(2);
  }

  // 3) run suites in the frontend container against http://backend:8000/api/v1
  //    (login rate limit is per source IP and shared across suites — clear the
  //    bucket in redis between suites)
  const envFile = argValue('--env-file') ?? path.join(repoRoot, 'deploy', '.env.vps');
  const redisPassword = (() => {
    try {
      const m = fs.readFileSync(envFile, 'utf8').match(/^REDIS_PASSWORD=(.*)$/m);
      return m ? m[1].replace(/["']/g, '') : '';
    } catch { return ''; }
  })();
  const clearRateLimit = () => {
    if (!redisPassword) return;
    composeExec('redis', ['sh', '-c',
      `redis-cli -a '${redisPassword}' --scan --pattern 'ratelimit:*' 2>/dev/null | xargs -r redis-cli -a '${redisPassword}' DEL >/dev/null 2>&1`,
    ]);
  };

  const only = argValue('--suite');
  const suites = only ? [only] : ['portals', 'mfa', 'teacher', 'attendance'];
  for (const s of suites) {
    console.log(`\n━━━ ${s} ━━━`);
    const r = composeExec('frontend', ['sh', '-c', `cd /tmp/e2e && node ${s}.mjs`], {
      env: { E2E_BASE_URL: 'http://backend:8000/api/v1' },
    });
    if (r.stdout) process.stdout.write(r.stdout);
    if (r.stderr) process.stderr.write(r.stderr);
    if (r.status !== 0) failures.push(s);
    clearRateLimit();
  }

  // 4) summary
  console.log('\n=============================');
  if (failures.length) {
    console.error(`E2E FAILURES: ${failures.join(', ')}`);
    process.exit(1);
  }
  console.log('All E2E suites passed (in-container).');
  process.exit(0);
}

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
