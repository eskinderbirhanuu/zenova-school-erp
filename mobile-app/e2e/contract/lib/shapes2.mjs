// Shape validators (part 2): student, teacher, notifications, QR, CC.
// See shapes.mjs for the shared helper conventions.
const isStr = (v) => typeof v === 'string';
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isBool = (v) => typeof v === 'boolean';
const isArr = Array.isArray;
const isObj = (v) => typeof v === 'object' && v !== null && !isArr(v);
const isNullOrMissing = (v) => v === undefined || v === null;
const isStrOrNull = (v) => isNullOrMissing(v) || isStr(v);
const isNumOrNull = (v) => isNullOrMissing(v) || isNum(v);

function field(obj, key, pred, problems, required = true) {
  if (obj[key] === undefined) {
    if (required) problems.push(`${key}: missing`);
    return;
  }
  if (obj[key] === null) {
    if (required) problems.push(`${key}: null but not nullable`);
    return;
  }
  if (!pred(obj[key])) problems.push(`${key}: ${typeof obj[key]} !== expected`);
}

// Key is present but its value may be null (the TS type is `T | null`).
function fieldNullable(obj, key, pred, problems) {
  if (obj[key] === undefined) {
    problems.push(`${key}: missing`);
    return;
  }
  if (obj[key] === null) return;
  if (!pred(obj[key])) problems.push(`${key}: ${typeof obj[key]} !== expected`);
}

function validateArray(key, arr, itemValidator, problems) {
  if (!isArr(arr)) { problems.push(`${key}: not an array`); return; }
  arr.forEach((item, i) => {
    const sub = [];
    itemValidator(item, sub);
    for (const q of sub) problems.push(`${key}[${i}].${q}`);
  });
}

function shapePaginatedItem(itemValidator) {
  return (body) => {
    const p = [];
    if (!isObj(body)) return ['body: not an object'];
    field(body, 'total', isNum, p);
    field(body, 'page', isNum, p);
    field(body, 'page_size', isNum, p);
    field(body, 'total_pages', isNum, p);
    validateArray('items', body.items, itemValidator, p);
    return p;
  };
}

// ─── Student portal ────────────────────────────────────────────────────────
export const shapeStudentDashboard = (body) => {
  const p = [];
  if (!isObj(body)) return ['body: not an object'];
  field(body, 'student_name', isStr, p);
  field(body, 'student_id', isStr, p);
  field(body, 'grade_id', isStrOrNull, p, false);
  field(body, 'attendance_pct', isNum, p);
  field(body, 'total_days', isNum, p);
  field(body, 'present_days', isNum, p);
  field(body, 'absent_days', isNum, p);
  field(body, 'late_days', isNum, p);
  validateArray('subject_grades', body.subject_grades, (g, s) => {
    field(g, 'subject', isStr, s);
    field(g, 'score', isNum, s);
    field(g, 'max_score', isNum, s);
    field(g, 'grade', isStrOrNull, s, false);
  }, p);
  validateArray('today_schedule', body.today_schedule, (t, s) => {
    field(t, 'time', isStr, s);
    field(t, 'subject', isStr, s);
    field(t, 'room', isStr, s);
  }, p);
  validateArray('upcoming_assignments', body.upcoming_assignments, (a, s) => {
    field(a, 'title', isStr, s);
    field(a, 'subject', isStr, s);
    field(a, 'due_date', isStr, s);
  }, p);
  fieldNullable(body, 'wallet_balance', isNum, p);
  return p;
};

export const shapeStudentFinance = (body) => {
  const p = [];
  if (!isObj(body)) return ['body: not an object'];
  field(body, 'student_name', isStr, p);
  field(body, 'student_id', isStr, p);
  fieldNullable(body, 'wallet_balance', isNum, p);
  field(body, 'total_billed', isNum, p);
  field(body, 'total_paid', isNum, p);
  field(body, 'outstanding_balance', isNum, p);
  validateArray('invoices', body.invoices, (inv, s) => {
    field(inv, 'id', isStr, s);
    field(inv, 'invoice_number', isStr, s);
    field(inv, 'total_amount', isNum, s);
    field(inv, 'paid_amount', isNum, s);
    field(inv, 'balance', isNum, s);
    field(inv, 'status', isStr, s);
    field(inv, 'issue_date', isStrOrNull, s, false);
    field(inv, 'due_date', isStrOrNull, s, false);
    validateArray('lines', inv.lines, (l, s2) => {
      field(l, 'description', isStr, s2);
      field(l, 'amount', isNum, s2);
    }, s);
  }, p);
  validateArray('payment_history', body.payment_history, (h, s) => {
    field(h, 'id', isStr, s);
    field(h, 'payment_number', isStr, s);
    field(h, 'amount', isNum, s);
    field(h, 'method', isStr, s);
    field(h, 'payment_date', isStrOrNull, s, false);
    field(h, 'reference', isStrOrNull, s, false);
  }, p);
  return p;
};

