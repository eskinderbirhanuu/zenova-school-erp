#!/usr/bin/env node
// ZENOVA mobile app — contract test runner.
//
// One-command re-run:
//   cd mobile-app
//   npm run test:contract
//   # or: node e2e/contract/run.mjs [--secrets PATH] [--log FILE] [--suite NAME]...
//
// Talks to the LIVE school stack (default http://localhost:19480, overridable
// via secrets `stack_url`) and the LIVE Control Center (secrets `cc`,
// https://192.168.1.240 — run with NODE_EXTRA_CA_CERTS pointing at the local
// root CA; TLS verification is never disabled).
//
// Suites run in a fixed order; `ratelimit-last` must stay last (it trips a
// rate-limit bucket that self-expires after 60s).
//
// Exit code: 0 = all checks pass, 1 = any failure, 2 = setup error.
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
import { loadSecrets } from './lib/secrets.mjs';
import * as http from './lib/http.mjs';
import * as shapes from './lib/shapes.mjs';
import * as shapes2 from './lib/shapes2.mjs';
import * as chk from './lib/check.mjs';

const ALL_SHAPES = { ...shapes, ...shapes2 };

// CLI flags
const argv = process.argv.slice(2);
const suiteFilter = [];
let logFile = null;
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--secrets') process.argv.push(`--secrets=${argv[++i]}`); // secrets.mjs reads process.argv
  else if (argv[i].startsWith('--secrets=')) { /* handled by secrets.mjs via process.argv */ }
  else if (argv[i] === '--log') logFile = argv[++i];
  else if (argv[i].startsWith('--log=')) logFile = argv[i].slice(6);
  else if (argv[i] === '--suite') suiteFilter.push(argv[++i]);
  else if (argv[i].startsWith('--suite=')) suiteFilter.push(argv[i].slice(8));
}

// suites: order matters; ratelimit-last must be last.
const SUITES = ['auth', 'parent', 'student', 'teacher', 'notifications', 'mfa', 'cc', 'isolation-errors', 'ratelimit-last'];

async function loadSuite(name) {
  const mod = await import(`./suites/${name}.mjs`);
  return mod;
}

async function main() {
  let secrets;
  try {
    secrets = loadSecrets();
  } catch (e) {
    console.error(`SETUP ERROR: ${e.message}`);
    process.exit(2);
  }

  const base = secrets.stackUrl.replace(/\/+$/, '');
  const ccBase = secrets.ccUrl.replace(/\/+$/, '');
  const ccLabel = ccBase ? ccBase.replace(/^https?:\/\/[^@]*@/, 'https://***@') : '<none>';
  console.log(`# contract run: school=${base} cc=${ccLabel} suites=${(suiteFilter.length ? suiteFilter : SUITES).join(',')}`);
  console.log(`# secrets: loaded (values never printed); school=${secrets.schoolCode ? '<set>' : '<missing>'}`);

  const ctx = {
    base,
    ccBase,
    secrets,
    ...http, // req, apiGet, apiPost, apiPatch, apiSend, login, seedCsrf, jarFromCookieString, totp, totpWindow, sleep
    shapes: ALL_SHAPES,
    check: chk.check,
    checkStatus: (name, res, expected) => chk.checkStatus(name, res, expected, chk.check),
    checkShape: (name, body, validator) => chk.checkShape(name, body, validator, chk.check),
    sessionCache: new Map(), // userType -> CookieJar (fresh sessions, not stale captured cookies)
  };

  // Pre-fetch fresh sessions for student + teacher (parent is handled by the auth suite,
  // which logs in as parent and caches the jar for reuse by parent/notifications/isolation-errors).
  // Captured cookies in secrets.sessions.* are stale (expired since seed time) — do not use them.
  const { login } = http;
  console.log('# pre-fetching fresh sessions…');
  for (const ut of ['student', 'teacher']) {
    const u = secrets.users?.[ut];
    if (u) {
      try {
        const r = await login(base, u.email, u.password);
        ctx.sessionCache.set(ut, r.jar);
        console.log(`#   session ready: ${ut}`);
      } catch (e) {
        console.error(`# WARNING: could not pre-fetch session for ${ut}: ${e.message}`);
      }
    }
  }

  const runNames = suiteFilter.length ? SUITES.filter((s) => suiteFilter.includes(s)) : SUITES;
  if (suiteFilter.length && suiteFilter.some((s) => !SUITES.includes(s))) {
    console.error(`SETUP ERROR: unknown suite. Valid: ${SUITES.join(', ')}`);
    process.exit(2);
  }
  if (runNames.includes('ratelimit-last') && runNames[runNames.length - 1] !== 'ratelimit-last') {
    console.error('SETUP ERROR: ratelimit-last must be the final suite (it trips a 60s rate-limit bucket).');
    process.exit(2);
  }

  const all = [];
  const suiteResults = [];
  for (const name of runNames) {
    console.log(`\n=== suite: ${name} ===`);
    const mod = await loadSuite(name);
    try {
      await mod.run(ctx);
    } catch (e) {
      chk.check(`${name}: suite crashed`, false, `${e.message}`);
    }
    const res = chk.snapshot();
    all.push(...res);
    suiteResults.push({ name, pass: res.filter((r) => r.pass).length, fail: res.filter((r) => !r.pass).length });
  }

  const pass = all.filter((r) => r.pass).length;
  const fail = all.length - pass;
  console.log('\n=== SUMMARY ===');
  for (const s of suiteResults) console.log(`${s.name.padEnd(18)} ${s.fail === 0 ? 'PASS' : 'FAIL'}  (${s.pass}/${s.pass + s.fail})`);
  console.log(`TOTAL: ${pass}/${all.length} checks passed${fail ? `, ${fail} FAILED` : ''}`);

  if (logFile) {
    const lines = all.map((r) => `${r.pass ? 'PASS' : 'FAIL'} - ${r.name}${r.detail ? ` :: ${r.detail}` : ''}`);
    fs.writeFileSync(logFile, lines.join('\n') + '\n');
    console.log(`# log written: ${logFile}`);
  }

  process.exit(fail === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(`RUNNER ERROR: ${e.stack || e.message}`);
  process.exit(2);
});
