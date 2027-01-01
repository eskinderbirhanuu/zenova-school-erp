// Teacher portal contract suite — endpoints `services/teacher.ts` calls.
// Attendance bulk/patch are window-gated (08:00–10:00 EAT default): outside the
// window the backend answers 403 with a human message. Both are valid contracts;
// the suite records which one the live server honours.
export const name = 'teacher';

export async function run(ctx) {
  const { base, secrets, apiGet, apiPost, apiPatch, seedCsrf, jarFromCookieString, check, checkStatus, checkShape } = ctx;
  const S = ctx.shapes;
  const teacherJar = ctx.sessionCache.get('teacher');
  if (!teacherJar) {
    check('teacher suite — SKIP (no teacher session in cache)', true, 'sessionCache.teacher missing');
    return;
  }
  const seed = secrets.seed || {};

  // 1. GET /teachers/me/subjects
  const subjects = await apiGet(base, '/teachers/me/subjects', teacherJar);
  const okSub = checkStatus('teacher subjects 200', subjects, 200, check);
  if (okSub) checkShape('teacher subjects shape (array)', subjects.json, S.shapeTeacherSubjects, check);
  const math = Array.isArray(subjects.json) ? subjects.json[0] : null;
  check('teacher has seeded subject', !!math, `subjects=${subjects.json?.length}`);

  // 2. GET /teachers/me/students (roster)
  const roster = await apiGet(base, '/teachers/me/students', teacherJar);
  const okRos = checkStatus('teacher roster 200', roster, 200, check);
  if (okRos) checkShape('teacher roster shape (array)', roster.json, S.shapeRosterStudents, check);
  const firstStudent = Array.isArray(roster.json) ? roster.json[0] : null;
  check('roster has seeded student', !!firstStudent, `roster=${roster.json?.length}`);

  // 3. GET /timetable/by-teacher
  const tt = await apiGet(base, '/timetable/by-teacher', teacherJar);
  const okTt = checkStatus('teacher timetable 200', tt, 200, check);
  if (okTt) checkShape('timetable shape (array)', tt.json, S.shapeTimetable, check);

  // 4. GET /attendance?section_id=...&date=YYYY-MM-DD (paginated)
  const attList = await apiGet(base, `/attendance?section_id=${encodeURIComponent(seed.section_id || '')}&date=2026-12-26`, teacherJar);
  const okAtt = checkStatus('attendance list 200', attList, [200, 422], check);
  if (attList.status === 200) checkShape('attendance list paginated shape', attList.json, S.shapeAttendancePaginated, check);

  // 5. GET /exam-results/marksheet?subject_id&section_id&semester_id
  if (seed.subject_ids?.[0] && seed.section_id && seed.semester_id) {
    const ms = await apiGet(base, `/exam-results/marksheet?subject_id=${seed.subject_ids[0]}&section_id=${seed.section_id}&semester_id=${seed.semester_id}`, teacherJar);
    const okMs = checkStatus('marksheet 200', ms, 200, check);
    if (okMs) checkShape('marksheet shape', ms.json, S.shapeMarksheet, check);
  } else {
    check('marksheet — SKIP (missing seed ids)', true, JSON.stringify(Object.keys(seed)));
  }

  // 6. POST /attendance/bulk — window-gated; either {created:..} or 403 human message.
  if (firstStudent) {
    await seedCsrf(base, teacherJar);
    const bulk = await apiPost(base, '/attendance/bulk', [{
      student_id: firstStudent.id,
      date: new Date().toISOString().slice(0, 10),
      status: 'present',
    }], teacherJar, { 'X-Idempotency-Key': `oca-contract-${Date.now()}` });
    if (bulk.status === 200 || bulk.status === 201) {
      checkShape('attendance bulk result shape', bulk.json, S.shapeAttendanceBulkResult, check);
      check('attendance bulk accepted (in window)', true, `created=${bulk.json?.created}`);
    } else if (bulk.status === 403) {
      check('attendance bulk 403 outside window with human message',
        typeof bulk.json?.detail === 'string' && bulk.json.detail.includes('Attendance can only'), `detail=${bulk.json?.detail}`);
    } else {
      check('attendance bulk unexpected status', false, `status=${bulk.status} body=${JSON.stringify(bulk.json).slice(0, 160)}`);
    }
  } else {
    check('attendance bulk — SKIP (no roster student)', true, '');
  }

  // 7. PATCH /attendance/{id} — window-gated too; pick today's record if any.
  //    (No record id is guaranteed; a bogus id is also a valid 404 contract check.)
  const patchRes = await apiPatch(base, `/attendance/00000000-0000-0000-0000-000000000000`, { status: 'late' }, teacherJar);
  checkStatus('attendance PATCH bogus id 404 (or 403 outside window)', patchRes, [404, 403], check);
  check('attendance PATCH error has human detail', typeof patchRes.json?.detail === 'string', `detail=${patchRes.json?.detail}`);

  // 8. Cross-tenant: teacher cannot read a foreign student.
  const foreignId = secrets.isolation?.foreign_student_id;
  if (foreignId) {
    const res = await apiGet(base, `/students/${encodeURIComponent(foreignId)}`, teacherJar);
    checkStatus('teacher GET foreign student 404', res, 404, check);
  }

  // 9. Unauthenticated teacher portal → 401.
  const anon = await apiGet(base, '/teachers/me/subjects', jarFromCookieString(''));
  checkStatus('teacher subjects unauthenticated 401', anon, 401, check);
}