export const shapeStudentDocuments = (body) => {
  const p = [];
  validateArray('documents', body, (d, s) => {
    field(d, 'id', isStr, s);
    field(d, 'filename', isStr, s);
    field(d, 'file_url', isStr, s);
    field(d, 'file_type', isStrOrNull, s, false);
    field(d, 'created_at', isStrOrNull, s, false);
  }, p);
  return p;
};

export const shapeAssignmentsResponse = (body) => {
  const p = [];
  if (!isObj(body)) return ['body: not an object'];
  field(body, 'total', isNum, p);
  field(body, 'skip', isNum, p);
  field(body, 'limit', isNum, p);
  validateArray('data', body.data, (a, s) => {
    field(a, 'id', isStr, s);
    field(a, 'title', isStr, s);
    field(a, 'subject', isStrOrNull, s, false);
    field(a, 'due_date', isStrOrNull, s, false);
    field(a, 'status', isStrOrNull, s, false);
  }, p);
  return p;
};

export const shapeExams = (body) => {
  const p = [];
  validateArray('exams', body, (e, s) => {
    field(e, 'id', isStr, s);
    field(e, 'name', isStr, s);
    field(e, 'subject_id', isStr, s);
    field(e, 'class_id', isStr, s);
    field(e, 'semester_id', isStrOrNull, s, false);
    field(e, 'exam_date', isStrOrNull, s, false);
    field(e, 'max_score', isNumOrNull, s, false);
    field(e, 'created_at', isStrOrNull, s, false);
  }, p);
  return p;
};

// ─── Teacher ──────────────────────────────────────────────────────────────
export const shapeTeacherSubjects = (body) => {
  const p = [];
  validateArray('subjects', body, (s2, p2) => {
    field(s2, 'id', isStr, p2);
    field(s2, 'name', isStr, p2);
    field(s2, 'code', isStr, p2);
  }, p);
  return p;
};

export const shapeRosterStudents = (body) => {
  const p = [];
  validateArray('roster', body, (r, s) => {
    field(r, 'id', isStr, s);
    field(r, 'student_id', isStr, s);
    field(r, 'first_name', isStr, s);
    field(r, 'last_name', isStr, s);
    field(r, 'grade_name', isStr, s);
    field(r, 'section_id', isStrOrNull, s, false);
    field(r, 'section_name', isStrOrNull, s, false);
    field(r, 'status', isStrOrNull, s, false);
  }, p);
  return p;
};

export const shapeTimetable = (body) => {
  const p = [];
  validateArray('timetable', body, (t, s) => {
    field(t, 'id', isStr, s);
    field(t, 'day_of_week', isNum, s);
    field(t, 'start_time', isStr, s);
    field(t, 'end_time', isStr, s);
    field(t, 'subject_id', isStr, s);
    field(t, 'teacher_id', isStrOrNull, s, false);
    field(t, 'section_id', isStr, s);
    field(t, 'classroom_id', isStrOrNull, s, false);
  }, p);
  return p;
};

export const shapeAttendanceRecord = (a) => {
  const p = [];
  field(a, 'id', isStr, p);
  field(a, 'student_id', isStrOrNull, p, false);
  field(a, 'date', isStr, p);
  field(a, 'status', isStr, p);
  field(a, 'reason', isStrOrNull, p, false);
  field(a, 'student_name', isStrOrNull, p, false);
  return p;
};

export const shapeAttendancePaginated = shapePaginatedItem(shapeAttendanceRecord);

export const shapeAttendanceBulkResult = (body) => {
  const p = [];
  if (!isObj(body)) return ['body: not an object'];
  field(body, 'created', isNum, p);
  validateArray('errors', body.errors, (e, s) => {
    field(e, 'index', isNum, s);
    field(e, 'reason', isStr, s);
  }, p);
  return p;
};

