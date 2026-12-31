import { kvGet, kvSet, kvDelete } from "./kv"

const SCHOOL_KEY = "zenova.schoolUrl"
const TOKEN_KEY = "zenova.accessToken"
const REFRESH_KEY = "zenova.refreshToken"
const BRANDING_KEY = "zenova.schoolBranding"
const FEED_CACHE_KEY = "zenova.partnerFeedCache"
const LOCAL_URL_PREFIX = "zenova.localUrl."
const CC_URL_KEY = "zenova.controlCenterUrl"
const SESSION_KEY = "zenova.session.v2"

export interface SessionScope {
  schoolUrl: string
  userId: string
  roleName: string | null
}

interface StoredSession {
  accessToken: string | null
  refreshToken: string | null
  scope: SessionScope | null
}

export interface SessionSnapshot extends StoredSession {
  schoolUrl: string
  generation: number
}

let generation = 0
let sessionWrites: Promise<unknown> = Promise.resolve()

export function normalizeSchoolUrl(url: string): string {
  const parsed = new URL(url.trim())
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error("Invalid school URL")
  }
  return parsed.toString().replace(/\/+$/, "")
}

export function getSessionGeneration(): number {
  return generation
}

function serializeSession<T>(action: () => Promise<T>): Promise<T> {
  const result = sessionWrites.then(action)
  sessionWrites = result.catch(() => {})
  return result
}

async function readSession(): Promise<StoredSession> {
  const raw = await kvGet(SESSION_KEY)
  if (raw) return JSON.parse(raw) as StoredSession
  return { accessToken: await kvGet(TOKEN_KEY), refreshToken: await kvGet(REFRESH_KEY), scope: null }
}

export async function getSessionSnapshot(baseUrl?: string): Promise<SessionSnapshot | null> {
  const currentGeneration = generation
  await sessionWrites
  const session = await readSession()
  const school = await getStoredSchoolUrl()
  if (!session.accessToken || !school || currentGeneration !== generation) return null
  const schoolUrl = normalizeSchoolUrl(school)
  if (baseUrl && normalizeSchoolUrl(baseUrl) !== schoolUrl) return null
  if (session.scope && normalizeSchoolUrl(session.scope.schoolUrl) !== schoolUrl) return null
  return { ...session, schoolUrl, generation: currentGeneration }
}

export async function isSessionCurrent(snapshot: SessionSnapshot): Promise<boolean> {
  const current = await getSessionSnapshot(snapshot.schoolUrl)
  return !!current && current.generation === snapshot.generation && current.scope?.userId === snapshot.scope?.userId
}

export function scopedStorageKey(key: string, snapshot: SessionSnapshot): string {
  if (!snapshot.scope?.userId) throw new Error("Account identity is unavailable. Sign in online first.")
  const encode = (value: string) => Array.from(value).map((char) => char.codePointAt(0)!.toString(16).padStart(6, "0")).join("")
  return `zenova.scoped.v2.${encode(snapshot.schoolUrl)}.${encode(snapshot.scope.userId)}.${encode(key)}`
}

export async function getStoredControlCenterUrl(): Promise<string | null> {
  return kvGet(CC_URL_KEY)
}

export async function setStoredControlCenterUrl(url: string): Promise<void> {
  const trimmed = (url ?? "").trim().replace(/\/+$/, "")
  if (!trimmed) {
    await kvDelete(CC_URL_KEY)
    return
  }
  await kvSet(CC_URL_KEY, trimmed)
}

export async function getStoredSchoolUrl(): Promise<string | null> {
  return kvGet(SCHOOL_KEY)
}

export async function setStoredSchoolUrl(url: string): Promise<void> {
  const normalized = normalizeSchoolUrl(url)
  if (await getStoredSchoolUrl() !== normalized) await clearStoredSession()
  await kvSet(SCHOOL_KEY, normalized)
}

export async function clearStoredSchoolUrl(): Promise<void> {
  await clearStoredSession()
  await kvDelete(SCHOOL_KEY)
}

function localUrlKey(schoolCode: string): string {
  return `${LOCAL_URL_PREFIX}${schoolCode.toLowerCase()}`
}

export async function setStoredLocalUrl(schoolCode: string, localUrl: string): Promise<void> {
  const trimmed = (localUrl ?? "").trim().replace(/\/+$/, "")
  const key = localUrlKey(schoolCode)
  if (!trimmed) {
    await kvDelete(key)
    return
  }
  await kvSet(key, trimmed)
}

export async function getStoredLocalUrl(schoolCode: string): Promise<string | null> {
  return kvGet(localUrlKey(schoolCode))
}

