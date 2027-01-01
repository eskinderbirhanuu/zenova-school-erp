#!/usr/bin/env node
// Refresh the saved role sessions (parent/student/teacher/admin) in the
// secrets file using POST /auth/refresh (CSRF-exempt; uses the light
// `ratelimit:auth` bucket, never the 5/300s login bucket). Keeps the suite
// re-runnable without fresh logins. Cookie values are never printed.
//
//   node e2e/contract/refresh-sessions.mjs
import fs from 'node:fs';
import { loadSecrets } from './lib/secrets.mjs';
import { CookieJar, req } from './lib/http.mjs';

const secrets = loadSecrets();
const base = secrets.stackUrl.replace(/\/+$/, '');
const file = process.argv.includes('--secrets')
  ? process.argv[process.argv.indexOf('--secrets') + 1]
  : (process.env.ZENOVA_APP_E2E_SECRETS || null);

const target = file && fs.existsSync(file) ? file
  : `${process.env.TEMP}\\opencode\\oca_app_test_secret.json`;

const raw = JSON.parse(fs.readFileSync(target, 'utf8'));

for (const role of ['parent', 'student', 'teacher', 'admin']) {
  const sess = raw.sessions?.[role];
  if (!sess?.cookie) { console.log(`${role}: no saved session, skipped`); continue; }
  const jar = new CookieJar(sess.cookie);
  const res = await req(`${base}/api/v1/auth/refresh`, { method: 'POST', jar, body: '{}' });
  if (res.status !== 200 || !jar.has('access_token')) {
    console.log(`${role}: refresh FAILED (status=${res.status}) — re-login needed`);
    continue;
  }
  raw.sessions[role] = { cookie: jar.header(), csrf: jar.get('csrf_token') || sess.csrf };
  console.log(`${role}: refreshed ok`);
}

fs.writeFileSync(target, JSON.stringify(raw, null, 2));
console.log('secrets file updated (values not shown)');
