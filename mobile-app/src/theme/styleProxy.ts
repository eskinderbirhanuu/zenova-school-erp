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
 * Proxy a light stylesheet so reads resolve against the active scheme, applying
 * `overlay` to object styles when one is supplied. Non-style properties (symbols,
 * `then`, …) fall through to the light target untouched so nothing about the
 * object's shape surprises React Native.
 */
export function createStyleProxy<L extends object, D extends object>(
  isDark: () => boolean,
  light: L,
  dark: D,
  overlay?: StyleOverlay,
): L {
  const cache = new WeakMap<object, unknown>()
  return new Proxy(light, {
    get(target, prop, receiver) {
      if (typeof prop !== "string") return Reflect.get(target, prop, receiver)
      const source = (isDark() ? dark : light) as Record<string, unknown>
      const resolved = source[prop]
      if (!overlay) return resolved
      if (!resolved || typeof resolved !== "object") return resolved
      const cached = cache.get(resolved as object)
      if (cached !== undefined) return cached
      const overlaid = overlay(resolved)
      cache.set(resolved as object, overlaid)
      return overlaid
    },
  }) as L
}
