import { test, afterEach } from "node:test"
import assert from "node:assert/strict"

import { login, refreshSession } from "./auth.ts"
import { getSessionSnapshot, setStoredSchoolUrl, setStoredSession } from "./storage.ts"

const SCHOOL = "https://school.test"
const realFetch = globalThis.fetch

type Init = { method?: string; headers?: Record<string, string>; body?: string }
type Call = { url: string; headers: Record<string, string> }

let calls: Call[] = []

function stubFetch(handler: (url: string) => Response): void {
  calls = []
  globalThis.fetch = (async (input: unknown, init?: Init) => {
    const url = String(input)
    calls.push({ url, headers: init?.headers ?? {} })
    return handler(url)
  }) as unknown as typeof fetch
}

afterEach(() => {
  globalThis.fetch = realFetch
  ;(globalThis as unknown as { __zenovaSecureStoreReset?: () => void }).__zenovaSecureStoreReset?.()
})

/** The school backend only puts tokens in the body for native clients. */
test("login identifies the app as a native client and reads the body tokens", async () => {
  stubFetch((url) => {
    if (url.endsWith("/api/v1/auth/login")) {
      return new Response(
        JSON.stringify({
          access_token: "body-access",
          refresh_token: "body-refresh",
          role_name: "PARENT",
        }),
        { status: 200 },
      )
    }
    return new Response(JSON.stringify({ id: "user-1", role_name: "PARENT" }), { status: 200 })
  })

  await setStoredSchoolUrl(SCHOOL)
  const result = await login(SCHOOL, "parent@school.test", "secret", false)

  assert.equal(calls[0].headers["X-Zenova-Client"], "native")
  assert.equal(result.accessToken, "body-access")
  assert.equal(result.refreshToken, "body-refresh")
  const snapshot = await getSessionSnapshot(SCHOOL)
  assert.equal(snapshot?.accessToken, "body-access")
})

test("the Set-Cookie header still works for clients that only get cookies", async () => {
  stubFetch((url) => {
    if (url.endsWith("/api/v1/auth/login")) {
      return new Response(JSON.stringify({ role_name: "TEACHER" }), {
        status: 200,
        headers: { "set-cookie": "access_token=cookie-access; Path=/, refresh_token=cookie-refresh; Path=/" },
      })
    }
    return new Response(JSON.stringify({ id: "user-2", role_name: "TEACHER" }), { status: 200 })
  })

  await setStoredSchoolUrl(SCHOOL)
  const result = await login(SCHOOL, "teacher@school.test", "secret", false)

  assert.equal(result.accessToken, "cookie-access")
  assert.equal(result.refreshToken, "cookie-refresh")
})

test("refresh takes the rotated token from the native response body", async () => {
  await setStoredSchoolUrl(SCHOOL)
  await setStoredSession("access-old", "refresh-old", {
    schoolUrl: SCHOOL,
    userId: "user-1",
    roleName: "PARENT",
  })

  stubFetch((url) => {
    if (url.endsWith("/api/v1/auth/refresh")) {
      return new Response(
        JSON.stringify({ access_token: "access-new", refresh_token: "refresh-new" }),
        { status: 200 },
      )
    }
    return new Response(JSON.stringify({ detail: "not found" }), { status: 404 })
  })

  const token = await refreshSession(SCHOOL)

  assert.equal(calls[0].headers["X-Zenova-Client"], "native")
  assert.equal(token, "access-new")
  const snapshot = await getSessionSnapshot(SCHOOL)
  assert.equal(snapshot?.refreshToken, "refresh-new")
})
