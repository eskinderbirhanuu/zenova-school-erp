/**
 * Push notification response listener (notification deep links).
 *
 * Regression guard: `expo-notifications` returns an `EventSubscription` object
 * (`subscription.remove()`), not a callable function. The root App effect used
 * to run `unsub()` in its cleanup, so leaving Home for any portal threw
 * `TypeError: unsub is not a function` and blanked the app.
 */
import { afterEach, test } from "node:test"
import assert from "node:assert/strict"

import { installRuntimeRequire } from "../../scripts/test/react-harness.ts"
import { subscribeNotificationResponses } from "./notificationResponses.ts"

let restoreRequire: () => void = () => {}

afterEach(() => {
  restoreRequire()
  restoreRequire = () => {}
})

test("cleanup calls subscription.remove() instead of calling the subscription", () => {
  let removed = 0
  let registered: ((response: unknown) => void) | null = null
  restoreRequire = installRuntimeRequire({
    "expo-notifications": {
      addNotificationResponseReceivedListener(listener: (response: unknown) => void) {
        registered = listener
        return { remove: () => { removed += 1 } }
      },
    },
  })

  const unsubscribe = subscribeNotificationResponses(() => {})
  assert.equal(typeof registered, "function", "the native listener is registered")
  assert.equal(typeof unsubscribe, "function", "subscribing returns a cleanup function")

  assert.doesNotThrow(() => unsubscribe())
  assert.equal(removed, 1, "the subscription is removed exactly once")
})

test("a notification tap forwards its type to the handler", () => {
  const listeners: Array<(response: unknown) => void> = []
  restoreRequire = installRuntimeRequire({
    "expo-notifications": {
      addNotificationResponseReceivedListener(listener: (response: unknown) => void) {
        listeners.push(listener)
        return { remove: () => {} }
      },
    },
  })
  const seen: string[] = []
  const unsubscribe = subscribeNotificationResponses((type) => seen.push(type))

  assert.equal(listeners.length, 1, "one listener is registered")
  listeners[0]({ notification: { request: { content: { data: { type: "invoice_created" } } } } })
  listeners[0]({ notification: { request: { content: { data: {} } } } })
  listeners[0]({ notification: { request: { content: {} } } })

  assert.deepEqual(seen, ["invoice_created", "", ""])
  assert.doesNotThrow(() => unsubscribe())
})

test("missing expo-notifications and empty subscriptions are safe no-ops", () => {
  restoreRequire = installRuntimeRequire({})
  const first = subscribeNotificationResponses(() => {})
  assert.doesNotThrow(() => first())

  restoreRequire()
  restoreRequire = installRuntimeRequire({
    "expo-notifications": { addNotificationResponseReceivedListener: () => undefined },
  })
  const second = subscribeNotificationResponses(() => {})
  assert.doesNotThrow(() => second())

  restoreRequire()
  restoreRequire = installRuntimeRequire({
    "expo-notifications": { addNotificationResponseReceivedListener: () => ({ remove: "not-a-function" }) },
  })
  const third = subscribeNotificationResponses(() => {})
  assert.doesNotThrow(() => third())
})
