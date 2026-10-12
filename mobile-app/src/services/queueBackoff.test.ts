import { test } from "node:test"
import assert from "node:assert/strict"

import {
  BASE_BACKOFF_MS,
  MAX_BACKOFF_MS,
  backoffDelayMs,
  earliestReadyAt,
  isReadyToSend,
  nextAttemptAt,
} from "./queueBackoff.ts"

test("the first attempt is immediate", () => {
  assert.equal(backoffDelayMs(0), 0)
})

test("the delay doubles per attempt", () => {
  assert.equal(backoffDelayMs(1), BASE_BACKOFF_MS)
  assert.equal(backoffDelayMs(2), BASE_BACKOFF_MS * 2)
  assert.equal(backoffDelayMs(3), BASE_BACKOFF_MS * 4)
})

test("the delay is capped so a queued mark keeps retrying all day", () => {
  assert.equal(backoffDelayMs(20), MAX_BACKOFF_MS)
  assert.equal(backoffDelayMs(1000), MAX_BACKOFF_MS)
})

test("negative or nonsense attempt counts are treated as the first attempt", () => {
  assert.equal(backoffDelayMs(-3), 0)
  assert.equal(backoffDelayMs(Number.NaN), 0)
  assert.equal(backoffDelayMs(1.7), BASE_BACKOFF_MS)
})

test("a fresh item is ready immediately", () => {
  const op = { queuedAt: 1_000, attempts: 0 }
  assert.equal(isReadyToSend(op, 1_000), true)
})

test("a failed item waits out its backoff window", () => {
  const op = { queuedAt: 1_000, attempts: 1, lastAttemptAt: 10_000 }
  assert.equal(nextAttemptAt(op), 10_000 + BASE_BACKOFF_MS)
  assert.equal(isReadyToSend(op, 10_000), false)
  assert.equal(isReadyToSend(op, 10_000 + BASE_BACKOFF_MS), true)
})

test("readiness falls back to queuedAt when there is no recorded attempt", () => {
  const op = { queuedAt: 5_000, attempts: 2, lastAttemptAt: null }
  assert.equal(nextAttemptAt(op), 5_000 + BASE_BACKOFF_MS * 2)
})

test("earliestReadyAt reports the soonest wake-up, or null when nothing waits", () => {
  const now = 100_000
  assert.equal(earliestReadyAt([{ queuedAt: now, attempts: 0 }], now), null)
  const soon = { queuedAt: 0, attempts: 1, lastAttemptAt: now }
  const later = { queuedAt: 0, attempts: 3, lastAttemptAt: now }
  assert.equal(
    earliestReadyAt([soon, later], now),
    now + BASE_BACKOFF_MS,
  )
})
