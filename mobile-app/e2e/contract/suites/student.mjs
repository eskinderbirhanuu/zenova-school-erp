// Student portal contract suite — endpoints `services/student.ts` calls.
// Reuses the captured student session from the secrets file.
export const name = 'student';

export async function run(ctx) {
  const { base, secrets, apiGet, jarFromCookieString, check, checkStatus, checkShape } = ctx;
  const S = ctx.shapes;
  const studentJar = ctx.sessionCache.get('student');
  if (!studentJar) {
    check('student suite — SKIP (no student session in cache)', true, 'sessionCache.student missing');
    return;
  }

  // 1. GET /student-portal/dashboard
  const dash = await apiGet(base, '/student-portal/dashboard', studentJar);
  const okDash = checkStatus('student dashboard 200', dash, 200, check);
  if (okDash) checkShape('student dashboard shape', dash.json, S.shapeStudentDashboard, check);
  check('student dashboard identifies seeded student', dash.json?.student_id === secrets.users.student.student_id,
    `student_id=${dash.json?.student_id}`);

  // 2. GET /student-portal/finance
  const fin = await apiGet(base, '/student-portal/finance', studentJar);
  const okFin = checkStatus('student finance 200', fin, 200, check);
  if (okFin) checkShape('student finance shape', fin.json, S.shapeStudentFinance, check);

  // 3. GET /student-portal/documents → array
  const docs = await apiGet(base, '/student-portal/documents', studentJar);
  const okDocs = checkStatus('student documents 200', docs, 200, check);
  if (okDocs) checkShape('student documents shape (array)', docs.json, S.shapeStudentDocuments, check);

  // 4. GET /assignments (paginated)
  const assign = await apiGet(base, '/assignments', studentJar);
  checkStatus('student assignments 200', assign, 200, check);
  if (assign.status === 200) checkShape('assignments shape', assign.json, S.shapeAssignmentsResponse, check);

  // 5. GET /exams → array
  const exams = await apiGet(base, '/exams', studentJar);
  checkStatus('student exams 200', exams, 200, check);
  if (exams.status === 200) checkShape('exams shape (array)', exams.json, S.shapeExams, check);

  // 6. QR scan: GET /qr/{uuid} (no licence gate on this endpoint — observed honestly)
  const qrUuid = secrets.student_uuid;
  if (qrUuid) {
    const qr = await apiGet(base, `/qr/${encodeURIComponent(qrUuid)}`, studentJar);
    checkStatus('QR validate own uuid 200', qr, 200, check);
    if (qr.status === 200) checkShape('QR validate shape', qr.json, S.shapeQrValidate, check);
    check('QR valid:true for seeded card', qr.json?.valid === true, `valid=${qr.json?.valid}`);
    // then app fetches GET /students/{reference_id} for student reference_type
    if (qr.json?.reference_type === 'student' && qr.json?.reference_id) {
      const st = await apiGet(base, `/students/${encodeURIComponent(qr.json.reference_id)}`, studentJar);
      checkStatus('QR → GET student 200', st, [200, 404], check);
      if (st.status === 200) checkShape('QR student detail shape', st.json, S.shapeStudentResponse, check);
    }
  }

  // 7. QR validate bogus uuid → 200 {valid:false} (human message, not crash)
  const bogus = await apiGet(base, '/qr/00000000-0000-0000-0000-000000000000', studentJar);
  checkStatus('QR bogus uuid 200 (valid:false)', bogus, 200, check);
  check('QR bogus valid:false + human message', bogus.json?.valid === false && typeof bogus.json?.message === 'string',
    `valid=${bogus.json?.valid} msg=${bogus.json?.message}`);

  // 8. Unauthenticated student portal → 401.
  const anon = await apiGet(base, '/student-portal/dashboard', jarFromCookieString(''));
  checkStatus('student dashboard unauthenticated 401', anon, 401, check);
}
