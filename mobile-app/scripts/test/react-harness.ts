/**
 * React renderer harness for the mobile unit suite.
 *
 * `node --test` cannot render a component by itself, so every React hook in
 * `src/` used to be unreachable from a unit test. This module gives a `.ts` test
 * (no JSX — type stripping cannot parse it) the two things it needs:
 *
 *   - `renderHook()` mounts a hook through `react-test-renderer` and exposes the
 *     latest return value plus `rerender`/`unmount`, all inside `act()` so
 *     effects run and state updates are flushed before the assertions.
 *   - `waitFor()` re-flushes until an async effect has settled, without a sleep
 *     long enough to hide a race.
 *
 * Stubs for the native edges these hooks touch live in `stubs/` and are wired
 * through `hooks.mjs` (React Native's `AccessibilityInfo`, `expo-font`'s
 * `useFonts`). Tests read and control them through the globalThis handles each
 * stub publishes, so a `.ts` test never imports a `.mjs` file.
 *
 * `render()` goes one step further and mounts a whole element tree, so a
 * `.tsx` screen can be asserted on: `json()` is the rendered host tree, `text()`
 * its visible copy, `findAll()` searches it. Screens are loaded by the `.tsx`
 * transpile hook in `hooks.mjs` and rendered against the host-component stubs in
 * `stubs/react-native.mjs`.
 *
 * `installRuntimeRequire()` covers the remaining case: Metro gives the app a
 * global `require`, Node ESM does not, and `push.ts` loads the optional
 * `expo-notifications` module that way. Without a shim that branch is
 * unreachable — not testable, just silently skipped.
 */
import { createElement, type ReactElement } from "react"
import {
  act,
  create,
  type ReactTestRenderer,
  type ReactTestRendererJSON,
} from "react-test-renderer"

// React's `act` requires this flag in a test environment; otherwise it warns on
// every update and does not flush synchronously.
;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

// `react-test-renderer` is a deprecated package, but it is still the only way to
// mount a hook with neither a DOM nor a native runtime, and React reprints the
// same notice on every render. Filter exactly that line so a genuine
// `console.error` from a component under test still reaches the output.
const DEPRECATION_NOTICE = "react-test-renderer is deprecated"
const consoleError = console.error
console.error = (...args: unknown[]): void => {
  if (typeof args[0] === "string" && args[0].includes(DEPRECATION_NOTICE)) return
  consoleError.apply(console, args)
}

export { act }

export interface HookHarness<T> {
  /** Latest value returned by the hook. Re-read after every awaited step. */
  result: { current: T }
  /** Re-render the probe, optionally with a different hook first. */
  rerender: (next?: () => T) => Promise<void>
  /** Unmount, so effect cleanups (subscriptions, cancellation) run. */
  unmount: () => Promise<void>
  renderer: ReactTestRenderer
}

/**
 * Mount a hook. The returned `result` is updated on every render, so assertions
 * read `harness.result.current` after awaiting `rerender()`/`waitFor()`.
 */
export async function renderHook<T>(hook: () => T): Promise<HookHarness<T>> {
  const result = { current: undefined as T }
  let current = hook

  const Probe = (): null => {
    result.current = current()
    return null
  }

  let renderer!: ReactTestRenderer
  await act(async () => {
    renderer = create(createElement(Probe))
  })

  return {
    result,
    renderer,
    async rerender(next?: () => T): Promise<void> {
      if (next) current = next
      await act(async () => {
        renderer.update(createElement(Probe))
      })
    },
    async unmount(): Promise<void> {
      await act(async () => {
        renderer.unmount()
      })
    },
  }
}

/**
 * Let queued microtasks and effects run, then check `predicate`. Polls rather
 * than sleeping a fixed time, so a fast machine stays fast and a slow one still
 * passes; the deadline keeps a genuine failure a failure instead of a hang.
 */
export async function waitFor(
  predicate: () => boolean,
  { timeoutMs = 2_000, intervalMs = 5, label = "condition" } = {},
): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (!predicate()) {
    if (Date.now() > deadline) {
      throw new Error(`waitFor timed out after ${timeoutMs}ms waiting for ${label}`)
    }
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, intervalMs))
    })
  }
}