export async function clearStoredLocalUrl(schoolCode: string): Promise<void> {
  await kvDelete(localUrlKey(schoolCode))
}

export async function getStoredToken(): Promise<string | null> {
  await sessionWrites
  return (await readSession()).accessToken
}

export async function getStoredRefreshToken(): Promise<string | null> {
  await sessionWrites
  return (await readSession()).refreshToken
}

export async function setStoredSession(
  accessToken: string,
  refreshToken: string | null,
  scope: SessionScope | null = null,
  expectedGeneration?: number,
): Promise<void> {
  if (expectedGeneration !== undefined && expectedGeneration !== generation) throw new Error("Session changed")
  const nextGeneration = ++generation
  await serializeSession(async () => {
    if (nextGeneration !== generation) throw new Error("Session changed")
    await kvSet(SESSION_KEY, JSON.stringify({ accessToken, refreshToken, scope }))
    await kvDelete(TOKEN_KEY)
    await kvDelete(REFRESH_KEY)
  })
}

export async function rotateStoredSession(snapshot: SessionSnapshot, accessToken: string, refreshToken: string | null): Promise<boolean> {
  return serializeSession(async () => {
    if (snapshot.generation !== generation) return false
    const current = await readSession()
    if (current.refreshToken !== snapshot.refreshToken) return false
    await kvSet(SESSION_KEY, JSON.stringify({ ...current, accessToken, refreshToken }))
    return snapshot.generation === generation
  })
}

export async function bindStoredIdentity(snapshot: SessionSnapshot, userId: string, roleName: string | null): Promise<boolean> {
  return serializeSession(async () => {
    if (snapshot.generation !== generation || !userId) return false
    const current = await readSession()
    if (current.scope && current.scope.userId !== userId) return false
    await kvSet(SESSION_KEY, JSON.stringify({ ...current, scope: { schoolUrl: snapshot.schoolUrl, userId, roleName } }))
    return snapshot.generation === generation
  })
}

export async function clearStoredSession(): Promise<void> {
  ++generation
  await serializeSession(async () => {
    await kvSet(SESSION_KEY, JSON.stringify({ accessToken: null, refreshToken: null, scope: null }))
    await kvDelete(TOKEN_KEY)
    await kvDelete(REFRESH_KEY)
  })
}

export async function setStoredSchoolBranding(branding: unknown): Promise<void> {
  if (branding == null) {
    await kvDelete(BRANDING_KEY)
    return
  }
  await kvSet(BRANDING_KEY, JSON.stringify(branding))
}

export async function getStoredSchoolBranding<T>(): Promise<T | null> {
  try {
    const raw = await kvGet(BRANDING_KEY)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

interface FeedCache<T> {
  savedAt: number
  data: T
}

export async function readCachedFeed<T>(key: string): Promise<T | null> {
  try {
    const raw = await kvGet(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as FeedCache<T>
    return parsed.data
  } catch {
    return null
  }
}

export async function readCachedFeedEntry<T>(key: string): Promise<{ savedAt: number; data: T } | null> {
  try {
    const raw = await kvGet(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as FeedCache<T>
    return { savedAt: parsed.savedAt, data: parsed.data }
  } catch {
    return null
  }
}

export async function writeCachedFeed<T>(key: string, data: T): Promise<void> {
  const entry: FeedCache<T> = { savedAt: Date.now(), data }
  await kvSet(key, JSON.stringify(entry))
}

export async function readAccountCache<T>(key: string, snapshot: SessionSnapshot): Promise<FeedCache<T> | null> {
  if (!snapshot.scope || !await isSessionCurrent(snapshot)) return null
  const entry = await readCachedFeedEntry<T>(scopedStorageKey(key, snapshot))
  return await isSessionCurrent(snapshot) ? entry : null
}

export async function writeAccountCache<T>(key: string, data: T, snapshot: SessionSnapshot): Promise<void> {
  if (!snapshot.scope || !await isSessionCurrent(snapshot)) return
  await writeCachedFeed(scopedStorageKey(key, snapshot), data)
}

export const PARTNER_FEED_CACHE = `${FEED_CACHE_KEY}.partners`

const DATA_SAVER_KEY = "zenova.pref.dataSaver"

/** Data saver: no images, no partner rotation, fewer automatic refreshes. */
export async function getDataSaver(): Promise<boolean> {
  try {
    return (await kvGet(DATA_SAVER_KEY)) === "1"
  } catch {
    return false
  }
}

export async function setDataSaver(enabled: boolean): Promise<void> {
  try {
    await kvSet(DATA_SAVER_KEY, enabled ? "1" : "0")
  } catch {
    // A preference that cannot be stored must not break the screen.
  }
}
