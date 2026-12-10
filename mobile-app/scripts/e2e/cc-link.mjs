// Control Center link E2E for the APU.
//
// Exercises the APP'S OWN modules against a running Control Center:
//   src/services/config.ts   → fetchRemoteConfig()
//   src/services/resolve.ts  → resolveSchool(), probeLocalEndpoint(), pickBaseUrl()
// Node 24 strips TypeScript types, so the app modules are imported directly —
// the URLs, payloads and error semantics under test are the shipped ones, not
// a re-implementation of them.
//
// Usage: node scripts/e2e/cc-link.mjs   (npm run test:e2e:cc)
//   E2E_CC_URL       (http://localhost:8001)  Control Center base URL
//   E2E_SCHOOL_CODE  (e2etest)                customer whose local_url points at the school
//   E2E_LOCAL_SCHOOL (http://localhost:8000)  the school the customer's local_url should be
import process from 'node:process'
import { readFileSync } from 'node:fs'
import { register } from 'node:module'
import { check, finish } from './helpers.mjs'

// The app's sources use Metro-style extensionless imports; teach Node the same
// resolution before loading them (see ts-hooks.mjs).
register('./ts-hooks.mjs', import.meta.url)

const CC = (process.env.E2E_CC_URL ?? 'http://localhost:8001').replace(/\/+$/, '')
const SCHOOL_CODE = process.env.E2E_SCHOOL_CODE ?? 'e2etest'
const LOCAL_SCHOOL = (process.env.E2E_LOCAL_SCHOOL ?? 'http://localhost:8000').replace(/\/+$/, '')

process.env.EXPO_PUBLIC_CONTROL_CENTER_URL = CC // what the app reads at runtime

const { fetchRemoteConfig } = await import(new URL('../../src/services/config.ts', import.meta.url).href)
const { resolveSchool, probeLocalEndpoint, pickBaseUrl } = await import(
  new URL('../../src/services/resolve.ts', import.meta.url).href
)

const j = async (r) => r.json().catch(() => ({}))
console.log(`CC: ${CC}   school code: ${SCHOOL_CODE}   local school: ${LOCAL_SCHOOL}\n`)

// ── 1) Control Center reachable: /public/config ─────────────────────────────
const cfgRes = await fetch(`${CC}/api/v1/public/config`)
const cfg = await j(cfgRes)
check('CC GET /api/v1/public/config 200', cfgRes.status === 200, `status=${cfgRes.status}`)

// the served config must match the file the operator edits
let fileCfg = null
try {
  fileCfg = JSON.parse(
    readFileSync(new URL('../../../control-center/backend/app/remote_config.json', import.meta.url), 'utf8'),
  )
} catch {
  /* reported by the check below */
}
check('operator remote_config.json readable', !!fileCfg)
if (fileCfg) {
  check(
    'CC serves exactly remote_config.json',
    fileCfg.minimum_version === cfg.minimum_version &&
      fileCfg.recommended_version === cfg.recommended_version &&
      fileCfg.maintenance_mode === cfg.maintenance_mode,
    `file=${fileCfg.minimum_version}/${fileCfg.recommended_version}/${fileCfg.maintenance_mode} served=${cfg.minimum_version}/${cfg.recommended_version}/${cfg.maintenance_mode}`,
  )
}

// ── 2) the app's fetchRemoteConfig() returns the SERVED payload ─────────────
const appCfg = await fetchRemoteConfig()
check(
  'app fetchRemoteConfig() == CC payload',
  appCfg.minimum_version === cfg.minimum_version &&
    appCfg.recommended_version === cfg.recommended_version &&
    appCfg.maintenance_mode === cfg.maintenance_mode &&
    appCfg.message === (cfg.message ?? ''),
  `app=${JSON.stringify(appCfg)}`,
)
// FALLBACK_CONFIG carries no features — non-empty features prove the CC answered
check(
  'app config came from the CC, not the built-in fallback',
  Object.keys(appCfg.features ?? {}).length > 0 &&
    JSON.stringify(appCfg.features) === JSON.stringify(cfg.features ?? {}),
  `features=${JSON.stringify(appCfg.features)} fallback_features={}`,
)

