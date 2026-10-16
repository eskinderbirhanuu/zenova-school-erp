import { AccessibilityInfo } from "react-native"
import { useEffect, useState } from "react"

/**
 * Honour the OS "reduce motion" setting (WCAG 2.2 §2.3.3 Animation from
 * Interactions). Screens use this to skip entry animations and cross-fades
 * instead of animating regardless.
 *
 * Defaults to `false` so the first frame is never blocked on an async query.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    let cancelled = false
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (!cancelled) setReduced(Boolean(enabled))
      })
      .catch(() => {
        // Preference unavailable on this platform — animating is the safe default.
      })

    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (enabled) => {
      setReduced(Boolean(enabled))
    })

    return () => {
      cancelled = true
      subscription?.remove?.()
    }
  }, [])

  return reduced
}
