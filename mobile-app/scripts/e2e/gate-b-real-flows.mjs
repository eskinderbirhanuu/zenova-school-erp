// Gate B — real-connection flows driven through the app's OWN service modules.
//
// Runs against a real local Control Center + a real school backend + Postgres +
// Redis (see docs/ai-notes/mobile-v2/RUN_IN_EXPO.md / EVIDENCE for the scratch
// stack used during verification). Every call below goes through the shipped
// src/services/* code, HTTP only — no mocks.
//
// Run with the unit-test module hooks so `react-native` / `expo-secure-store`
// resolve on Node (in-memory SecureStore stub):
//   node --import ./scripts/test/register-hooks.mjs scripts/e2e/gate-b-real-flows.mjs
//
// Environment (all optional, defaults target the local scratch stack):
//   E2E_CC_URL            http://127.0.0.1:27001
//   E2E_LOCAL_SCHOOL      http://127.0.0.1:27000
//   E2E_SCHOOL_CODE       e2etest
//   E2E_PASSWORD          DryrunTest123!
//   E2E_REDIS_CONTAINER   zenova-m2-redis
//   E2E_PG_CONTAINER      zenova-m2-db
//   E2E_CC_DB             zenova_m2_cc
//   E2E_REMOTE_CONFIG     path to control-center remote_config.json
import process from 'node:process'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { check, finish, csrfPair, totp } from './helpers.mjs'

