// Parent portal contract suite — endpoints the app's `services/parent.ts` calls.
// Reuses the captured parent session from the secrets file (no fresh login).
export const name = 'parent';

export async function run(ctx) {
  const { base, secrets, apiGet, apiPost, seedCsrf, jarFromCookieString, check, checkStatus, checkShape } = ctx;
  const S = ctx.shapes;
  const parentJar = ctx.sessionCache.get('parent');
  if (!parentJar) {
    check('parent suite — SKIP (no parent session in cache)', true, 'sessionCache.parent missing');
    return;
  }

  // 1. GET /parent-portal/dashboard
  const dash = await apiGet(base, '/parent-portal/dashboard', parentJar);
  const okDash = checkStatus('parent dashboard 200', dash, 200, check);
  if (okDash) checkShape('parent dashboard shape', dash.json, S.shapeParentDashboard, check);
  check('parent dashboard has >=1 child (seed)', Array.isArray(dash.json?.children) && dash.json.children.length >= 1,
    `children=${dash.json?.children?.length}`);

  // 2. GET /parent-payments/dashboard
  const payDash = await apiGet(base, '/parent-payments/dashboard', parentJar);
  const okPay = checkStatus('parent payments dashboard 200', payDash, 200, check);
  if (okPay) checkShape('parent payments dashboard shape', payDash.json, S.shapeParentPaymentDashboard, check);

  // 3. GET /parent-payments/invoices → array of invoices (seeded 14000 / paid 5000)
  const invoices = await apiGet(base, '/parent-payments/invoices', parentJar);
  const okInv = checkStatus('parent invoices 200', invoices, 200, check);
  if (okInv) {
    checkShape('parent invoices shape (array)', invoices.json, S.shapeParentInvoices, check);
    const inv = Array.isArray(invoices.json) ? invoices.json[0] : null;
    if (inv) checkShape('first invoice shape', inv, S.shapeParentInvoice, check);
  }

  // 4. GET /parent-payments/receipts → array of receipts
  const receipts = await apiGet(base, '/parent-payments/receipts', parentJar);
  const okRec = checkStatus('parent receipts 200', receipts, 200, check);
  if (okRec) checkShape('parent receipts shape (array)', receipts.json, S.shapeReceipts, check);

  // 5. POST /parent-portal/payments — real payment on the seeded invoice
  //    (side effect is fine: throwaway stack; the app's own API created it).
  const invoiceId = secrets.seed?.invoice_id;
  if (invoiceId) {
    await seedCsrf(base, parentJar);
    const pay = await apiPost(base, '/parent-portal/payments', {
      invoice_id: invoiceId,
      amount: 1000,
      payment_method: 'cash',
      payment_date: new Date().toISOString().slice(0, 10),
    }, parentJar);
    const okPay2 = checkStatus('make payment 200/201', pay, [200, 201], check);
    if (okPay2) checkShape('make payment result shape', pay.json, S.shapeMakePaymentResult, check);
    const rec2 = await apiGet(base, '/parent-payments/receipts', parentJar);
    check('receipts endpoint 200 + array shape', rec2.status === 200 && Array.isArray(rec2.json),
      `status=${rec2.status} len=${rec2.json?.length}`);
    // NOTE: payments may not generate an immediate receipt (receipts can be
    // generated on a schedule or by a separate action). Non-empty-after-payment
    // is not asserted — record as a behavioral finding if relevant.
  } else {
    check('make payment — SKIP (no seeded invoice id)', true, 'seed.invoice_id missing');
  }

  // 6. Tenant isolation: parent cannot read another school's student (foreign fixture).
  const foreignId = secrets.isolation?.foreign_student_id;
  if (foreignId) {
    const res = await apiGet(base, `/students/${encodeURIComponent(foreignId)}`, parentJar);
    checkStatus('parent GET foreign student 404', res, 404, check);
    check('foreign student 404 code NF_001', res.json?.code === 'NF_001', `code=${res.json?.code}`);
  }

  // 7. Unauthenticated parent portal → 401.
  const anon = await apiGet(base, '/parent-portal/dashboard', jarFromCookieString(''));
  checkStatus('parent dashboard unauthenticated 401', anon, 401, check);
}
