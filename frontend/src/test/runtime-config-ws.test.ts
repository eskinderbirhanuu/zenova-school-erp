import { describe, it, expect } from "vitest"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"

// Regression guard for the 2026-12-27 review fix: `new WebSocket()` needs an
// absolute URL, so an origin-relative API base ("/api/v1", the production
// contract) must be resolved against window.location before the ws:// swap.
const source = readFileSync(
  resolve(__dirname, "../lib/runtime-config.ts"),
  "utf8",
)

describe("runtime-config getWsUrl", () => {
  it("absolutizes an origin-relative api base before switching to ws://", () => {
    const fn = source.slice(source.indexOf("export function getWsUrl"))
    expect(fn).toContain("window.location.origin")
    expect(fn).toMatch(/replace\(\/\^http\/, "ws"\)/)
  })
})
