import { test, beforeEach, afterEach } from "node:test"
import assert from "node:assert/strict"

import {
  ApiError,
  SessionExpiredError,
  apiDelete,
  apiGet,
  apiPatch,
  apiPost,
  clearCsrfCache,
  getCsrfToken,
  logoutSession,
  validateSession,
} from "./api.ts"
import {
  clearStoredSession,
  getSessionSnapshot,
  setStoredSchoolUrl,
  setStoredSession,
  type SessionSnapshot,
} from "./storage.ts"

const SCHOOL = "https://school.test"
const realFetch = globalThis.fetch

type Init = { method?: string; headers?: Record<string, string>; body?: string; credentials?: string }
type Handler = (url: string, init?: Init) => Response | Promise<Response>
type Call = { url: string; method: string; headers: Record<string, string>; credentials?: string; body?: string }

let calls: Call[] = []

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status })
}

function resetStubs(): void {
  ;(globalThis as unknown as { __zenovaSecureStoreReset?: () => void }).__zenovaSecureStoreReset?.()
  clearCsrfCache()
}

function stubFetch(handler: Handler): void {
  calls = []
  globalThis.fetch = (async (input: unknown, init?: Init) => {
    const url = String(input)
    calls.push({
      url,
      method: init?.method ?? "GET",
      headers: init?.headers ?? {},
      credentials: init?.credentials,
      body: init?.body,
    })
    return handler(url, init)
  }) as unknown as typeof fetch
}

async function signIn(refreshToken: string | null = "refresh-1"): Promise<SessionSnapshot> {
  await setStoredSchoolUrl(SCHOOL)
  await setStoredSession("access-1", refreshToken, {
    schoolUrl: SCHOOL,
    userId: "user-1",
    roleName: "PARENT",
  })
  const snapshot = await getSessionSnapshot(SCHOOL)
  assert.ok(snapshot, "test setup must produce a live session")
  return snapshot
}

/** A refresh response carrying both rotated cookies, as the backend sends them. */
function refreshResponse(access = "access-2", refresh = "refresh-2"): Response {
  return new Response("{}", {
    status: 200,
    headers: { "set-cookie": `access_token=${access}; Path=/, refresh_token=${refresh}; Path=/` },
  })
}

beforeEach(resetStubs)

afterEach(() => {
  globalThis.fetch = realFetch
})

// ---------------------------------------------------------------------------
// apiGet
// ---------------------------------------------------------------------------

test("an authenticated read hits the versioned path with the bearer token", async () => {
  await signIn()
  stubFetch(() => json({ items: [1, 2] }))

  assert.deepEqual(await apiGet(SCHOOL, "/students"), { items: [1, 2] })
  assert.equal(calls[0].url, `${SCHOOL}/api/v1/students`)
  assert.equal(calls[0].headers.Authorization, "Bearer access-1")
})

test("a read without a session fails as an expired session, not a network error", async () => {
  await assert.rejects(() => apiGet(SCHOOL, "/students"), SessionExpiredError)
})

test("a failed read surfaces the HTTP status and the server's detail", async () => {
  await signIn()
  stubFetch(() => json({ detail: "nope", code: "ERR_X" }, 500))

  await assert.rejects(
    () => apiGet(SCHOOL, "/students"),
    (error: unknown) => {
      assert.ok(error instanceof ApiError)
      assert.equal(error.status, 500)
      assert.equal(error.code, "ERR_X")
      assert.equal(error.message, "nope")
      return true
    },
  )
})

test("a 401 refreshes the token once and replays the read", async () => {
  await signIn()
  let reads = 0
  stubFetch((url) => {
    if (url.endsWith("/api/v1/auth/refresh")) return refreshResponse()
    reads += 1
    return reads === 1 ? json({ detail: "expired" }, 401) : json({ items: [] })
  })

  assert.deepEqual(await apiGet(SCHOOL, "/students"), { items: [] })

  const readCalls = calls.filter((call) => call.url.endsWith("/students"))
  assert.equal(readCalls.length, 2)
  assert.equal(readCalls[0].headers.Authorization, "Bearer access-1")
  assert.equal(readCalls[1].headers.Authorization, "Bearer access-2", "the replay must use the rotated token")
  assert.equal((await getSessionSnapshot())?.accessToken, "access-2")
})

