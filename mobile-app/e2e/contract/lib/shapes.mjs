// Response-shape validators for the ZENOVA mobile-app contract suite.
//
// Each validator checks the LIVE response body against the TypeScript
// interface the app declares in `mobile-app/src/services/*`. On mismatch,
// returns a list of problems (empty array = shape OK).
//
// Rules:
//  - a field declared non-optional (`string`, `number`) must exist and match
//  - a field declared optional (`?`) or nullable (`| null`) is only
//    type-checked when present and non-null
//  - arrays validate each item
//  - numbers accept JS number only (not numeric strings) — the app would
//    break on strings where it expects numbers

const isStr = (v) => typeof v === 'string';
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isBool = (v) => typeof v === 'boolean';
const isArr = Array.isArray;
const isObj = (v) => typeof v === 'object' && v !== null && !isArr(v);
const isNullOrMissing = (v) => v === undefined || v === null;
const isStrOrNull = (v) => isNullOrMissing(v) || isStr(v);
const isNumOrNull = (v) => isNullOrMissing(v) || isNum(v);

function field(obj, key, pred, problems, required = true) {
  if (isNullOrMissing(obj[key])) {
    if (required && !isNullOrMissing(obj[key])) {
      // explicit null present but field is non-nullable
      problems.push(`${key}: null but not nullable`);
    } else if (obj[key] === undefined && required) {
      problems.push(`${key}: missing`);
    } else if (obj[key] === null && !isNullOrMissing(obj[key])) {
      problems.push(`${key}: null but not nullable`);
    }
    return;
  }
  if (!pred(obj[key])) problems.push(`${key}: ${typeof obj[key]} !== expected`);
}

function validateArray(key, arr, itemValidator, problems) {
  if (!isArr(arr)) {
    problems.push(`${key}: not an array`);
    return;
  }
  arr.forEach((item, i) => {
    const sub = [];
    itemValidator(item, sub);
    for (const p of sub) problems.push(`${key}[${i}].${p}`);
  });
}

// ─── Error envelope (main.py exception handlers) ───────────────────────────
export function shapeErrorEnvelope(body, status) {
  const p = [];
  if (!isObj(body)) {
    p.push('body: not an object');
    return p;
  }
  if (status >= 400) {
    if (!isStr(body.detail)) p.push('detail: not a string');
    if (body.code !== undefined && !isStr(body.code)) p.push('code: not a string');
    if (body.request_id !== undefined && !isStr(body.request_id)) p.push('request_id: not a string');
  }
  return p;
}

// ─── Auth ─────────────────────────────────────────────────────────────────
export function shapeLoginBody(body) {
  const p = [];
  if (!isObj(body)) return ['body: not an object'];
  field(body, 'access_token', (v) => v === null || isStr(v), p);
  field(body, 'role_name', isStrOrNull, p, false);
  if (!isBool(body.mfa_required) && body.mfa_required !== undefined) p.push('mfa_required: not boolean');
  if (!isBool(body.mfa_setup_required) && body.mfa_setup_required !== undefined) p.push('mfa_setup_required: not boolean');
  if (body.mfa_token !== undefined && !isStrOrNull(body.mfa_token)) p.push('mfa_token: not string|null');
  return p;
}

export function shapeMe(body) {
  const p = [];
  if (!isObj(body)) return ['body: not an object'];
  field(body, 'id', isStr, p);
  field(body, 'role_name', isStrOrNull, p, false);
  field(body, 'roles', (v) => isArr(v) && v.every(isStr), p, false);
  if (body.mfa_enabled !== undefined && !isBool(body.mfa_enabled)) p.push('mfa_enabled: not boolean');
  field(body, 'email', isStr, p, false);
  return p;
}

