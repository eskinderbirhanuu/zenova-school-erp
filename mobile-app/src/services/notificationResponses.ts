/**
 * Subscribe to taps on push notifications (notification deep links, gap N3).
 *
 * `expo-notifications` returns an `EventSubscription` object whose cleanup is
 * `subscription.remove()` — it is NOT a callable function. Calling the return
 * value as a function (`unsub()`) throws `TypeError: unsub is not a function`
 * when React runs the effect cleanup (leaving Home for any portal, signing
 * out, changing school), which unmounts the whole app on every platform.
 *
 * Kept in its own module so the cleanup contract is unit-testable without
 * rendering the root App (which touches fonts, storage and the network).
 */
type Subscription = { remove?: () => void } | null | undefined

export function subscribeNotificationResponses(handler: (notificationType: string) => void): () => void {
  let subscription: Subscription = null
  try {
    const Notifications: typeof import("expo-notifications") = require("expo-notifications")
    subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const type = response?.notification?.request?.content?.data?.type
      handler(String(type ?? ""))
    })
  } catch {
    // Push listener is best-effort; ignore when expo-notifications is absent.
  }
  return () => {
    try {
      if (subscription && typeof subscription.remove === "function") subscription.remove()
    } catch {
      // Cleanup is best-effort too; a failing bridge must never break navigation.
    }
  }
}