test("a 401 with a failing refresh ends the session", async () => {
  await signIn()
  stubFetch((url) => (url.endsWith("/auth/refresh") ? json({ detail: "nope" }, 401) : json({}, 401)))

  await assert.rejects(() => apiGet(SCHOOL, "/students"), SessionExpiredError)
})

test("a 401 without a stored refresh token cannot be recovered", async () => {
  await signIn(null)
  stubFetch(() => json({}, 401))

  await assert.rejects(() => apiGet(SCHOOL, "/students"), SessionExpiredError)
})

test("a response that arrives after sign-out is discarded", async () => {
  await signIn()
  stubFetch(async () => {
    await clearStoredSession()
    return json({ items: [] })
  })

  await assert.rejects(() => apiGet(SCHOOL, "/students"), SessionExpiredError)
})

// ---------------------------------------------------------------------------
// apiPost / apiPatch (CSRF + errors)
// ---------------------------------------------------------------------------

test("a write carries the CSRF token, its cookie, the JSON body and extra headers", async () => {
  await signIn()
  stubFetch((url) =>
    url.endsWith("/auth/csrf-token") ? json({ csrf_token: "csrf-1" }) : json({ id: "created" }, 201),
  )

  const result = await apiPost<{ id: string }>(
    SCHOOL,
    "/attendance/bulk",
    [{ student_id: "s1" }],
    { "X-Idempotency-Key": "op-1" },
  )

  assert.deepEqual(result, { id: "created" })
  const write = calls.find((call) => call.url.endsWith("/attendance/bulk"))
  assert.ok(write)
  assert.equal(write.method, "POST")
  assert.equal(write.headers.Authorization, "Bearer access-1")
  assert.equal(write.headers["X-CSRF-Token"], "csrf-1")
  assert.equal(write.headers.Cookie, "csrf_token=csrf-1")
  assert.equal(write.headers["Content-Type"], "application/json")
  assert.equal(write.headers["X-Idempotency-Key"], "op-1")
  assert.deepEqual(JSON.parse(write.body ?? "null"), [{ student_id: "s1" }])
})

test("a rejected write surfaces the backend's message and code", async () => {
  await signIn()
  stubFetch((url) =>
    url.endsWith("/auth/csrf-token")
      ? json({ csrf_token: "csrf-1" })
      : json({ detail: "Permission denied", code: "PERM_001" }, 422),
  )

  await assert.rejects(
    () => apiPatch(SCHOOL, "/attendance/1", { status: "late" }),
    (error: unknown) => {
      assert.ok(error instanceof ApiError)
      assert.equal(error.status, 422)
      assert.equal(error.message, "Permission denied")
      assert.equal(error.code, "PERM_001")
      return true
    },
  )
})

test("a write refreshes on 401 and replays", async () => {
  await signIn()
  let writes = 0
  stubFetch((url) => {
    if (url.endsWith("/auth/csrf-token")) return json({ csrf_token: "csrf-1" })
    if (url.endsWith("/auth/refresh")) return refreshResponse()
    writes += 1
    return writes === 1 ? json({}, 401) : json({ ok: true })
  })

  assert.deepEqual(await apiPost(SCHOOL, "/notes", { text: "hi" }), { ok: true })
  assert.equal(writes, 2)
})

test("a write without a session fails before touching the network", async () => {
  stubFetch(() => json({}))

  await assert.rejects(() => apiPost(SCHOOL, "/notes", { text: "hi" }), SessionExpiredError)
  assert.equal(calls.length, 0)
})

// ---------------------------------------------------------------------------
// getCsrfToken
// ---------------------------------------------------------------------------

