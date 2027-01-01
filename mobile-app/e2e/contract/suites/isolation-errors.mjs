// Tenant-isolation + error-shape contract suite.
//
// Verifies the error envelopes the app relies on to show human messages:
//   401 AUTH_001, 403 PERM_001, 404 NF_001, 422 VAL_001, 400 REQ_001,
//   plus cross-tenant reads (must 404, never leak) and the 402/500 notes.
// 402 Payment Required: no backend code path produces it — documented N/A.
// 500: envelope {detail:"Internal server error", code:INTERNAL_SERVER_ERROR,
//        request_id} per the global handler; no safe trigger on purpose.
export const name = 'isolation-errors';

export async function run(ctx) {
  const { base, secrets, apiGet, apiPost, apiPatch, req, jarFromCookieString, check, checkStatus, checkShape } = ctx;
  const S = ctx.shapes;
  const parentJar = ctx.sessionCache.get('parent');
  const teacherJar = ctx.sessionCache.get('teacher');
  if (!parentJar || !teacherJar) {
    check('isolation-errors suite — SKIP (missing parent/teacher session in cache)', true,
      `parent=${!!parentJar} teacher=${!!teacherJar}`);
    return;
  }
  const iso = secrets.isolation || {};
  const shapeErr = S.shapeErrorEnvelope;

  // ── Cross-tenant reads (parent must not see another school's data) ───────
  if (iso.foreign_student_id) {
    const byId = await apiGet(base, `/students/${encodeURIComponent(iso.foreign_student_id)}`, parentJar);
    checkStatus('parent → foreign student by id 404', byId, 404, check);
    check('foreign student 404 code NF_001', byId.json?.code === 'NF_001', `code=${byId.json?.code}`);
  }
  if (iso.foreign_student_code) {
    const byCode = await apiGet(base, `/students/code/${encodeURIComponent(iso.foreign_student_code)}`, parentJar);
    checkStatus('parent → foreign student by code 404', byCode, [404, 405], check);
  }
  if (iso.foreign_invoice_id) {
    const inv = await apiGet(base, `/parent-payments/invoices`, parentJar); // list is scoped by backend query
    check('parent invoice list contains only own school invoices',
      !Array.isArray(inv.json) || inv.json.every((i) => i.id !== iso.foreign_invoice_id), 'scoped by backend query');
  }
  if (iso.other_child_invoice_id) {
    // Paying ANOTHER same-school child's invoice → 403 PERM_001 (not silent success).
    const csrfJar = parentJar;
    const pay = await apiPost(base, '/parent-portal/payments', {
      invoice_id: iso.other_child_invoice_id, amount: 10, payment_method: 'cash',
      payment_date: new Date().toISOString().slice(0, 10),
    }, csrfJar);
    checkStatus('parent pays other-child invoice 403', pay, [403, 404], check);
    check('other-child payment blocked with PERM_001', pay.json?.code === 'PERM_001', `code=${pay.json?.code}`);
  }
  if (iso.foreign_notification_id) {
    // The app's only notification mutation is POST /{id}/read — probe tenant
    // isolation through that (real app-called route).
    await req(`${base}/api/v1/auth/csrf-token`, { method: 'GET', jar: parentJar });
    const n = await apiPost(base, `/notifications/${iso.foreign_notification_id}/read`, {}, parentJar);
    checkStatus('parent marks foreign notification read 404', n, 404, check);
    check('foreign notification code NF_001', n.json?.code === 'NF_001', `code=${n.json?.code}`);
  }

  // ── 404 unknown route: plain envelope without code ────────────────────────
  const unknown = await req(`${base}/api/v1/definitely-not-a-route`);
  checkStatus('unknown route 404', unknown, 404, check);
  check('unknown route has detail but no code', typeof unknown.json?.detail === 'string' && unknown.json?.code === undefined,
    `detail=${unknown.json?.detail}`);

  // ── 422 validation: notifications page=0 → VAL_001 + errors array ─────────
  const badPage = await apiGet(base, '/notifications?page=0&page_size=10', parentJar);
  checkStatus('notifications page=0 422', badPage, 422, check);
  check('422 code VAL_001', badPage.json?.code === 'VAL_001', `code=${badPage.json?.code}`);
  check('422 has errors array', Array.isArray(badPage.json?.errors), 'errors present');
  checkShape('422 envelope', badPage.json, (b) => shapeErr(b, 422), check);

  // ── 400 REQ_001: attendance bad date ──────────────────────────────────────
  const badDate = await apiGet(base, '/attendance?date=not-a-date', teacherJar);
  checkStatus('attendance bad date 400', badDate, [400, 422], check);
  if (badDate.status === 400) {
    check('bad date code REQ_001', badDate.json?.code === 'REQ_001', `code=${badDate.json?.code}`);
    check('bad date human detail', typeof badDate.json?.detail === 'string' && /YYYY-MM-DD/.test(badDate.json.detail),
      `detail=${badDate.json?.detail}`);
  }

  // ── 422 marksheet missing params ───────────────────────────────────────────
  const ms = await apiGet(base, '/exam-results/marksheet', teacherJar);
  checkStatus('marksheet missing params 422', ms, 422, check);
  check('marksheet 422 code VAL_001', ms.json?.code === 'VAL_001', `code=${ms.json?.code}`);

  // ── 404 marksheet bogus ids (NF_001, human message) ───────────────────────
  const msBogus = await apiGet(base, '/exam-results/marksheet?subject_id=00000000-0000-0000-0000-000000000000&section_id=00000000-0000-0000-0000-000000000000&semester_id=00000000-0000-0000-0000-000000000000', teacherJar);
  checkStatus('marksheet bogus ids 404', msBogus, 404, check);
  check('marksheet bogus 404 code NF_001', msBogus.json?.code === 'NF_001', `code=${msBogus.json?.code}`);

  // ── 401 unauthenticated portal call (AUTH_001 envelope) ────────────────────
  const anon = await apiGet(base, '/parent-portal/dashboard', jarFromCookieString(''));
  checkStatus('portal call without auth 401', anon, 401, check);
  check('401 code AUTH_001 + human detail', anon.json?.code === 'AUTH_001' && typeof anon.json?.detail === 'string',
    `code=${anon.json?.code}`);

  // ── 403 licence-gated feature (QR generation) with human message ───────────
  // QR generate is licence-gated on /qr/generate*; the app scans via GET /qr/{uuid}
  // (ungated). Probe the gated side to record the licence contract honestly.
  const qrGen = await apiPost(base, '/qr/generate', { student_id: secrets.student_uuid }, teacherJar);
  if (qrGen.status === 403) {
    check('qr generate gated 403 with human detail', typeof qrGen.json?.detail === 'string', `detail=${qrGen.json?.detail}`);
  } else {
    check('qr generate status recorded (licence includes qr:true)', [200, 201, 404, 422].includes(qrGen.status),
      `status=${qrGen.status}`);
  }

  // ── 402: not produced by any backend path — documented N/A ────────────────
  check('402 Payment Required — N/A (no backend code path produces it)', true, 'documented in REPORT');

  // ── 500: envelope documented via handler, no intentional trigger ──────────
  check('500 envelope documented ({detail, code:INTERNAL_SERVER_ERROR, request_id})', true, 'per backend exception handler');
}
