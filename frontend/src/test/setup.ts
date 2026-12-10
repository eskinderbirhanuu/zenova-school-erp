import "@testing-library/jest-dom"

// jsdom does not implement ResizeObserver, which recharts' ResponsiveContainer
// requires — without it, any chart widget test throws before rendering. A no-op
// observer is sufficient for render assertions: recharts falls back to its
// default dimensions when no resize callback ever fires.
if (typeof globalThis.ResizeObserver === "undefined") {
  class ResizeObserverStub {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
  globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver
}
