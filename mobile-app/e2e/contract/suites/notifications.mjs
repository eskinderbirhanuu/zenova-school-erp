// Notifications + messages + announcements contract suite — endpoints the app's
// `services/notifications.ts` and `services/announcements.ts` call.
export const name = 'notifications';

export async function run(ctx) {
  const { base, secrets, apiGet, apiPost, seedCsrf, check, checkStatus, checkShape } = ctx;
  const S = ctx.shapes;
  const jar = ctx.sessionCache.get('parent');
  if (!jar) {
    check('notifications suite — SKIP (no parent session in cache)', true, 'sessionCache.parent missing');
    return;
  }

  // 1. GET /notifications?page=1&page_size=20 (paginated)
  const notifs = await apiGet(base, '/notifications?page=1&page_size=20', jar);
  const okN = checkStatus('notifications list 200', notifs, 200, check);
  if (okN) checkShape('notifications paginated shape', notifs.json, S.shapeNotificationsPaginated, check);

  // 2. Mark own first notification read (no-op if none; skip then).
  const first = notifs.json?.items?.[0];
  if (first) {
    await seedCsrf(base, jar);
    const r = await apiPost(base, `/notifications/${first.id}/read`, {}, jar);
    checkStatus('notification mark-read 200', r, 200, check);
  } else {
    check('notification mark-read — SKIP (empty list)', true, 'no notifications seeded for parent');
  }

  // 3. POST /notifications/read-all → 200
  await seedCsrf(base, jar);
  const all = await apiPost(base, '/notifications/read-all', {}, jar);
  checkStatus('notifications read-all 200', all, 200, check);

  // 4. GET /messages?page=1 (paginated)
  const msgs = await apiGet(base, '/messages?page=1&page_size=20', jar);
  const okM = checkStatus('messages list 200', msgs, 200, check);
  if (okM) checkShape('messages paginated shape', msgs.json, S.shapeMessagesPaginated, check);

  // 5. Mark own first message read.
  const firstMsg = msgs.json?.items?.[0];
  if (firstMsg) {
    await seedCsrf(base, jar);
    const r = await apiPost(base, `/messages/${firstMsg.id}/read`, {}, jar);
    checkStatus('message mark-read 200', r, 200, check);
  } else {
    check('message mark-read — SKIP (empty list)', true, '');
  }

  // 6. Tenant isolation on the app-called mutation routes lives in the
  //    isolation-errors suite (POST /{id}/read on foreign ids → 404 NF_001).

  // 7. GET /announcements → array with seeded EN+AM announcement.
  const ann = await apiGet(base, '/announcements', jar);
  const okA = checkStatus('announcements 200', ann, 200, check);
  if (okA) {
    checkShape('announcements shape (array)', ann.json, S.shapeAnnouncements, check);
    check('announcements non-empty (seed)', Array.isArray(ann.json) && ann.json.length >= 1, `count=${ann.json?.length}`);
  }

  // 8. GET /config/features (app's `services/api.ts` feature-flag fetch).
  const feats = await apiGet(base, '/config/features', jar);
  const okF = checkStatus('config/features 200', feats, 200, check);
  if (okF) checkShape('config/features booleans', feats.json, S.shapeFeaturesConfig, check);
}
