// Regression test for the merge regression in frontend/src/lib/runtime-config.ts.
// The integration branch kept a getWsUrl() that returned a relative URL for the
// default same-origin API base ("/api/v1"), and `new WebSocket("/api/v1/...")`
// throws a SyntaxError in every browser, killing the notification bell and the
// NFC scan monitor. The absolute ws:// URL from the round3 line must come back.
import { describe, expect, it, vi, afterEach } from "vitest"
import { getApiUrl, getWsUrl } from "@/lib/runtime-config"

afterEach(() => {
  vi.unstubAllGlobals()
  delete (window as unknown as { __RUNTIME_CONFIG__?: unknown }).__RUNTIME_CONFIG__
})

describe("runtime-config getWsUrl", () => {
  it("defaults the API URL to a same-origin relative path", () => {
    expect(getApiUrl()).toBe("/api/v1")
  })

  it("absolutizes a relative API base against the page origin", () => {
    expect(getWsUrl("/api/v1")).toBe("ws://localhost:3000/api/v1")
  })

  it("produces a URL that the WebSocket constructor accepts", () => {
    const url = `${getWsUrl("/api/v1")}/ws/nfc-scans`
    expect(() => new URL(url)).not.toThrow()
    expect(new URL(url).protocol).toBe("ws:")
  })

  it("converts an absolute http base to ws", () => {
    expect(getWsUrl("http://school.test:8000/api/v1")).toBe("ws://school.test:8000/api/v1")
  })

  it("uses the runtime config URL when the server provides one", () => {
    ;(window as unknown as { __RUNTIME_CONFIG__?: unknown }).__RUNTIME_CONFIG__ = {
      API_URL: "/api/v1",
    }
    expect(() => new URL(getWsUrl())).not.toThrow()
  })
})