const CC = (process.env.E2E_CC_URL ?? 'http://127.0.0.1:27001').replace(/\/+$/, '')
const LOCAL_SCHOOL = (process.env.E2E_LOCAL_SCHOOL ?? 'http://127.0.0.1:27000').replace(/\/+$/, '')
const SCHOOL_CODE = process.env.E2E_SCHOOL_CODE ?? 'e2etest'
const PWD = process.env.E2E_PASSWORD ?? 'DryrunTest123!'
const REDIS = process.env.E2E_REDIS_CONTAINER ?? 'zenova-m2-redis'
const PG = process.env.E2E_PG_CONTAINER ?? 'zenova-m2-db'
const PG_USER = process.env.E2E_PG_USER ?? 'zenova'
const CC_DB = process.env.E2E_CC_DB ?? 'zenova_m2_cc'
const REMOTE_CONFIG = process.env.E2E_REMOTE_CONFIG ?? new URL('../../../control-center/backend/app/remote_config.json', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')

process.env.EXPO_PUBLIC_CONTROL_CENTER_URL = CC // what the app reads at runtime

const imp = (p) => import(new URL(p, import.meta.url).href)
const { resolveSchool, pickBaseUrl, probeLocalEndpoint } = await imp('../../src/services/resolve.ts')
const { fetchRemoteConfig, isVersionAtLeast } = await imp('../../src/services/config.ts')
const { login, refreshSession, mfaLogin } = await imp('../../src/services/auth.ts')
const { getSessionSnapshot, isSessionCurrent, scopedStorageKey, setStoredSchoolBranding, getStoredSchoolBranding, setStoredSchoolUrl, setStoredLocalUrl } = await imp('../../src/services/storage.ts')
const { isSchoolLocked, schoolLockMessage } = await imp('../../src/services/schoolLock.ts')
const { isSupportedRole } = await imp('../../src/services/roleRouting.ts')
const parent = await imp('../../src/services/parent.ts')
const student = await imp('../../src/services/student.ts')
const teacher = await imp('../../src/services/teacher.ts')
const spine = await imp('../../src/services/spine.ts')
const { apiGet, SchoolLockedError } = await imp('../../src/services/api.ts')

let base = ''
let paymentIds = []
const PAYER = 'roleparent@zenova.app'

function redis(...args) {
  return execFileSync('docker', ['exec', REDIS, 'redis-cli', ...args], { encoding: 'utf8' }).trim()
}
function psql(db, sql) {
  return execFileSync('docker', ['exec', PG, 'psql', '-U', PG_USER, '-d', db, '-Atc', sql], { encoding: 'utf8' }).trim()
}
async function guarded(label, fn) {
  try {
    return await fn()
  } catch (err) {
    check(label, false, `threw ${err?.name ?? 'Error'}: ${String(err?.message ?? err).slice(0, 180)}`)
    return undefined
  }
}

const me = async (b) => apiGet(b, '/auth/me')

// ── 1. Resolve through the real CC, pick the reachable school base ─────────────
console.log(`CC: ${CC}   school: ${SCHOOL_CODE}   school base: ${LOCAL_SCHOOL}\n`)
const resolved = await resolveSchool(SCHOOL_CODE)
check('CC resolve(e2etest) → found with branding', resolved.found === true && resolved.school?.name === 'E2E Test Academy', `name=${resolved.school?.name}`)
base = await pickBaseUrl(resolved.school ?? { api_url: '' })
check('pickBaseUrl picks the reachable school local_url', base === LOCAL_SCHOOL, `base=${base}`)
// What the app does when the user confirms the school (App.tsx handleSelectResolvedSchool).
await setStoredSchoolUrl(base)
await setStoredLocalUrl(SCHOOL_CODE, base)

// ── 2. PARENT: real login → tokens → dashboard / invoices / payment / receipt ─
const pLogin = await guarded('PARENT login returns real tokens + role', async () => {
  const r = await login(base, PAYER, PWD, false)
  check('PARENT login returns real tokens + role', !!r.accessToken && !!r.refreshToken && r.roleName === 'PARENT' && !r.mfaRequired, `role=${r.roleName} accessToken=${r.accessToken ? 'present' : 'missing'}`)
  return r
})
const pSnap = await getSessionSnapshot(base)
check('session bound to the account identity', !!pSnap?.scope?.userId && pSnap.schoolUrl === base, `userId=${pSnap?.scope?.userId ? 'present' : 'missing'} schoolUrl=${pSnap?.schoolUrl}`)
const pMe = await guarded('PARENT /auth/me returns the DB user', () => me(base))
check('PARENT /auth/me returns the DB user', pMe?.email === PAYER, `email=${pMe?.email}`)

const pDash = await guarded('PARENT dashboard shows children from the DB', () => parent.fetchParentDashboard(base))
const childNames = (pDash?.children ?? []).map((c) => c.full_name.replace(/\s+/g, ' ').trim())
check(
  'PARENT dashboard shows children from the DB',
  (pDash?.children?.length ?? 0) >= 2 && childNames.includes('Abebe Kebede') && childNames.includes('Tigist Hailu'),
  `children=${childNames.join(', ')}`,
)

const invBefore = await guarded('PARENT invoices load from the DB', () => parent.fetchParentInvoices(base))
const pendingInvoice = (invBefore ?? []).find((i) => i.status !== 'paid' && Number(i.balance) > 0)
check('PARENT invoices load from the DB', Array.isArray(invBefore) && !!pendingInvoice, `n=${invBefore?.length} pending=${pendingInvoice?.invoice_number} bal=${pendingInvoice?.balance}`)

const payDash = await guarded('PARENT payment dashboard totals from the DB', () => parent.fetchParentPaymentDashboard(base))
check('PARENT payment dashboard totals from the DB', typeof payDash?.total_outstanding === 'number' && (payDash?.children?.length ?? 0) >= 1, `outstanding=${payDash?.total_outstanding} paid=${payDash?.total_paid}`)

// ── 2b. Mid-session licence lock: writes refused, session + queued retry kept ─
// Simulated exactly the way the org heartbeat applies a suspend: a Redis
// `license:status` entry with valid=false, which the next write reads.
const snapBeforeLock = await getSessionSnapshot(base)
redis('SETEX', 'license:status', '300', JSON.stringify({ valid: false, message: 'Licence suspended by Control Center (simulated)' }))
if (pendingInvoice) {
  let lockedErr = null
  try {
    await parent.makeParentPayment(base, pendingInvoice.id, 1)
  } catch (err) {
    lockedErr = err
  }
  check(
    'mid-session licence refusal surfaces as SchoolLockedError',
    lockedErr instanceof SchoolLockedError && lockedErr.status === 403 && lockedErr.code === 'LICENCE_LOCKED',
    `error=${lockedErr?.name} status=${lockedErr?.status} code=${lockedErr?.code}`,
  )
}
const snapDuringLock = await getSessionSnapshot(base)
check(
  'session survives the mid-session lock (kept, not signed out)',
  !!snapDuringLock && snapDuringLock.accessToken === snapBeforeLock?.accessToken && snapDuringLock.scope?.userId === snapBeforeLock?.scope?.userId,
)
redis('DEL', 'license:status')

if (pendingInvoice) {
  const pay = await guarded('retry after the lock is lifted succeeds (real POST)', () => parent.makeParentPayment(base, pendingInvoice.id, 100))
  const ok = !!pay?.id && !!pay?.payment_number
  check('retry after the lock is lifted succeeds (real POST)', ok, `payment=${pay?.payment_number} amount=${pay?.amount} receipt=${pay?.receipt_number ?? 'none'} status=${pay?.status}`)
  if (ok) paymentIds.push(pay.id)

  // The school's own Postgres must hold the payment + receipt, linked together.
  const dbPayment = ok
    ? psql('zenova_m2', `SELECT amount || '|' || COALESCE(invoice_id, '') || '|' || COALESCE(student_id, '') FROM payments WHERE id='${pay.id}'`)
    : ''
  check(
    'payment row is persisted in Postgres (amount, invoice, student)',
    dbPayment === `100.00|${pendingInvoice.id}|${pendingInvoice.student_id}`,
    `row=${dbPayment}`,
  )

  const receipts = await guarded('receipts list answers for the parent', () => parent.fetchReceipts(base))
  const receipt = (receipts ?? []).find((r) => r.id === pay?.receipt_id || r.receipt_number === pay?.receipt_number)
  check(
    'receipt exists after paying (real Receipt row, shown in the list)',
    !!receipt && !!pay?.receipt_number && receipt.receipt_number === pay.receipt_number && Number(receipt.amount_paid) === 100 && receipt.status === 'active',
    `receipt=${receipt?.receipt_number} amount=${receipt?.amount_paid} status=${receipt?.status}`,
  )
  const dbReceipt = receipt
    ? psql('zenova_m2', `SELECT amount_paid || '|' || status || '|' || COALESCE(payment_id, '') FROM receipts WHERE id='${receipt.id}'`)
    : ''
  check(
    'receipt row is persisted in Postgres and linked to the payment',
    ok && dbReceipt === `100.00|active|${pay.id}`,
    `row=${dbReceipt}`,
  )

  const invAfter = await guarded('invoice balance reduced by the payment', () => parent.fetchParentInvoices(base))
  const same = (invAfter ?? []).find((i) => i.id === pendingInvoice.id)
  check(
    'invoice balance reduced by the payment',
    !!same && Number(same.balance) === Number(pendingInvoice.balance) - 100,
    `before=${pendingInvoice.balance} after=${same?.balance}`,
  )
  const payDashAfter = await parent.fetchParentPaymentDashboard(base)
  check(
    'payment dashboard outstanding balance reflects the payment',
    Number(payDashAfter.total_outstanding) === Number(payDash.total_outstanding) - 100,
    `before=${payDash.total_outstanding} after=${payDashAfter.total_outstanding}`,
  )
}

// ── 3. Token refresh: real 401-free rotation via /auth/refresh ────────────────
const beforeRefresh = await getSessionSnapshot(base)
const newToken = await guarded('expired/rotated token refreshes from the refresh token', () => refreshSession(base))
const afterRefresh = await getSessionSnapshot(base)
check(
  'expired/rotated token refreshes from the refresh token',
  !!newToken && newToken !== beforeRefresh?.accessToken && afterRefresh?.accessToken === newToken,
  `rotated=${!!newToken && newToken !== beforeRefresh?.accessToken}`,
)

// ── 4. SCHOOL SWITCH ISOLATION: a new login invalidates the old session snapshot ─
const oldSnapshot = await getSessionSnapshot(base)
const tLogin = await guarded('TEACHER login', async () => {
  const r = await login(base, 'roleteacher@zenova.app', PWD, false)
  check('TEACHER login', !!r.accessToken && r.roleName === 'TEACHER', `role=${r.roleName}`)
  return r
})
check('old session snapshot is no longer current after switching account', !!oldSnapshot && (await isSessionCurrent(oldSnapshot)) === false)
check(
  'account-scoped storage keys differ per school+user',
  scopedStorageKey('queue', { ...afterRefresh, schoolUrl: 'https://a.zenova.et', scope: { ...afterRefresh?.scope, userId: 'u1' } }) !==
    scopedStorageKey('queue', { ...afterRefresh, schoolUrl: 'https://b.zenova.et', scope: { ...afterRefresh?.scope, userId: 'u1' } }),
)

// ── 5. TEACHER data from the DB ───────────────────────────────────────────────
const tSubjects = await guarded('TEACHER subjects come from the DB', () => teacher.fetchTeacherSubjects(base))
check('TEACHER subjects come from the DB', (tSubjects?.length ?? 0) >= 1, `subjects=${(tSubjects ?? []).map((s) => s.name).join(', ')}`)
const tTimetable = await guarded('TEACHER timetable comes from the DB', () => teacher.fetchTeacherTimetable(base))
check('TEACHER timetable comes from the DB', Array.isArray(tTimetable), `periods=${tTimetable?.length}`)

// ── 6. STUDENT data from the DB ───────────────────────────────────────────────
await guarded('STUDENT login', async () => {
  const r = await login(base, 'rolestudent@zenova.app', PWD, false)
  check('STUDENT login', !!r.accessToken && r.roleName === 'STUDENT', `role=${r.roleName}`)
})
const sDash = await guarded('STUDENT dashboard comes from the DB', () => student.fetchStudentDashboard(base))
check('STUDENT dashboard comes from the DB', !!sDash?.student_name, `student=${sDash?.student_name} attendance=${sDash?.attendance_pct}`)
const sExams = await guarded('STUDENT exams endpoint answers', () => student.fetchExams(base))
check('STUDENT exams endpoint answers', Array.isArray(sExams), `exams=${sExams?.length}`)

// ── 7. DIRECTOR data from the DB ──────────────────────────────────────────────
await guarded('DIRECTOR login', async () => {
  const r = await login(base, 'roledirector@zenova.app', PWD, false)
  check('DIRECTOR login', !!r.accessToken && r.roleName === 'DIRECTOR', `role=${r.roleName}`)
})
const dirOverview = await guarded('DIRECTOR overview comes from the DB', () => spine.fetchDirectorOverview(base))
check('DIRECTOR overview comes from the DB', dirOverview !== undefined && dirOverview !== null && typeof dirOverview === 'object', `keys=${dirOverview ? Object.keys(dirOverview).join(',') : 'none'}`)
const dirRisk = await guarded('DIRECTOR at-risk students endpoint answers', () => spine.fetchAtRiskStudents(base))
check('DIRECTOR at-risk students endpoint answers', Array.isArray(dirRisk?.items), `items=${dirRisk?.items?.length}`)

// ── 8. ADMIN (unsupported mobile role → web portal notice, shared portals only) ─
await guarded('ADMIN login', async () => {
  const r = await login(base, 'roleadmin@zenova.app', PWD, false)
  check('ADMIN login', !!r.accessToken && r.roleName === 'ADMIN', `role=${r.roleName}`)
})
check('ADMIN is not a supported mobile dashboard role', isSupportedRole('ADMIN') === false)

// ── 8b. MFA through the app's own login / mfaLogin code (TOTP-GATED) ──────────
const MFA_USER = 'roleadmin@zenova.app'
{
  const pre = await login(base, MFA_USER, PWD, false)
  if (pre.mfaRequired) {
    check('MFA test precondition: roleadmin starts without MFA', false, 'MFA was already enabled — cannot exercise the setup path')
  } else {
    const auth = { Authorization: `Bearer ${pre.accessToken}` }
    const json = { 'Content-Type': 'application/json' }
    const h2 = { ...auth, ...json, ...(await csrfPair(`${base}/api/v1`)) }
    const setupRes = await fetch(`${base}/api/v1/auth/mfa/setup`, { method: 'POST', headers: h2, body: '{}' })
    const setupBody = await setupRes.json().catch(() => ({}))
    const secret = setupBody.secret ?? ''
    check('MFA setup returns a TOTP secret (real session)', setupRes.status === 200 && secret.length >= 16, `status=${setupRes.status} len=${secret.length}`)

    const code = await totp(secret, Date.now())
    const h3 = { ...auth, ...json, ...(await csrfPair(`${base}/api/v1`)) }
    const verRes = await fetch(`${base}/api/v1/auth/mfa/verify`, { method: 'POST', headers: h3, body: JSON.stringify({ code }) })
    const verBody = await verRes.json().catch(() => ({}))
    check('MFA verify enables MFA and issues 10 backup codes', verRes.status === 200 && Array.isArray(verBody.backup_codes) && verBody.backup_codes.length === 10, `status=${verRes.status} n=${(verBody.backup_codes ?? []).length}`)

    // App login with MFA on → challenge only (no tokens stored).
    const challenged = await login(base, MFA_USER, PWD, false)
    check(
      'app login with MFA on returns a challenge (mfaRequired + mfaToken, no access token)',
      challenged.mfaRequired === true && !!challenged.mfaToken && challenged.accessToken === null,
      `mfaRequired=${challenged.mfaRequired} token=${challenged.mfaToken ? 'present' : 'missing'} access=${challenged.accessToken ? 'present' : 'null'}`,
    )
    check('MFA challenge stores no session yet', (await getSessionSnapshot(base)) === null)

    let wrongMsg = ''
    try {
      await mfaLogin(base, challenged.mfaToken ?? '', '000000')
    } catch (err) {
      wrongMsg = String(err?.message ?? err)
    }
    check('wrong TOTP code is rejected cleanly by mfaLogin', /invalid|code/i.test(wrongMsg) && !/jwt|token/i.test(wrongMsg), `message="${wrongMsg.slice(0, 60)}"`)

    let done = null
    for (const at of [Date.now(), Date.now() - 30000]) {
      const c = await totp(secret, at)
      try {
        done = await mfaLogin(base, challenged.mfaToken ?? '', c)
        break
      } catch {
        /* previous-window fallback */
      }
    }
    check('app mfaLogin with a real TOTP completes the sign-in', done?.roleName === 'ADMIN', `role=${done?.roleName}`)
    const mfaMe = await guarded('session after mfaLogin is a real session', () => me(base))
    check('session after mfaLogin is a real session', mfaMe?.email === MFA_USER, `email=${mfaMe?.email}`)

    // Cleanup: disable MFA so the account is left as found (SecurityScreen path).
    const cleanupToken = (await getSessionSnapshot(base))?.accessToken
    const h5 = { Authorization: `Bearer ${cleanupToken}`, ...json, ...(await csrfPair(`${base}/api/v1`)) }
    const dis = await fetch(`${base}/api/v1/auth/mfa/disable`, { method: 'POST', headers: h5, body: JSON.stringify({ password: PWD }) })
    check('MFA is disabled again after the test (cleanup)', dis.status === 200, `status=${dis.status}`)
    const after = await login(base, MFA_USER, PWD, false)
    check('login without MFA works again after cleanup', after.mfaRequired === false && !!after.accessToken)
  }
}

// ── 9. Wrong password → clean error, no session ───────────────────────────────
await guarded('wrong password is rejected cleanly', async () => {
  let message = ''
  try {
    await login(base, PAYER, 'definitely-not-the-password', false)
  } catch (err) {
    message = String(err?.message ?? err)
  }
  check('wrong password is rejected cleanly', /invalid|incorrect|password/i.test(message) && !/token|jwt/i.test(message), `message="${message.slice(0, 80)}"`)
})
check('failed login left no session', (await getSessionSnapshot(base)) === null)

// ── 10. Licence lock from the CC directory: suspended → locked, active → unlocked ─
const lockedRes = await resolveSchool('AUDIT-20')
check(
  'suspended school resolves LOCKED with the operator message',
  lockedRes.found === true && lockedRes.school?.locked === true && isSchoolLocked(lockedRes.school) === true && !!schoolLockMessage(lockedRes.school),
  `locked=${lockedRes.school?.locked} status=${lockedRes.school?.license_status} msg="${String(schoolLockMessage(lockedRes.school) ?? '').slice(0, 40)}"`,
)
const setLicenseStatus = (code, status) =>
  psql(CC_DB, `UPDATE licenses SET status='${status}' WHERE customer_id=(SELECT id FROM customers WHERE school_code='${code}') RETURNING status`).split('\n')[0].trim()
const origStatus = setLicenseStatus('AUDIT-20', 'ACTIVE')
check('CC operator reactivates the licence (DB)', origStatus === 'ACTIVE', `status=${origStatus}`)
const unlockedRes = await resolveSchool('AUDIT-20')
check('reactivated school resolves UNLOCKED (Try again unlocks)', unlockedRes.found === true && unlockedRes.school?.locked !== true && isSchoolLocked(unlockedRes.school) === false, `locked=${unlockedRes.school?.locked} status=${unlockedRes.school?.license_status}`)
const resuspended = setLicenseStatus('AUDIT-20', 'SUSPENDED')
check('CC operator suspends the licence again (restored)', resuspended === 'SUSPENDED', `status=${resuspended}`)
const relocked = await resolveSchool('AUDIT-20')
check('suspended school locks again', relocked.school?.locked === true, `locked=${relocked.school?.locked}`)
const inactiveRes = await resolveSchool('AUDIT-21')
check('inactive school is not served (not_found)', inactiveRes.found === false && inactiveRes.kind === 'not_found', `kind=${inactiveRes.kind}`)

// ── 11. Login still works after the lock was lifted ───────────────────────────
const relogin = await guarded('login still works after lock is lifted', () => login(base, PAYER, PWD, false))
check('login still works after lock is lifted', !!relogin?.accessToken && relogin?.roleName === 'PARENT')

// ── 12. Version gate + maintenance through the CC remote config ───────────────
const cfgOriginal = readFileSync(REMOTE_CONFIG, 'utf8')
try {
  const cfg0 = JSON.parse(cfgOriginal)
  const live = await fetchRemoteConfig()
  check('CC remote config feeds the app version gate', isVersionAtLeast('2.0.0', live.minimum_version) === true, `minimum_version=${live.minimum_version}`)

  writeFileSync(REMOTE_CONFIG, JSON.stringify({ ...cfg0, minimum_version: '9.9.9' }, null, 2))
  const raised = await fetchRemoteConfig()
  check('raised minimum_version trips the update gate', isVersionAtLeast('2.0.0', raised.minimum_version) === false, `minimum_version=${raised.minimum_version}`)

  writeFileSync(REMOTE_CONFIG, JSON.stringify({ ...cfg0, maintenance_mode: true, message: 'Scheduled maintenance' }, null, 2))
  const maint = await fetchRemoteConfig()
  check('maintenance_mode reaches the app with its message', maint.maintenance_mode === true && maint.message === 'Scheduled maintenance', `maintenance=${maint.maintenance_mode} msg="${maint.message}"`)
} finally {
  writeFileSync(REMOTE_CONFIG, cfgOriginal)
}
const restored = await fetchRemoteConfig()
check('remote config restored after the gate test', restored.minimum_version === JSON.parse(cfgOriginal).minimum_version && restored.maintenance_mode === JSON.parse(cfgOriginal).maintenance_mode, `min=${restored.minimum_version} maint=${restored.maintenance_mode}`)

// ── 13. CC down: cached/saved school keeps working ────────────────────────────
const savedBranding = { name: 'E2E Test Academy', primary_color: '#0F766E' }
await setStoredSchoolBranding(savedBranding)
process.env.EXPO_PUBLIC_CONTROL_CENTER_URL = 'http://127.0.0.1:59999'
const ccDownResolve = await resolveSchool(SCHOOL_CODE)
check('CC down → resolve reports network, never "not found"', ccDownResolve.found === false && ccDownResolve.kind === 'network', `kind=${ccDownResolve.kind}`)
const cachedBranding = await getStoredSchoolBranding()
check('CC down → cached school branding still available', cachedBranding?.name === 'E2E Test Academy', `name=${cachedBranding?.name}`)
const ccDownLogin = await guarded('CC down → saved school still signs in', () => login(base, PAYER, PWD, false))
check('CC down → saved school still signs in', !!ccDownLogin?.accessToken, `role=${ccDownLogin?.roleName}`)
const ccDownDash = await guarded('CC down → saved school data still loads', () => parent.fetchParentDashboard(base))
check('CC down → saved school data still loads', (ccDownDash?.children?.length ?? 0) >= 2, `children=${ccDownDash?.children?.length}`)
process.env.EXPO_PUBLIC_CONTROL_CENTER_URL = CC

// ── 14. School down: local probe fails, pickBaseUrl falls back, request fails cleanly ─
const dead = 'http://127.0.0.1:27999'
const probeDead = await probeLocalEndpoint(dead, 800)
check('school down → local probe reports unreachable', probeDead === null)
const fallback = await pickBaseUrl({ api_url: 'https://e2etest.zenova.test', local_url: dead })
check('school down → pickBaseUrl falls back to api_url', fallback === 'https://e2etest.zenova.test', `base=${fallback}`)
let downError = ''
try {
  await fetch(`${dead}/api/v1/health/live`)
} catch (err) {
  downError = String(err?.message ?? err)
}
check('school down → request rejects (no hung UI)', downError.length > 0, `err=${downError.slice(0, 60)}`)

// ── Summary line with the payment ids for the DB cross-check ──────────────────
console.log(`\nPAYMENT_IDS=${paymentIds.join(',')}`)
await finish('gate-b-real-flows')