// ─── Parent ───────────────────────────────────────────────────────────────
export function shapeParentDashboard(body) {
  const p = [];
  if (!isObj(body)) return ['body: not an object'];
  if (!isObj(body.parent)) {
    p.push('parent: not an object');
  } else {
    field(body.parent, 'id', isStr, p);
    field(body.parent, 'full_name', isStr, p);
    field(body.parent, 'phone', isStrOrNull, p, false);
  }
  if (!isArr(body.children)) {
    p.push('children: not an array');
    return p;
  }
  body.children.forEach((c, i) => {
    if (!isObj(c)) { p.push(`children[${i}]: not an object`); return; }
    const sub = [];
    field(c, 'id', isStr, sub);
    field(c, 'full_name', isStr, sub);
    field(c, 'student_id', isStr, sub);
    field(c, 'class_name', isStr, sub);
    field(c, 'class_code', isStr, sub);
    field(c, 'relationship', isStr, sub);
    field(c, 'attendance_pct', isNum, sub);
    field(c, 'photo_url', isStrOrNull, sub, false);
    validateArray('grades', c.grades, (g, s) => {
      field(g, 'subject', isStr, s);
      field(g, 'exam', isStr, s);
      field(g, 'score', isNum, s);
      field(g, 'grade', isStrOrNull, s, false);
      field(g, 'max_score', isNum, s);
    }, sub);
    validateArray('fees', c.fees, (f, s) => {
      field(f, 'label', isStr, s);
      field(f, 'amount', isStr, s);
      field(f, 'paid', isStr, s);
      field(f, 'due', isStrOrNull, s, false);
      field(f, 'status', isStr, s);
    }, sub);
    for (const q of sub) p.push(`children[${i}].${q}`);
  });
  return p;
}

export function shapeParentInvoice(body) {
  const p = [];
  if (!isObj(body)) return ['body: not an object'];
  field(body, 'id', isStr, p);
  field(body, 'invoice_number', isStr, p);
  field(body, 'student_id', isStr, p);
  field(body, 'student_name', isStr, p);
  field(body, 'total_amount', isNum, p);
  field(body, 'paid_amount', isNum, p);
  field(body, 'balance', isNum, p);
  field(body, 'status', isStr, p);
  field(body, 'due_date', isStrOrNull, p, false);
  field(body, 'issue_date', isStrOrNull, p, false);
  validateArray('lines', body.lines, (l, s) => {
    field(l, 'description', isStr, s);
    field(l, 'amount', isNum, s);
  }, p);
  return p;
}

export function shapeParentInvoices(body) {
  const p = [];
  validateArray('invoices', body, shapeParentInvoice, p);
  return p;
}

export function shapeReceipt(body) {
  const p = [];
  if (!isObj(body)) return ['body: not an object'];
  field(body, 'id', isStr, p);
  field(body, 'receipt_number', isStr, p);
  field(body, 'amount_paid', isNum, p);
  field(body, 'payment_method', isStr, p);
  field(body, 'payment_date', isStr, p);
  field(body, 'status', isStr, p);
  field(body, 'transaction_id', isStrOrNull, p, false);
  return p;
}

export function shapeReceipts(body) {
  const p = [];
  validateArray('receipts', body, shapeReceipt, p);
  return p;
}

export function shapeParentPaymentDashboard(body) {
  const p = [];
  if (!isObj(body)) return ['body: not an object'];
  field(body, 'parent_id', isStr, p);
  field(body, 'total_outstanding', isNum, p);
  field(body, 'total_paid', isNum, p);
  validateArray('children', body.children, (c, s) => {
    field(c, 'id', isStr, s);
    field(c, 'name', isStr, s);
    field(c, 'student_id', isStr, s);
    field(c, 'total_fees', isNum, s);
    field(c, 'paid_amount', isNum, s);
    field(c, 'outstanding_balance', isNum, s);
  }, p);
  validateArray('payment_history', body.payment_history, (h, s) => {
    field(h, 'id', isStr, s);
    field(h, 'amount', isNum, s);
    field(h, 'method', isStr, s);
    field(h, 'date', isStrOrNull, s, false);
    field(h, 'status', isStr, s);
    field(h, 'receipt_id', isStrOrNull, s, false);
    field(h, 'receipt_number', isStrOrNull, s, false);
  }, p);
  validateArray('recent_invoices', body.recent_invoices, shapeParentInvoice, p);
  return p;
}

export function shapeMakePaymentResult(body) {
  const p = [];
  if (!isObj(body)) return ['body: not an object'];
  field(body, 'id', isStr, p);
  field(body, 'payment_number', isStr, p);
  field(body, 'amount', isNum, p);
  field(body, 'payment_method', isStr, p);
  field(body, 'payment_date', isStrOrNull, p, false);
  field(body, 'status', isStr, p);
  return p;
}