test("the CSRF token is fetched once and reused", async () => {
  stubFetch(() => json({ csrf_token: "csrf-1" }))

  assert.equal(await getCsrfToken(SCHOOL), "csrf-1")
  assert.equal(await getCsrfToken(SCHOOL), "csrf-1")
  assert.equal(calls.length, 1)
})

test("a CSRF token is not reused across schools, and can be cleared", async () => {
  stubFetch((url) => json({ csrf_token: url.startsWith("https://a.") ? "csrf-a" : "csrf-b" }))

  assert.equal(await getCsrfToken("https://a.school.test"), "csrf-a")
  assert.equal(await getCsrfToken("https://b.school.test"), "csrf-b")

  clearCsrfCache()
  assert.equal(await getCsrfToken("https://a.school.test"), "csrf-a")
  assert.equal(calls.length, 3)
})

test("a failing CSRF endpoint yields no token instead of throwing", async () => {
  stubFetch(() => json({}, 500))
  assert.equal(await getCsrfToken(SCHOOL), null)

  stubFetch(() => json({}))
  assert.equal(await getCsrfToken(SCHOOL), null)

  stubFetch(() => Promise.reject(new Error("offline")))
  assert.equal(await getCsrfToken(SCHOOL), null)
})

// ---------------------------------------------------------------------------
// DELETE, boot validation, sign-out
// ---------------------------------------------------------------------------

test("a delete is CSRF-protected too (the backend enforces double-submit on every mutating call)", async () => {
  await signIn()
  stubFetch((url) =>
    url.endsWith("/auth/csrf-token") ? json({ csrf_token: "csrf-1" }) : json({ message: "deleted" }),
  )

  assert.deepEqual(await apiDelete(SCHOOL, "/notifications/1"), { message: "deleted" })

  const call = calls.find((entry) => entry.url.endsWith("/notifications/1"))
  assert.ok(call)
  assert.equal(call.method, "DELETE")
  assert.equal(call.headers["X-CSRF-Token"], "csrf-1")
  assert.equal(call.body, undefined)
})

test("boot validation binds the account identity from /auth/me", async () => {
  await setStoredSchoolUrl(SCHOOL)
  await setStoredSession("access-1", "refresh-1", null)
  stubFetch(() => json({ id: "user-1", role_name: "ADMIN", roles: ["ADMIN"], mfa_enabled: true }))

  const result = await validateSession(SCHOOL)

  assert.deepEqual(result, { roleName: "ADMIN", roles: ["ADMIN"], mfaEnabled: true })
  const snapshot = await getSessionSnapshot()
  assert.deepEqual(snapshot?.scope, { schoolUrl: SCHOOL, userId: "user-1", roleName: "ADMIN" })
})

test("boot validation fails when the backend cannot identify the account", async () => {
  await setStoredSchoolUrl(SCHOOL)
  await setStoredSession("access-1", "refresh-1", null)
  stubFetch(() => json({ role_name: "ADMIN" }))

  await assert.rejects(() => validateSession(SCHOOL), SessionExpiredError)
})

test("sign-out never throws, even when the backend is unreachable", async () => {
  await signIn()
  stubFetch(() => Promise.reject(new Error("offline")))

  await assert.doesNotReject(() => logoutSession(SCHOOL, "access-1"))
})

test("sign-out posts the token and the CSRF pair before clearing the cache", async () => {
  await signIn()
  stubFetch((url) =>
    url.endsWith("/auth/csrf-token") ? json({ csrf_token: "csrf-1" }) : json({ message: "ok" }),
  )

  await logoutSession(SCHOOL, "access-1")

  const call = calls.find((entry) => entry.url.endsWith("/auth/logout"))
  assert.ok(call)
  assert.equal(call.method, "POST")
  assert.equal(call.headers["X-CSRF-Token"], "csrf-1")
})

// ---------------------------------------------------------------------------
// Web platform: the browser owns the HttpOnly session cookies
// ---------------------------------------------------------------------------

