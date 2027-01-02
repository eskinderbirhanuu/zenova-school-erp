// Many-schools audit: drives the APP'S OWN resolve/schoolLock modules against a
// Control Center that holds 20+ schools and proves per-school isolation.
//
// Usage: node scripts/e2e/audit-20-schools.mjs
//   E2E_CC_URL            Control Center base URL (default http://localhost:8001)
//   E2E_AUDIT_PREFIX      directory-code prefix of the schools to compare (default audit)
//   E2E_LOCKED_CODE       school with a suspended licence (default AUDIT-20)
//   E2E_INACTIVE_CODE     deactivated customer (default AUDIT-21)
//   E2E_LOCAL_SCHOOL      school with a reachable local_url (default e2etest)
//   E2E_LOCAL_SCHOOL_URL  the local server URL the app should prefer (default
//                         http://127.0.0.1:27000)
import process from 'node:process'
import { register } from 'node:module'
import { check, finish } from './helpers.mjs'

register('./ts-hooks.mjs', import.meta.url)

const CC = (process.env.E2E_CC_URL ?? 'http://localhost:8001').replace(/\/+$/, '')
const PREFIX = (process.env.E2E_AUDIT_PREFIX ?? 'audit').toLowerCase()
const LOCKED_CODE = process.env.E2E_LOCKED_CODE ?? 'AUDIT-20'
const INACTIVE_CODE = process.env.E2E_INACTIVE_CODE ?? 'AUDIT-21'
const LOCAL_SCHOOL = process.env.E2E_LOCAL_SCHOOL ?? 'e2etest'
const LOCAL_SCHOOL_URL = (process.env.E2E_LOCAL_SCHOOL_URL ?? 'http://127.0.0.1:27000').replace(/\/+$/, '')

process.env.EXPO_PUBLIC_CONTROL_CENTER_URL = CC

const { resolveSchool, pickBaseUrl } = await import(new URL('../../src/services/resolve.ts', import.meta.url).href)
const { isSchoolLocked, schoolLockMessage } = await import(
  new URL('../../src/services/schoolLock.ts', import.meta.url).href
)

const feedRes = await fetch(`${CC}/api/v1/public/schools`)
const feed = await feedRes.json().catch(() => ({}))
const listed = Array.isArray(feed.schools) ? feed.schools : []
console.log(`CC: ${CC}   directory size: ${listed.length}   prefix: ${PREFIX}\n`)

check('directory lists 20+ active schools', listed.length >= 20, `n=${listed.length}`)
check(`directory does not leak the inactive school ${INACTIVE_CODE}`, !listed.some((s) => s.code === INACTIVE_CODE))

const codes = listed.map((s) => String(s.code ?? '')).filter((c) => c.toLowerCase().startsWith(PREFIX))
check('20+ matching audit schools in the directory', codes.length >= 20, `n=${codes.length}`)

const started = Date.now()
const resolved = []
for (const code of codes) {
  const r = await resolveSchool(code)
  resolved.push({ code, r })
}
const elapsed = Date.now() - started

const notFound = resolved.filter((x) => !(x.r.found && x.r.kind === 'found')).map((x) => x.code)
check(`all ${codes.length} schools resolve through the app module`, notFound.length === 0, `not found: ${notFound.join(', ') || 'none'}`)

const schools = resolved.map((x) => x.r.school).filter(Boolean)
const uniq = (key) => new Set(schools.map((s) => key(s)))
const names = uniq((s) => s.name)
const apis = uniq((s) => s.api_url)
const colors = uniq((s) => s.branding?.primary_color)
const taglines = uniq((s) => s.branding?.tagline)
check('each school has a distinct name', names.size === schools.length, `${names.size}/${schools.length}`)
check('each school has a distinct api_url', apis.size === schools.length, `${apis.size}/${schools.length}`)
check('each school has a distinct primary colour', colors.size === schools.length, `${colors.size}/${schools.length}`)
check('each school has a distinct tagline', taglines.size === schools.length, `${taglines.size}/${schools.length}`)

// features must be per-school data, not one global constant
const featureShapes = uniq((s) => JSON.stringify(s.features ?? {}))
check('features are per-school (not a single global map)', featureShapes.size > 1, `variants=${featureShapes.size}`)

// order independence: resolving the same batch in reverse yields the same payloads
let mismatches = 0
for (const { code, r } of [...resolved].reverse()) {
  const again = await resolveSchool(code)
  if (JSON.stringify(again.school) !== JSON.stringify(r.school)) mismatches += 1
}
check('resolution is deterministic (reverse-order re-run matches)', mismatches === 0, `mismatches=${mismatches}`)

// licence lock via resolve + app's own school-lock rule
const lockedRes = await resolveSchool(LOCKED_CODE)
const lockedSchool = lockedRes.school
check(`${LOCKED_CODE} still resolves (so the app can show the lock screen)`, lockedRes.found === true && !!lockedSchool)
check(
  `${LOCKED_CODE} is reported suspended + locked to the app`,
  !!lockedSchool && lockedSchool.license_status === 'suspended' && isSchoolLocked(lockedSchool) === true,
  `status=${lockedSchool?.license_status} locked=${lockedSchool?.locked} message=${JSON.stringify(schoolLockMessage(lockedSchool))}`,
)
check('lock carries an operator message', !!schoolLockMessage(lockedSchool))

const unlocked = schools.find((s) => s.license_status === 'active')
check(
  'an active-licence school is not locked and has no lock message',
  !!unlocked && !isSchoolLocked(unlocked) && schoolLockMessage(unlocked) === null,
  `school=${unlocked?.name} status=${unlocked?.license_status}`,
)

const inactiveRes = await resolveSchool(INACTIVE_CODE)
check(
  `inactive customer ${INACTIVE_CODE} does not resolve`,
  inactiveRes.found === false && inactiveRes.kind === 'not_found',
  `kind=${inactiveRes.kind}`,
)

// case-insensitive lookup (parents type codes in any case)
const lower = codes.length ? await resolveSchool(codes[0].toLowerCase()) : { found: false }
check('lower-case code resolves to the same school', codes.length > 0 && lower.found === true && lower.school?.name === resolved[0].r.school?.name)

// local-server preference for a school that carries a local_url
const localRes = await resolveSchool(LOCAL_SCHOOL)
const localSchool = localRes.school
const picked = localSchool ? await pickBaseUrl(localSchool) : ''
check(
  `${LOCAL_SCHOOL} local_url is preferred when reachable`,
  picked === LOCAL_SCHOOL_URL,
  `picked=${picked} local=${localSchool?.local_url ?? '(none)'}`,
)

console.log(`\nresolved ${codes.length} schools in ${elapsed} ms (${(elapsed / Math.max(1, codes.length)).toFixed(1)} ms/school)`)
await finish('audit-20-schools')
