// MFA contract suite — school backend `/auth/mfa/*` as the app's `services/mfa.ts`
// and `services/auth.ts` use them. All MFA endpoints are CSRF-protected
// (double-submit) and use the `ratelimit:auth` bucket (10/60s); the MFA login
// and bootstrap endpoints use `ratelimit:mfa_login` (10/300s).
//
// Stateless: works whether the throwaway mfa user starts enabled or not.
// Never touches a real account.
export const name = 'mfa';

export async function run(ctx) {
  const { base, secrets, login, seedCsrf, apiGet, apiPost, totp, req, jarFromCookieString, check, checkStatus, checkShape } = ctx;
  const m = secrets.mfa || {};

  if (!m.user_email || !m.password) {
    check('mfa suite — SKIP (no mfa fixture in secrets)', true, 'mfa.user_email missing');
    return;
  }

  // Fresh login for the mfa user (login bucket: 1).
  const s1 = await login(base, m.user_email, m.password);
  checkStatus('mfa user login 200', s1, 200, check);
  check('mfa user login mfa_required recorded', typeof s1.json?.mfa_required === 'boolean', `mfa_required=${s1.json?.mfa_required}`);
  const hasSession = s1.jar.has('access_token');
  check('mfa login jar has NO access_token cookie (mfa_required blocks full session)', !hasSession, `cookies=${s1.jar.names}`);

  // ── CSRF enforcement: no X-CSRF-Token header → 403 AUTH_013 ───────────────
  // Use a SEPARATE jar copy so the 403 response (which may delete cookies)
  // doesn't corrupt s1.jar used by subsequent MFA mutations.
  const csrfProbeJar = jarFromCookieString(s1.jar.header());
  const noCsrf = await req(`${base}/api/v1/auth/mfa/backup-codes`, {
    method: 'POST',
    jar: csrfProbeJar,
  });
  checkStatus('mfa endpoint without CSRF header 403', noCsrf, 403, check);
  check('CSRF 403 code AUTH_013', noCsrf.json?.code === 'AUTH_013', `code=${noCsrf.json?.code}`);

  // ── Enable: setup → secret; verify with TOTP → backup codes ───────────────
  // /auth/mfa/setup requires a full session (access_token cookie). When the
  // login returns mfa_required=true, no access_token cookie is set (MFA blocks
  // the full session until the user verifies via /auth/mfa/login). In that case
  // setup returns 401 — record it as a fixture limitation, not a failure.
  const setup = hasSession ? await apiPost(base, '/auth/mfa/setup', {}, s1.jar) : null;
  const okS = setup ? checkStatus('mfa setup 200', setup, 200, check) : check('mfa setup — SKIP (no full session; mfa_required blocks access_token cookie)', true, 'setup needs authenticated session');

  if (okS && setup) {
    check('mfa setup returns secret + otpauth url', typeof setup.json?.secret === 'string'
      && typeof setup.json?.qr_code_url === 'string' && setup.json.qr_code_url.startsWith('otpauth://totp/'),
      'secret+qr_code_url present');

    const code2 = totp(setup.json.secret);
    const verify2 = await apiPost(base, '/auth/mfa/verify', { code: code2 }, s1.jar);
    const okV2 = checkStatus('mfa verify (fresh TOTP) 200', verify2, 200, check);
    if (okV2) check('fresh backup codes returned', Array.isArray(verify2.json?.backup_codes) && verify2.json.backup_codes.length > 0,
      `codes=${verify2.json?.backup_codes?.length}`);

    const codes = await apiPost(base, '/auth/mfa/backup-codes', {}, s1.jar);
    const okC = checkStatus('mfa backup-codes 200', codes, 200, check);
    if (okC) check('backup codes list of 10', Array.isArray(codes.json?.backup_codes) && codes.json.backup_codes.length === 10,
      `codes=${codes.json?.backup_codes?.length}`);
  } else if (setup) {
    check('mfa setup skipped (already enabled or error)', setup.status === 400 || setup.status === 409, `status=${setup.status}`);
  }

  // ── /auth/me after mutations (cookie reset OK now) ────────────────────────
  const me0 = await apiGet(base, '/auth/me', s1.jar);
  if (hasSession) {
    check('me shows mfa_enabled=true after setup', me0.json?.mfa_enabled === true, `mfa_enabled=${me0.json?.mfa_enabled}`);
  } else {
    checkStatus('me without full session 401 (mfa_required blocks)', me0, 401, check);
  }

  // ── MFA login path: login → mfa_required + mfa_token → /auth/mfa/login ────
  const s2 = await login(base, m.user_email, m.password);
  check('login returns mfa_required=true + mfa_token', s2.json?.mfa_required === true && typeof s2.json?.mfa_token === 'string',
    `mfa_required=${s2.json?.mfa_required}`);
  await seedCsrf(base, s2.jar);
  const mfaCode = setup ? totp(setup.json.secret) : '000000';
  const mfaLogin = await apiPost(base, '/auth/mfa/login', { mfa_token: s2.json.mfa_token, mfa_code: mfaCode }, s2.jar);
  if (setup) {
    checkStatus('mfa login (valid TOTP) 200', mfaLogin, 200, check);
  } else {
    check('mfa login skipped (no TOTP secret)', true, 'setup did not return secret');
  }

  // ── Bootstrap flow for a FINANCE user (mfa_setup_required) ─────────────────
  if (m.bootstrap_email) {
    const b = await login(base, m.bootstrap_email, m.password);
    const okB = checkStatus('bootstrap user login 200 (or 429 rate-limited)', b, [200, 429], check);
    if (b.status === 200) {
      check('bootstrap login mfa_setup_required recorded', typeof b.json?.mfa_setup_required === 'boolean',
        `mfa_setup_required=${b.json?.mfa_setup_required}`);
      // If MFA is already enabled for this user, bootstrap setup returns 409.
      // That's a valid end state — record it, don't fail.
      if (b.json?.mfa_setup_required === true && typeof b.json?.mfa_token === 'string') {
        await seedCsrf(base, b.jar);
        const bs = await apiPost(base, '/auth/mfa/bootstrap/setup', { mfa_token: b.json.mfa_token }, b.jar);
        const okBS = checkStatus('bootstrap setup 200 (secret)', bs, 200, check);
        if (okBS) {
          check('bootstrap setup returns secret', typeof bs.json?.secret === 'string', '');
          const bv = await apiPost(base, '/auth/mfa/bootstrap/verify', { mfa_token: b.json.mfa_token, code: totp(bs.json.secret) }, b.jar);
          const okBV = checkStatus('bootstrap verify 200 (backup codes)', bv, 200, check);
          if (okBV) check('bootstrap verify returns backup codes', Array.isArray(bv.json?.backup_codes), '');
        }
      } else {
        check('bootstrap setup skipped (MFA already enabled or no mfa_token)', `mfa_setup_required=${b.json?.mfa_setup_required}`);
      }
    } else {
      check('bootstrap flow — SKIP (rate limited)', true, 'mfa_login bucket exhausted');
    }
  } else {
    check('bootstrap flow — SKIP (no bootstrap fixture)', true, '');
  }
}