function setPlatform(os: string): void {
  ;(globalThis as unknown as { __zenovaRnTest: { platformOS: string } }).__zenovaRnTest.platformOS = os
}

test("web reads authenticate with cookies instead of a bearer token", async () => {
  setPlatform("web")
  try {
    await signIn()
    stubFetch(() => json({ items: [] }))

    assert.deepEqual(await apiGet(SCHOOL, "/students"), { items: [] })
    assert.equal(calls[0].credentials, "include")
    assert.equal(calls[0].headers.Authorization, undefined)
  } finally {
    setPlatform("ios")
  }
})

// ---------------------------------------------------------------------------
// Contract for backend error bodies: the server's human `detail` message must
// survive into ApiError.message so screens show the operator's wording (for
// example the licence gate's "Your licence plan does not include qr...")
// instead of a raw "Request failed (403)".
// ---------------------------------------------------------------------------

test("a failed GET surfaces the backend's human detail and error code", async () => {
  await signIn()
  stubFetch(() =>
    json(
      {
        detail: "Your licence plan does not include qr. Contact ZENOVA to upgrade.",
        code: "PERM_001",
      },
      403,
    ),
  )

  await assert.rejects(
    () => apiGet(SCHOOL, "/qr/card-1"),
    (err: unknown) => {
      assert.ok(err instanceof ApiError)
      assert.equal(err.status, 403)
      assert.equal(err.code, "PERM_001")
      assert.equal(err.message, "Your licence plan does not include qr. Contact ZENOVA to upgrade.")
      return true
    },
  )
})

test("a failed GET without a JSON body still reports the status", async () => {
  await signIn()
  stubFetch(() => new Response("bad gateway", { status: 502 }))

  await assert.rejects(
    () => apiGet(SCHOOL, "/students"),
    (err: unknown) => {
      assert.ok(err instanceof ApiError)
      assert.equal(err.status, 502)
      assert.equal(err.message, "Request failed (502)")
      return true
    },
  )
})

test("a web writes send only the CSRF header and rely on cookies", async () => {
  setPlatform("web")
  try {
    await signIn()
    stubFetch((url) =>
      url.endsWith("/auth/csrf-token") ? json({ csrf_token: "csrf-1" }) : json({ ok: true }),
    )

    assert.deepEqual(await apiPost(SCHOOL, "/notes", { text: "hi" }), { ok: true })
    const csrfCall = calls.find((entry) => entry.url.endsWith("/auth/csrf-token"))
    assert.equal(csrfCall?.credentials, "include", "the CSRF cookie must be stored by the browser")
    const write = calls.find((entry) => entry.url.endsWith("/notes"))
    assert.equal(write?.credentials, "include")
    assert.equal(write?.headers["X-CSRF-Token"], "csrf-1")
    assert.equal(write?.headers.Cookie, undefined, "browsers set the CSRF cookie themselves")
    assert.equal(write?.headers.Authorization, undefined)
  } finally {
    setPlatform("ios")
  }
})

test("web reads with a 401 refresh through the cookie session", async () => {
  setPlatform("web")
  try {
    await setStoredSchoolUrl(SCHOOL)
    await setStoredSession("web-session", null, {
      schoolUrl: SCHOOL,
      userId: "user-1",
      roleName: "PARENT",
    })
    let reads = 0
    stubFetch((url) => {
      if (url.endsWith("/auth/refresh")) return json({})
      reads += 1
      return reads === 1 ? json({ detail: "expired" }, 401) : json({ items: [1] })
    })

    assert.deepEqual(await apiGet(SCHOOL, "/students"), { items: [1] })
    const refresh = calls.find((entry) => entry.url.endsWith("/auth/refresh"))
    assert.equal(refresh?.credentials, "include")
    assert.equal(calls.filter((entry) => entry.url.endsWith("/students")).length, 2)
  } finally {
    setPlatform("ios")
  }
})
