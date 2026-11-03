/**
 * The lookup mechanism behind `createThemedStyles`.
 *
 * Splitting it out of `theme.tsx` (which imports React Native) means the exact
 * behaviour every screen depends on can be executed in a plain Node test:
 * scheme selection, the optional per-style overlay (the Ethiopic font) and its
 * memoisation.
 */

export type StyleOverlay = (style: unknown) => unknown

/**
 * A string that changes whenever the overlay's input does (active language,
 * font readiness, …). The memo is reset when it changes.
 */
export type StyleOverlayKey = () => string

/**
 * Proxy a light stylesheet so reads resolve against the active scheme, applying
 * `overlay` to object styles when one is supplied. Non-style properties (symbols,
 * `then`, …) fall through to the light target untouched so nothing about the
 * object's shape surprises React Native.
 *
 * `overlayKey` is what makes the overlay correct over time: a stylesheet is
 * declared once at module scope, so without a key the **first** read would pin
 * every style for the life of the process — the bundled Ethiopic font could
 * never appear after a late font load, and switching language would do nothing.
 * Supply a key that changes with the overlay's inputs; the memo is then reused
 * within a state and rebuilt when that state changes.
 */
export function createStyleProxy<L extends object, D extends object>(
  isDark: () => boolean,
  light: L,
  dark: D,
  overlay?: StyleOverlay,
  overlayKey?: StyleOverlayKey,
): L {
  let cache = new WeakMap<object, unknown>()
  let cacheKey: string | null = null

  return new Proxy(light, {
    get(target, prop, receiver) {
      if (typeof prop !== "string") return Reflect.get(target, prop, receiver)
      const source = (isDark() ? dark : light) as Record<string, unknown>
      const resolved = source[prop]
      if (!overlay) return resolved
      if (!resolved || typeof resolved !== "object") return resolved
      if (overlayKey) {
        const key = overlayKey()
        if (key !== cacheKey) {
          cache = new WeakMap<object, unknown>()
          cacheKey = key
        }
      }
      const cached = cache.get(resolved as object)
      if (cached !== undefined) return cached
      const overlaid = overlay(resolved)
      cache.set(resolved as object, overlaid)
      return overlaid
    },
  }) as L
}
