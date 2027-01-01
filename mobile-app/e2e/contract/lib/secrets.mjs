// Secrets loader for the ZENOVA mobile-app contract suite.
//
// Resolution order (first wins):
//   1. --secrets <path> CLI flag
//   2. ZENOVA_APP_E2E_SECRETS env var (path or inline JSON)
//   3. %TEMP%\opencode\oca_app_test_secret.json (default)
//
// The file holds session cookies, fixture ids and CC admin credentials.
// It is mode 0600, never committed, and never printed to stdout.
//
// Exports: loadSecrets() -> { stackUrl, ccUrl, schoolCode, licenseKey,
//   customerId, licenseId, admin, users, sessions, isolation, mfa, seed, ca }
import process from 'node:process';
import fs from 'node:fs';

const DEFAULT_PATH = process.env.TEMP
  ? `${process.env.TEMP}\\opencode\\oca_app_test_secret.json`
  : '/tmp/opencode/oca_app_test_secret.json';

function resolvePath() {
  const flag = process.argv.find((a) => a.startsWith('--secrets='));
  if (flag) return flag.slice('--secrets='.length);
  const env = process.env.ZENOVA_APP_E2E_SECRETS;
  if (env) {
    try {
      JSON.parse(env); // inline JSON?
      return null; // signal: env is inline JSON
    } catch {
      return env; // treat as path
    }
  }
  return DEFAULT_PATH;
}

function readJson(path) {
  const text = fs.readFileSync(path, 'utf8');
  return JSON.parse(text);
}

function uniq(arr) {
  return Array.from(new Set(arr));
}

export function loadSecrets() {
  const path = resolvePath();
  let raw;
  if (path === null) {
    raw = JSON.parse(process.env.ZENOVA_APP_E2E_SECRETS);
  } else {
    if (!fs.existsSync(path)) {
      throw new Error(`Secrets file not found: ${path}`);
    }
    raw = readJson(path);
  }

  // cc may survive as a string URL or an object {url, staff, ...}
  const ccRaw = raw.cc;
  let ccUrl = '';
  if (typeof ccRaw === 'string') ccUrl = ccRaw;
  else if (Array.isArray(ccRaw)) ccUrl = ccRaw.join('');
  else if (ccRaw && typeof ccRaw === 'object') ccUrl = String(ccRaw.url ?? ccRaw.base ?? '');
  ccUrl = ccUrl.replace(/\/+$/, '');

  return {
    stackUrl: raw.stack_url || 'http://localhost:19480',
    stackLan: raw.stack_lan || '',
    ccUrl,
    cc: typeof ccRaw === 'object' && ccRaw !== null && !Array.isArray(ccRaw) ? ccRaw : {},
    schoolCode: raw.school_code || '',
    licenseKey: raw.license_key || '',
    customerId: raw.customer_id || '',
    licenseId: raw.license_id || '',
    ca: raw.ca || '',
    masterSetupKey: raw.master_setup_key || '',
    admin: raw.admin || {},
    users: raw.users || {},
    sessions: raw.sessions || {},
    isolation: raw.isolation || {},
    mfa: raw.mfa || {},
    seed: raw.seed || {},
    studentUuid: raw.student_uuid || '',
    // Redacted copy for safe logging: keys only, values replaced with <set>.
    redacted: () => {
      const copy = { ...raw };
      for (const k of ['cookie', 'csrf', 'password', 'license_key', 'master_setup_key', 'totp_secret', 'access_token', 'refresh_token']) {
        if (copy[k] !== undefined) copy[k] = '<set>';
      }
      if (copy.admin) {
        copy.admin = { ...copy.admin, cookie: copy.admin.cookie ? '<set>' : undefined, csrf: copy.admin.csrf ? '<set>' : undefined };
      }
      if (copy.users) {
        for (const u of Object.keys(copy.users)) {
          if (copy.users[u]) copy.users[u] = { ...copy.users[u], password: '<set>' };
        }
      }
      if (copy.sessions) {
        for (const s2 of Object.keys(copy.sessions)) {
          if (copy.sessions[s2]) copy.sessions[s2] = { ...copy.sessions[s2], cookie: '<set>', csrf: '<set>' };
        }
      }
      if (copy.cc && typeof copy.cc === 'object' && copy.cc.staff) {
        copy.cc = { ...copy.cc, staff: { ...copy.cc.staff, password: '<set>', totp_secret: '<set>' } };
      }
      return copy;
    },
    // List of secret keys present (for audit, no values).
    presentKeys: uniq(Object.keys(raw))
      .concat(uniq(Object.keys(raw.users || {})))
      .concat(uniq(Object.keys(raw.sessions || {}))),
  };
}
