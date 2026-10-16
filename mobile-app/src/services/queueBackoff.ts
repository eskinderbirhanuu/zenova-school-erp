/**
 * Retry policy for the offline attendance queue.
 *
 * Rules (pure so they can be unit-tested):
 *  - the first send is immediate;
 *  - afterwards the delay doubles per attempt, capped at 15 minutes so a
 *    teacher's queued attendance keeps retrying all day without hammering the
 *    server on a flaky connection;
 *  - work is NEVER discarded for being old — a teacher's attendance record must
 *    not disappear. Only a permanent 4xx (except 408/429) removes an item, and
 *    that decision lives in the queue itself.
 */

export const BASE_BACKOFF_MS = 5_000
export const MAX_BACKOFF_MS = 15 * 60 * 1000

/**
 * Delay before the next attempt, given how many attempts already failed.
 * attempts=0 -> 0 (send now), 1 -> 5s, 2 -> 10s, 3 -> 20s ... capped at 15 min.
 */
export function backoffDelayMs(attempts: number): number {
  const safe = Number.isFinite(attempts) ? Math.max(0, Math.floor(attempts)) : 0
  if (safe === 0) return 0
  return Math.min(BASE_BACKOFF_MS * Math.pow(2, safe - 1), MAX_BACKOFF_MS)
}

export interface Retryable {
  queuedAt: number
  attempts: number
  lastAttemptAt?: number | null
}

/** Timestamp at which this item may be tried again. */
export function nextAttemptAt(op: Retryable): number {
  const base = op.lastAttemptAt ?? op.queuedAt
  return base + backoffDelayMs(op.attempts)
}

export function isReadyToSend(op: Retryable, now: number = Date.now()): boolean {
  return now >= nextAttemptAt(op)
}

/** Earliest time any of these items becomes sendable (null when none wait). */
export function earliestReadyAt(ops: Retryable[], now: number = Date.now()): number | null {
  const waiting = ops.map(nextAttemptAt).filter((at) => at > now)
  return waiting.length > 0 ? Math.min(...waiting) : null
}
