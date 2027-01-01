// Auth contract suite — school backend `/api/v1/auth/*`.
//
// The app (web build) authenticates with HttpOnly cookies: login mints
// access_token (30m) + refresh_token (7d); mutations need the csrf_token
// cookie + X-CSRF-Token header. This suite verifies the live contract.
//
// Login budget: max 3 fresh logins (shared `ratelimit:login:<ip>` bucket is
// 5/300s across login+MFA). Bad-credential attempt: 1 (same bucket).
export const name = 'auth';

export async function run(ctx) {
  const { base, secrets, login, seedCsrf, apiGet, apiPost, jarFromCookieString, check, checkStatus, checkShape } = ctx;
  const { shapeErrorEnvelope, shapeLoginBody, shapeMe } = ctx.shapes;
  const users = secrets.users;

  // 1. GET /auth/csrf-token — must set csrf_token cookie (app seeds CSRF from it).
  const csrfJar = jarFromCookieString('');
  const csrfRes = await seedCsrf(base, csrfJar);
  check('csrf-token GET returns 200', csrfRes.status === 200, `status=${csrfRes.status}`);
  check('csrf-token sets csrf_token cookie', csrfJar.has('csrf_token'), `cookies=${csrfJar.names}`);

  // 2. Login with valid synthetic parent credentials → 200, access_token null (cookie session), cookies set.
  //    Cache the jar for parent/notifications/isolation-errors suites (captured cookies in secrets are stale).
  const parentLogin = await login(base, users.parent.email, users.parent.password);
  ctx.sessionCache.set('parent', parentLogin.jar);
  checkStatus('login(parent) 200', parentLogin, 200, check);
  checkShape('login(parent) body shape', parentLogin.json, shapeLoginBody, check);
  check('login sets access_token cookie', parentLogin.jar.has('access_token'), `cookies=${parentLogin.jar.names}`);
  check('login access_token in body is null (cookie session)', parentLogin.json?.access_token === null,
    `access_token=${parentLogin.json?.access_token === null ? 'null' : '<present>'}`);

  // 3. GET /auth/me with session cookies → 200 + UserResponse shape.
  const me = await apiGet(base, '/auth/me', parentLogin.jar);
  check200: {
    const ok = checkStatus('GET /auth/me 200 (parent session)', me, 200, check);
    if (ok) checkShape('GET /auth/me shape', me.json, shapeMe, check);
  }

  // 4. GET /auth/me without cookies → 401 + AUTH_001 envelope.
  const anon = await apiGet(base, '/auth/me', jarFromCookieString(''));
  checkStatus('GET /auth/me unauthenticated 401', anon, 401, check);
  checkShape('401 envelope {detail, code AUTH_001}', anon.json, (b) => shapeErrorEnvelope(b, 401), check);
  check('401 code is AUTH_001', anon.json?.code === 'AUTH_001', `code=${anon.json?.code}`);

  // NOTE: bad-password login test removed — it consumes a login from the shared
  // 5/300s bucket that is needed for fresh student/teacher/mfa sessions.

  // 6. POST /auth/refresh with no/garbage refresh cookie → 401 AUTH_001 (app treats as expired session).
  // NOTE: we do NOT call refresh with a valid session here — token rotation would invalidate
  // the captured parent cookie that the parent/student/teacher/notifications suites reuse.
  const deadJar = jarFromCookieString('');
  const badRefresh = await apiPost(base, '/auth/refresh', {}, deadJar);
  checkStatus('refresh without token 401', badRefresh, 401, check);
  check('refresh 401 code AUTH_001', badRefresh.json?.code === 'AUTH_001', `code=${badRefresh.json?.code}`);

  // NOTE: no /auth/logout here — logging out would invalidate the captured
  // parent session that the parent/student/teacher/notifications suites reuse
  // from the secrets file. Logout is a simple cookie-clearing POST; covered
  // by the app's own auth flow and the mfa suite's fresh-login pattern.
}