// ── 3) schools feed, then resolve every listed school ──────────────────────
const feedRes = await fetch(`${CC}/api/v1/public/schools`)
const feed = await j(feedRes)
const listed = Array.isArray(feed.schools) ? feed.schools : []
check('CC GET /api/v1/public/schools 200 + non-empty list', feedRes.status === 200 && listed.length > 0, `n=${listed.length}`)

const notResolving = []
for (const s of listed) {
  const r = await resolveSchool(s.code)
  if (!(r.found && r.kind === 'found')) notResolving.push(s.code)
}
check(
  `every listed school resolves (${listed.length - notResolving.length}/${listed.length})`,
  notResolving.length === 0 && listed.length > 0,
  notResolving.length ? `not resolving: ${notResolving.join(', ')}` : 'all found',
)

// ── 4) the payload the app receives for one school ─────────────────────────
const r1 = await resolveSchool(SCHOOL_CODE)
const s1 = r1.school ?? {}
check(`resolveSchool('${SCHOOL_CODE}') → found`, r1.found === true && r1.kind === 'found', `kind=${r1.kind} name=${s1.name}`)
check(
  'payload carries api_url + branding + features',
  !!s1.api_url && !!s1.branding && typeof s1.features === 'object',
  `api_url=${s1.api_url} local_url=${s1.local_url} colors=${s1.branding?.primary_color}`,
)
check('school is not locked', s1.locked !== true, `locked=${s1.locked} license_status=${s1.license_status}`)

// ── 5) negative paths: not-found vs transport vs config ────────────────────
const r2 = await resolveSchool('NOPE-DOES-NOT-EXIST-9Z')
check('unknown code → not_found (authoritative)', r2.found === false && r2.kind === 'not_found', `kind=${r2.kind} error=${r2.error}`)

const r3 = await resolveSchool('   ')
check('blank code → invalid', r3.found === false && r3.kind === 'invalid', `kind=${r3.kind} error=${r3.error}`)

process.env.EXPO_PUBLIC_CONTROL_CENTER_URL = 'http://127.0.0.1:59999'
const r4 = await resolveSchool(SCHOOL_CODE)
check('unreachable CC → network, never "not found"', r4.found === false && r4.kind === 'network', `kind=${r4.kind} error=${r4.error}`)

process.env.EXPO_PUBLIC_CONTROL_CENTER_URL = ''
const r5 = await resolveSchool(SCHOOL_CODE)
check('no CC configured → config', r5.found === false && r5.kind === 'config', `kind=${r5.kind} error=${r5.error}`)
process.env.EXPO_PUBLIC_CONTROL_CENTER_URL = CC

// ── 6) Control Center → school handoff ─────────────────────────────────────
// The CC tells the app where the school lives; the app must probe before use.
check('CC carries the school local_url', !!s1.local_url, `local_url=${s1.local_url}`)
const probed = await probeLocalEndpoint(s1.local_url ?? '')
check('school behind local_url answers /api/v1/health/live', probed === LOCAL_SCHOOL, `probed=${probed}`)

const base = await pickBaseUrl({ api_url: s1.api_url, local_url: s1.local_url })
check('pickBaseUrl prefers the reachable local url', base === LOCAL_SCHOOL, `base=${base} api_url=${s1.api_url}`)

const deadLocal = await pickBaseUrl({ api_url: s1.api_url, local_url: 'http://127.0.0.1:59998' })
check(
  'unreachable local url falls back to the cloud api_url',
  deadLocal === String(s1.api_url).replace(/\/+$/, ''),
  `base=${deadLocal}`,
)

const health = await fetch(`${base}/api/v1/health/live`)
check('school health via the resolved base 200', health.status === 200, `status=${health.status} url=${base}/api/v1/health/live`)

await finish('cc-link')
