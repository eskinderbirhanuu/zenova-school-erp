// Control Center contract suite — the endpoints the app's CC-facing services call:
//   public:  POST /public/schools/resolve, GET /public/config, GET /public/schools,
//            GET /partners, GET /health/live            (services/resolve,config,schools,partners)
//   staff:   POST /auth/login, POST /auth/verify, GET /monitoring/dashboard,
//            GET /monitoring/schools                    (services/staff)
// CC is HTTPS with a local CA: run with NODE_EXTRA_CA_CERTS (never disable TLS).
export const name = 'cc';

export async function run(ctx) {
  const { ccBase, secrets, req, check, checkStatus, checkShape } = ctx;
  const S = ctx.shapes;

  // ── Public endpoints (no auth) ────────────────────────────────────────────
  const live = await req(`${ccBase}/api/v1/health/live`);
  checkStatus('CC health/live 200', live, 200, check);

  const cfg = await req(`${ccBase}/api/v1/public/config`);
  const okCfg = checkStatus('CC public/config 200', cfg, 200, check);
  if (okCfg) checkShape('CC public/config shape', cfg.json, S.shapeCcConfig, check);

  const partners = await req(`${ccBase}/api/v1/public/partners`);
  const okP = checkStatus('CC partners 200', partners, 200, check);
  if (okP) checkShape('CC partners shape', partners.json, S.shapeCcPartners, check);

  // Resolve with the correct school code → found:true + full school object.
  const resolve = await req(`${ccBase}/api/v1/public/schools/resolve`, {
    method: 'POST', body: JSON.stringify({ code: secrets.schoolCode }),
  });
  const okR = checkStatus('CC resolve (valid code) 200', resolve, 200, check);
  if (okR) {
    checkShape('CC resolve shape', resolve.json, S.shapeCcResolve, check);
    check('resolve found:true + license_status active',
      resolve.json?.found === true && resolve.json?.school?.license_status === 'active',
      `status=${resolve.json?.school?.license_status}`);
  }

  // Resolve with a WRONG code → found:false (app shows "school not found", not crash).
  const badResolve = await req(`${ccBase}/api/v1/public/schools/resolve`, {
    method: 'POST', body: JSON.stringify({ code: 'NO-SUCH-SCHOOL-XYZ' }),
  });
  const okBR = checkStatus('CC resolve (wrong code) 200', badResolve, [200, 404], check);
  if (badResolve.status === 200) {
    check('wrong code found:false', badResolve.json?.found === false, `found=${badResolve.json?.found}`);
  }

  // ── Staff endpoints (throwaway StaffUser, bearer token) ──────────────────
  const staff = secrets.cc?.staff;
  if (!staff?.email || !staff.password || !staff.totp_secret) {
    check('CC staff flow — SKIP (no staff fixture in secrets)', true, 'cc.staff missing');
    return;
  }

  // POST /auth/login {email,password,totp_code} → access_token (bearer session).
  const login = await req(`${ccBase}/api/v1/auth/login`, {
    method: 'POST', body: JSON.stringify({ email: staff.email, password: staff.password, totp_code: ctx.totp(staff.totp_secret) }),
  });
  const okL = checkStatus('CC staff login 200', login, 200, check);
  if (!okL) return;
  checkShape('CC login shape (access_token)', login.json, S.shapeCcLogin, check);
  check('CC login next_step done', login.json?.next_step === 'done', `next_step=${login.json?.next_step}`);
  const token = login.json.access_token;
  const auth = { Authorization: `Bearer ${token}` };

  // POST /auth/verify → {valid:true} (app's verifyStaffToken).
  const verify = await req(`${ccBase}/api/v1/auth/verify`, { method: 'POST', headers: auth, body: '{}' });
  const okV = checkStatus('CC auth/verify 200', verify, 200, check);
  if (okV) {
    checkShape('CC verify shape', verify.json, S.shapeCcVerify, check);
    check('CC verify valid:true', verify.json?.valid === true, '');
  }

  // GET /monitoring/dashboard → fleet overview (parseFleetDashboard).
  const dash = await req(`${ccBase}/api/v1/monitoring/dashboard`, { headers: auth });
  const okD = checkStatus('CC monitoring/dashboard 200', dash, 200, check);
  if (okD) checkShape('CC dashboard shape', dash.json, S.shapeCcDashboard, check);

  // GET /monitoring/schools → fleet list (parseFleetSchools).
  const fleet = await req(`${ccBase}/api/v1/monitoring/schools`, { headers: auth });
  const okF = checkStatus('CC monitoring/schools 200', fleet, 200, check);
  if (okF) {
    checkShape('CC fleet schools shape', fleet.json, S.shapeCcFleetSchools, check);
    const mine = (fleet.json?.schools || []).find((s2) => s2.school_code === secrets.schoolCode || s2.name === 'APP-TEST-2026-12-26');
    check('own test school present in fleet', !!mine, `count=${fleet.json?.schools?.length}`);
  }

  // Bearer token required: no-auth monitoring → 401/403 (staff app treats as invalid).
  const noAuth = await req(`${ccBase}/api/v1/monitoring/dashboard`);
  checkStatus('CC monitoring without token 401/403', noAuth, [401, 403], check);

  // Invalid token → 401.
  const badTok = await req(`${ccBase}/api/v1/monitoring/dashboard`, { headers: { Authorization: 'Bearer not-a-token' } });
  checkStatus('CC monitoring with bad token 401', badTok, 401, check);
}