export const shapeMarksheet = (body) => {
  const p = [];
  if (!isObj(body)) return ['body: not an object'];
  field(body, 'subject_id', isStr, p);
  field(body, 'section_id', isStr, p);
  field(body, 'section_name', isStr, p);
  validateArray('exams', body.exams, (e, s) => {
    field(e, 'id', isStr, s);
    field(e, 'name', isStr, s);
    field(e, 'max_score', isNum, s);
    field(e, 'exam_date', isStrOrNull, s, false);
  }, p);
  validateArray('students', body.students, (st, s) => {
    field(st, 'id', isStr, s);
    field(st, 'student_id', isStr, s);
    field(st, 'full_name', isStr, s);
    if (!isObj(st.results)) s.push('results: not an object');
    for (const [k, v] of Object.entries(st.results)) {
      if (!isNumOrNull(v)) s.push(`results.${k}: not number|null`);
    }
    field(st, 'average', isNumOrNull, s, false);
  }, p);
  return p;
};

// ─── Notifications / messages / announcements ─────────────────────────────
export const shapeNotificationItem = (n) => {
  const p = [];
  field(n, 'id', isStr, p);
  field(n, 'user_id', isStr, p);
  field(n, 'title', isStr, p);
  field(n, 'message', isStrOrNull, p, false);
  field(n, 'notification_type', isStrOrNull, p, false);
  field(n, 'reference_type', isStrOrNull, p, false);
  field(n, 'reference_id', isStrOrNull, p, false);
  field(n, 'is_read', isBool, p);
  field(n, 'read_at', isStrOrNull, p, false);
  field(n, 'created_at', isStrOrNull, p, false);
  return p;
};

export const shapeMessageItem = (m) => {
  const p = [];
  field(m, 'id', isStr, p);
  field(m, 'sender_id', isStr, p);
  field(m, 'recipient_id', isStr, p);
  field(m, 'subject', isStr, p);
  field(m, 'message', isStrOrNull, p, false);
  field(m, 'is_read', isBool, p);
  field(m, 'read_at', isStrOrNull, p, false);
  field(m, 'sender_name', isStrOrNull, p, false);
  field(m, 'created_at', isStrOrNull, p, false);
  return p;
};

export const shapeNotificationsPaginated = shapePaginatedItem(shapeNotificationItem);
export const shapeMessagesPaginated = shapePaginatedItem(shapeMessageItem);

export const shapeAnnouncements = (body) => {
  const p = [];
  validateArray('announcements', body, (a, s) => {
    field(a, 'id', isStr, s);
    field(a, 'title', isStr, s);
    field(a, 'content', isStr, s);
    field(a, 'target_roles', isStrOrNull, s, false);
    field(a, 'is_published', isBool, s);
    field(a, 'created_by', isStr, s);
    field(a, 'created_at', isStrOrNull, s, false);
  }, p);
  return p;
};

// ─── QR ───────────────────────────────────────────────────────────────────
export const shapeQrValidate = (body) => {
  const p = [];
  if (!isObj(body)) return ['body: not an object'];
  field(body, 'valid', isBool, p);
  field(body, 'message', isStr, p);
  if (!isNullOrMissing(body.reference_type)) {
    if (!isStr(body.reference_type)) p.push('reference_type: not string');
  }
  if (!isNullOrMissing(body.reference_id)) {
    if (!isStr(body.reference_id)) p.push('reference_id: not string');
  }
  return p;
};

export const shapeStudentResponse = (body) => {
  const p = [];
  if (!isObj(body)) return ['body: not an object'];
  field(body, 'id', isStr, p);
  field(body, 'student_id', isStr, p);
  field(body, 'first_name', isStr, p);
  field(body, 'middle_name', isStrOrNull, p, false);
  field(body, 'last_name', isStr, p);
  field(body, 'grade_name', isStrOrNull, p, false);
  field(body, 'section_name', isStrOrNull, p, false);
  field(body, 'photo_url', isStrOrNull, p, false);
  field(body, 'status', isStrOrNull, p, false);
  return p;
};

