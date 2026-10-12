import { kvGet, kvSet, kvDelete } from "./kv"
import { submitAttendance, type AttendanceBulkItem } from "./teacher"
import { SessionExpiredError } from "./api"
import { getSessionSnapshot, isSessionCurrent, scopedStorageKey, type SessionSnapshot } from "./storage"
import { earliestReadyAt, isReadyToSend } from "./queueBackoff"

const QUEUE_KEY = "zenova.pending.attendance"
let mutations: Promise<unknown> = Promise.resolve()
const drains = new Map<string, Promise<QueueStatus>>()

export interface PendingAttendance {
  id: string
  baseUrl: string
  records: AttendanceBulkItem[]
  queuedAt: number
  attempts: number
  /** When the last attempt was made, for the retry backoff window. */
  lastAttemptAt?: number | null
}

export interface QueueStatus {
  pending: number
  lastSyncAt: number | null
  error: string
  /** When the next queued item becomes eligible to retry (null = nothing waiting). */
  nextAttemptAt?: number | null
}

function mutate<T>(action: () => Promise<T>): Promise<T> {
  const result = mutations.then(action)
  mutations = result.catch(() => {})
  return result
}

async function requireSession(baseUrl?: string): Promise<SessionSnapshot> {
  const snapshot = await getSessionSnapshot(baseUrl)
  if (!snapshot?.scope) throw new SessionExpiredError()
  return snapshot
}

async function readQueue(key: string): Promise<PendingAttendance[]> {
  const raw = await kvGet(key)
  if (!raw) return []
  const queue = JSON.parse(raw) as PendingAttendance[]
  if (!Array.isArray(queue)) throw new Error("Stored attendance queue is invalid")
  return queue
}

async function saveQueue(key: string, queue: PendingAttendance[]): Promise<void> {
  if (queue.length === 0) await kvDelete(key)
  else await kvSet(key, JSON.stringify(queue))
}

export async function getPendingAttendance(): Promise<PendingAttendance[]> {
  const snapshot = await getSessionSnapshot()
  if (!snapshot?.scope) return []
  await mutations
  const queue = await readQueue(scopedStorageKey(QUEUE_KEY, snapshot))
  return await isSessionCurrent(snapshot) ? queue : []
}

export async function enqueueAttendance(
  baseUrl: string,
  records: AttendanceBulkItem[],
  expected?: SessionSnapshot,
): Promise<PendingAttendance> {
  const snapshot = expected ?? await requireSession(baseUrl)
  const key = scopedStorageKey(QUEUE_KEY, snapshot)
  return mutate(async () => {
    if (!await isSessionCurrent(snapshot)) throw new SessionExpiredError()
    const existing = await readQueue(key)
    const op: PendingAttendance = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      baseUrl: snapshot.schoolUrl,
      records,
      queuedAt: Date.now(),
      attempts: 0,
      lastAttemptAt: null,
    }
    await saveQueue(key, [...existing, op])
    return op
  })
}

export async function drainAttendanceQueue(baseUrl: string): Promise<QueueStatus> {
  const snapshot = await requireSession(baseUrl)
  const key = scopedStorageKey(QUEUE_KEY, snapshot)
  const active = drains.get(key)
  if (active) return active
  const drain = replay(key, snapshot).finally(() => { drains.delete(key) })
  drains.set(key, drain)
  return drain
}

async function replay(key: string, snapshot: SessionSnapshot): Promise<QueueStatus> {
  await mutations
  const ops = await readQueue(key)
  let lastError = ""
  let skippedForBackoff = false
  for (const op of ops) {
    if (!await isSessionCurrent(snapshot)) throw new SessionExpiredError()
    // Respect the retry window so a flaky connection is not hammered; other
    // ready items still get their chance (a failed one must not block them).
    if (!isReadyToSend(op)) {
      skippedForBackoff = true
      continue
    }
    let remove = false
    try {
      const result = await submitAttendance(snapshot.schoolUrl, op.records, op.id, snapshot)
      if (result.errors?.length) lastError = `Some marks were skipped: ${result.errors[0].reason}`
      remove = true
    } catch (err) {
      if (err instanceof SessionExpiredError) throw err
      const status = err && typeof err === "object" && "status" in err ? (err as { status?: number }).status : undefined
      // A permanent refusal (bad payload, out of window, no permission) will
      // never succeed — drop it and say so. 408/429 and 5xx are transient.
      remove = status !== undefined && status >= 400 && status < 500 && status !== 408 && status !== 429
      lastError = err instanceof Error ? err.message : "Waiting for connection"
    }
    await mutate(async () => {
      const current = await readQueue(key)
      await saveQueue(
        key,
        remove
          ? current.filter((item) => item.id !== op.id)
          : current.map((item) =>
              item.id === op.id
                ? { ...item, attempts: item.attempts + 1, lastAttemptAt: Date.now() }
                : item,
            ),
      )
    })
  }
  if (!await isSessionCurrent(snapshot)) throw new SessionExpiredError()
  const remaining = await readQueue(key)
  return {
    pending: remaining.length,
    lastSyncAt: Date.now(),
    error: lastError || (skippedForBackoff ? "Waiting to retry" : ""),
    nextAttemptAt: earliestReadyAt(remaining),
  }
}

export async function clearPendingAttendance(): Promise<void> {
  const snapshot = await requireSession()
  await mutate(async () => {
    if (!await isSessionCurrent(snapshot)) throw new SessionExpiredError()
    await saveQueue(scopedStorageKey(QUEUE_KEY, snapshot), [])
  })
}