export interface ScreenHarness {
  /** The rendered host tree (function components are inlined by the renderer). */
  json: () => ReactTestRendererJSON | ReactTestRendererJSON[] | null
  /**
   * Every visible string in the tree, whitespace-normalised: adjacent text nodes
   * are joined with a single space, so `Grade 5 • Mother` reads the way it does
   * on screen rather than `Grade 5  •  Mother`.
   */
  text: () => string
  /** All host nodes matching `predicate`, in document order. */
  findAll: (predicate: (node: ReactTestRendererJSON) => boolean) => ReactTestRendererJSON[]
  /** Re-render with a new element (new props) without unmounting. */
  update: (element: ReactElement) => Promise<void>
  unmount: () => Promise<void>
  renderer: ReactTestRenderer
}

function walkNodes(
  node: ReactTestRendererJSON | ReactTestRendererJSON[] | string | null,
  visit: (node: ReactTestRendererJSON) => void,
): void {
  if (node === null || typeof node === "string") return
  if (Array.isArray(node)) {
    for (const child of node) walkNodes(child, visit)
    return
  }
  visit(node)
  for (const child of node.children ?? []) walkNodes(child, visit)
}

/** Visible copy of a rendered tree, for `assert.match(tester.text(), …)`. */
export function textOf(node: ReactTestRendererJSON | ReactTestRendererJSON[] | null): string {
  if (!node) return ""
  if (Array.isArray(node)) return node.map(textOf).join(" ")
  const parts: string[] = []
  for (const child of node.children ?? []) {
    parts.push(typeof child === "string" ? child : textOf(child))
  }
  return parts.filter(Boolean).join(" ")
}

/**
 * Mount an element tree (a screen, a component) and expose its rendered output.
 * Wrap a screen in the providers it needs, e.g.
 * `render(<I18nProvider><AnnouncementsScreen … /></I18nProvider>)`.
 */
export async function render(element: ReactElement): Promise<ScreenHarness> {
  let renderer!: ReactTestRenderer
  await act(async () => {
    renderer = create(element)
  })

  const json = () => renderer.toJSON()

  return {
    renderer,
    json,
    text: () => textOf(json()).replace(/\s+/g, " ").trim(),
    findAll: (predicate) => {
      const matches: ReactTestRendererJSON[] = []
      walkNodes(json(), (node) => {
        if (predicate(node)) matches.push(node)
      })
      return matches
    },
    async update(next: ReactElement): Promise<void> {
      await act(async () => {
        renderer.update(next)
      })
    },
    async unmount(): Promise<void> {
      await act(async () => {
        renderer.unmount()
      })
    },
  }
}

/**
 * Press the control carrying `label` (every `TapPressable` sets one) and flush
 * whatever it triggers.
 */
export async function press(harness: ScreenHarness, label: string): Promise<void> {
  const [control] = harness.findAll((node) => node.props.accessibilityLabel === label)
  if (!control) throw new Error(`No control labelled "${label}" in the rendered screen`)
  await act(async () => {
    await control.props.onPress?.()
  })
}

/**
 * Install a fake for `require()` calls made by source under test.
 *
 * `modules` maps a literal id to its fake. `fallback` handles ids a test cannot
 * list exhaustively (bundled font/asset paths): returning `undefined` from it
 * still throws, so an unexpected native dependency fails the test loudly
 * instead of silently getting `undefined`. Returns a restore function (call it
 * in a `finally`).
 */
export function installRuntimeRequire(
  modules: Record<string, unknown>,
  fallback?: (id: string) => unknown,
): () => void {
  const holder = globalThis as unknown as { require?: unknown }
  const previous = holder.require
  holder.require = (id: string): unknown => {
    if (Object.prototype.hasOwnProperty.call(modules, id)) return modules[id]
    const resolved = fallback?.(id)
    if (resolved !== undefined) return resolved
    throw new Error(`Unexpected require("${id}") in a unit test — declare it in installRuntimeRequire().`)
  }
  return () => {
    holder.require = previous
  }
}