// ─── Control Center (public + staff) ──────────────────────────────────────
export const shapeCcConfig = (body) => {
  const p = [];
  if (!isObj(body)) return ['body: not an object'];
  field(body, 'minimum_version', isStr, p, false);
  field(body, 'recommended_version', isStr, p, false);
  if (body.maintenance_mode !== undefined && !isBool(body.maintenance_mode)) p.push('maintenance_mode: not boolean');
  if (body.message !== undefined && !isStr(body.message)) p.push('message: not string');
  if (body.features !== undefined && !isObj(body.features)) p.push('features: not an object');
  return p;
};

export const shapeCcPartners = (body) => {
  const p = [];
  if (!isObj(body)) return ['body: not an object'];
  validateArray('partners', body.partners, (pr, s) => {
    field(pr, 'name', isStr, s);
    if (pr.logo !== undefined && !isStrOrNull(pr.logo)) s.push('logo: not string|null');
    if (pr.tagline !== undefined && !isStrOrNull(pr.tagline)) s.push('tagline: not string|null');
  }, p);
  return p;
};

export const shapeCcSchoolsFeed = (body) => {
  const p = [];
  if (!isObj(body)) return ['body: not an object'];
  validateArray('schools', body.schools, (sc, s) => {
    field(sc, 'name', isStr, s);
    field(sc, 'domain', isStr, s);
    field(sc, 'code', isStr, s);
  }, p);
  return p;
};

export const shapeCcResolve = (body) => {
  const p = [];
  if (!isObj(body)) return ['body: not an object'];
  if (!isBool(body.found)) p.push('found: not boolean');
  if (body.error !== undefined && !isStr(body.error)) p.push('error: not string');
  if (body.found === true) {
    if (!isObj(body.school)) { p.push('school: not an object'); return p; }
    const sc = body.school;
    field(sc, 'name', isStr, p);
    field(sc, 'domain', isStr, p);
    field(sc, 'code', isStr, p);
    field(sc, 'api_url', isStr, p);
    field(sc, 'local_url', isStrOrNull, p, false);
    field(sc, 'local_url_label', isStrOrNull, p, false);
    if (sc.branding !== undefined && !isObj(sc.branding)) p.push('branding: not an object');
    if (sc.features !== undefined && !isObj(sc.features)) p.push('features: not an object');
    if (sc.license_status !== undefined && !isStrOrNull(sc.license_status)) p.push('license_status: not string|null');
  }
  return p;
};

export const shapeCcLogin = (body) => {
  const p = [];
  if (!isObj(body)) return ['body: not an object'];
  field(body, 'access_token', isStr, p);
  return p;
};

export const shapeCcVerify = (body) => {
  const p = [];
  if (!isObj(body)) return ['body: not an object'];
  if (body.valid !== true) p.push('valid: not true');
  if (body.email !== undefined && !isStr(body.email)) p.push('email: not string');
  return p;
};

export const shapeCcDashboard = (body) => {
  const p = [];
  if (!isObj(body)) return ['body: not an object'];
  field(body, 'total_customers', isNum, p);
  field(body, 'active_licenses', isNum, p);
  field(body, 'online_now', isNum, p);
  if (body.online_window_minutes !== undefined && !isNum(body.online_window_minutes)) p.push('online_window_minutes: not number');
  return p;
};

export const shapeCcFleetSchools = (body) => {
  const p = [];
  if (!isObj(body)) return ['body: not an object'];
  if (body.online_window_minutes !== undefined && !isNum(body.online_window_minutes)) p.push('online_window_minutes: not number');
  validateArray('schools', body.schools, (sc, s) => {
    field(sc, 'id', isNum, s);
    field(sc, 'name', isStr, s);
    if (sc.school_code !== undefined && !isStr(sc.school_code)) s.push('school_code: not string');
    if (sc.version !== undefined && !isStr(sc.version)) s.push('version: not string');
    field(sc, 'online', isBool, s);
    if (sc.last_seen_at !== undefined && sc.last_seen_at !== null && !isStr(sc.last_seen_at)) s.push('last_seen_at: not string|null');
  }, p);
  return p;
};

export const shapeFeaturesConfig = (body) => {
  const p = [];
  if (!isObj(body)) return ['body: not an object'];
  for (const [k, v] of Object.entries(body)) {
    if (!isBool(v)) p.push(`${k}: not boolean`);
  }
  return p;
};
