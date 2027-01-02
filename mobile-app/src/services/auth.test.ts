import { test, beforeEach, afterEach } from "node:test"
import assert from "node:assert/strict"

import {
  login,
  mfaBootstrapSetup,
  mfaBootstrapVerify,
  mfaLogin,
  refreshSession,
} from "./auth.ts"
import {
  getSessionSnapshot,
  getStoredToken,
  setStoredSchoolUrl,
  setStoredSession,
  type SessionSnapshot,
} from "./storage.ts"
import { clearCsrfCache } from "./csrf.ts"

const SCHOOL = "https://school.test"
const realFetch = globalThis.fetch

type Init = { method?: string; headers?: Record<string, string>; body?: string; credentials?: string }
type Handler = (url: string, init?: Init) => Response | Promise<Response>
type Call = { url: string; method: string; body?: string; headers: Record<string, string>; credentials?: string }

let calls: Call[] = []

function json(body: unknown, status = 200, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), { status, headers })
}

function cookies(access = "access-1", refresh: string | null = "refresh-1"): Response {
  const value = refresh
    ? `access_token=${access}; Path=/, refresh_token=${refresh}; Path=/`
    : `access_token=${access}; Path=/`
  return json({}, 200, { "set-cookie": value })
}

function resetStubs(): void {
  ;(globalThis as unknown as { __zenovaSecureStoreReset?: () => void }).__zenovaSecureStoreReset?.()
  clearCsrfCache()
}

function stubFetch(handler: Handler): void {
  calls = []
  clearCsrfCache()
  globalThis.fetch = (async (input: unknown, init?: Init) => {
    const url = String(input)
    // The CSRF token endpoint is plumbing, not a call under test: answer it
    // without recording so `calls[0]` stays the call the test is about.
    if (url.endsWith("/api/v1/auth/csrf-token")) return json({ csrf_token: "csrf-test" })
    calls.push({
      url,
      method: init?.method ?? "GET",
      body: init?.body,
      headers: init?.headers ?? {},
      credentials: init?.credentials,
    })
    return handler(url, init)
  }) as unknown as typeof fetch
}

/** The happy path: login hands back cookies, then /auth/me identifies the account. */
function happyLogin(roleName = "PARENT", access = "access-1"): Handler {
  return (url) => {
    if (url.endsWith("/api/v1/auth/login")) {
      return json({ role_name: roleName }, 200, {
        "set-cookie": `access_token=${access}; Path=/, refresh_token=refresh-1; Path=/`,
      })
    }
    if (url.endsWith("/api/v1/auth/me")) return json({ id: "user-1", role_name: roleName })
    return json({ detail: `unexpected ${url}` }, 500)
  }
}

beforeEach(resetStubs)

afterEach(() => {
  globalThis.fetch = realFetch
})

// ---------------------------------------------------------------------------
// login
// ---------------------------------------------------------------------------

test("a successful login stores the session and binds the account", async () => {
  await setStoredSchoolUrl(SCHOOL)
  stubFetch(happyLogin("PARENT"))

  const result = await login(SCHOOL, "parent@school.test", "secret", false)

  assert.deepEqual(result, {
    accessToken: "access-1",
    refreshToken: "refresh-1",
    roleName: "PARENT",
    mfaRequired: false,
    mfaSetupRequired: false,
    mfaToken: null,
  })
  assert.deepEqual(JSON.parse(calls[0].body ?? "{}"), {
    email: "parent@school.test",
    password: "secret",
  })
  assert.equal(calls[1].url, `${SCHOOL}/api/v1/auth/me`)

  const snapshot = await getSessionSnapshot(SCHOOL)
  assert.equal(snapshot?.accessToken, "access-1")
  assert.deepEqual(snapshot?.scope, { schoolUrl: SCHOOL, userId: "user-1", roleName: "PARENT" })
})

test("an employee-id login sends the employee identifier instead of an email", async () => {
  await setStoredSchoolUrl(SCHOOL)
  stubFetch(happyLogin("TEACHER"))

  await login(SCHOOL, "EMP-42", "secret", true)

  assert.deepEqual(JSON.parse(calls[0].body ?? "{}"), { employee_id: "EMP-42", password: "secret" })
})

test("a login that needs MFA hands back the short-lived token and stores nothing", async () => {
  await setStoredSchoolUrl(SCHOOL)
  stubFetch(() => json({ role_name: "ADMIN", mfa_required: true, mfa_token: "mfa-token-1" }))

  const result = await login(SCHOOL, "admin@school.test", "secret", false)

  assert.deepEqual(result, {
    accessToken: null,
    refreshToken: null,
    roleName: "ADMIN",
    mfaRequired: true,
    mfaSetupRequired: false,
    mfaToken: "mfa-token-1",
  })
  assert.equal(calls.length, 1, "an MFA login must not call /auth/me")
  assert.equal(await getStoredToken(), null)
})

test("a first-time MFA user is told to set MFA up", async () => {
  stubFetch(() =>
    json({ role_name: "FINANCE", mfa_required: true, mfa_setup_required: true, mfa_token: "t" }),
  )

  const result = await login(SCHOOL, "finance@school.test", "secret", false)

  assert.equal(result.mfaSetupRequired, true)
  assert.equal(result.mfaToken, "t")
})

test("a rejected login reports the backend's reason and keeps no session", async () => {
  await setStoredSchoolUrl(SCHOOL)
  await setStoredSession("old-access", "old-refresh", null)
  stubFetch(() => json({ detail: "Invalid credentials" }, 401))

  await assert.rejects(() => login(SCHOOL, "x@school.test", "wrong", false), /Invalid credentials/)
  assert.equal(await getStoredToken(), null, "a failed login must not leave the previous session behind")
})

test("a login without a readable error body still fails with a clear message", async () => {
  stubFetch(() => new Response("boom", { status: 500 }))

  await assert.rejects(() => login(SCHOOL, "x@school.test", "secret", false), /Login failed/)
})

test("a login whose identity cannot be verified does not create a session", async () => {
  await setStoredSchoolUrl(SCHOOL)
  stubFetch((url) =>
    url.endsWith("/auth/login")
      ? json({ role_name: "PARENT" }, 200, { "set-cookie": "access_token=access-1; Path=/" })
      : json({ detail: "nope" }, 401),
  )

  await assert.rejects(() => login(SCHOOL, "x@school.test", "secret", false), /Could not verify account identity/)
  assert.equal(await getStoredToken(), null)
})

test("a login that returns no access token is refused", async () => {
  stubFetch((url) =>
    url.endsWith("/auth/login") ? json({ role_name: "PARENT" }) : json({ id: "user-1" }),
  )

  await assert.rejects(() => login(SCHOOL, "x@school.test", "secret", false), /did not return an access token/)
})

// ---------------------------------------------------------------------------
// MFA bootstrap + verification
// ---------------------------------------------------------------------------

test("MFA bootstrap setup returns the secret and provisioning URI", async () => {
  stubFetch(() => json({ secret: "ABC123", qr_code_url: "otpauth://totp/x" }))

  assert.deepEqual(await mfaBootstrapSetup(SCHOOL, "mfa-token-1"), {
    secret: "ABC123",
    qrCodeUrl: "otpauth://totp/x",
  })
  assert.deepEqual(JSON.parse(calls[0].body ?? "{}"), { mfa_token: "mfa-token-1" })
})

test("MFA bootstrap setup tolerates a minimal response and reports refusals", async () => {
  stubFetch(() => json({}))
  assert.deepEqual(await mfaBootstrapSetup(SCHOOL, "t"), { secret: "", qrCodeUrl: "" })

  stubFetch(() => json({ detail: "expired token" }, 401))
  await assert.rejects(() => mfaBootstrapSetup(SCHOOL, "t"), /expired token/)
})

test("MFA bootstrap verify returns the backup codes", async () => {
  stubFetch(() => json({ backup_codes: ["a", "b"] }))

  assert.deepEqual(await mfaBootstrapVerify(SCHOOL, "t", "123456"), ["a", "b"])
  assert.deepEqual(JSON.parse(calls[0].body ?? "{}"), { mfa_token: "t", code: "123456" })

  stubFetch(() => json({}))
  assert.deepEqual(await mfaBootstrapVerify(SCHOOL, "t", "123456"), [])
})

test("MFA bootstrap verify reports a wrong code", async () => {
  stubFetch(() => json({ detail: "Invalid code" }, 400))

  await assert.rejects(() => mfaBootstrapVerify(SCHOOL, "t", "000000"), /Invalid code/)
})

test("completing an MFA login stores the session like a normal login", async () => {
  await setStoredSchoolUrl(SCHOOL)
  stubFetch((url) => {
    if (url.endsWith("/api/v1/auth/mfa/login")) {
      return json({ role_name: "ADMIN" }, 200, {
        "set-cookie": "access_token=mfa-access; Path=/, refresh_token=mfa-refresh; Path=/",
      })
    }
    return json({ id: "user-9", role_name: "ADMIN" })
  })

  const result = await mfaLogin(SCHOOL, "mfa-token-1", "123456")

  assert.deepEqual(result, { roleName: "ADMIN" })
  assert.deepEqual(JSON.parse(calls[0].body ?? "{}"), { mfa_token: "mfa-token-1", mfa_code: "123456" })
  const snapshot = await getSessionSnapshot(SCHOOL)
  assert.equal(snapshot?.accessToken, "mfa-access")
  assert.equal(snapshot?.scope?.userId, "user-9")
})

test("a wrong MFA code fails with the backend's message", async () => {
  stubFetch(() => json({ detail: "Invalid MFA code" }, 401))

  await assert.rejects(() => mfaLogin(SCHOOL, "t", "000000"), /Invalid MFA code/)
})

test("MFA writes carry the double-submit CSRF token (web export can sign in)", async () => {
  // The backend CSRF middleware guards /auth/mfa/login, /auth/mfa/bootstrap/setup
  // and /auth/mfa/bootstrap/verify (only /auth/login is exempt). Without the
  // token + matching cookie every MFA call fails with 403 on the web export.
  stubFetch((url) => {
    if (url.endsWith("/api/v1/auth/mfa/login")) {
      return json({ role_name: "ADMIN" }, 200, {
        "set-cookie": "access_token=mfa-access; Path=/, refresh_token=mfa-refresh; Path=/",
      })
    }
    if (url.endsWith("/api/v1/auth/me")) return json({ id: "user-9", role_name: "ADMIN" })
    return json({})
  })
  await setStoredSchoolUrl(SCHOOL)

  await mfaLogin(SCHOOL, "mfa-token-1", "123456")
  const loginCall = calls.find((c) => c.url.endsWith("/auth/mfa/login"))
  assert.equal(loginCall?.headers["X-CSRF-Token"], "csrf-test")
  assert.equal(loginCall?.headers["Cookie"], "csrf_token=csrf-test")
  assert.equal(loginCall?.credentials, "include")

  stubFetch(() => json({ secret: "S", qr_code_url: "otpauth://x" }))
  await mfaBootstrapSetup(SCHOOL, "t")
  assert.equal(calls[0].headers["X-CSRF-Token"], "csrf-test")
  assert.equal(calls[0].headers["Cookie"], "csrf_token=csrf-test")

  stubFetch(() => json({ backup_codes: [] }))
  await mfaBootstrapVerify(SCHOOL, "t", "123456")
  assert.equal(calls[0].headers["X-CSRF-Token"], "csrf-test")
  assert.equal(calls[0].credentials, "include")
})

// ---------------------------------------------------------------------------
// refreshSession
// ---------------------------------------------------------------------------

test("a refresh rotates both tokens", async () => {
  await setStoredSchoolUrl(SCHOOL)
  await setStoredSession("access-1", "refresh-1", { schoolUrl: SCHOOL, userId: "user-1", roleName: "PARENT" })
  stubFetch(() => cookies("access-2", "refresh-2"))

  assert.equal(await refreshSession(SCHOOL), "access-2")

  const snapshot = await getSessionSnapshot(SCHOOL)
  assert.equal(snapshot?.accessToken, "access-2")
  assert.equal(snapshot?.refreshToken, "refresh-2")
  assert.deepEqual(JSON.parse(calls[0].body ?? "{}"), { refresh_token: "refresh-1" })
})

test("a refresh keeps the old refresh token when the server does not rotate it", async () => {
  await setStoredSchoolUrl(SCHOOL)
  await setStoredSession("access-1", "refresh-1", { schoolUrl: SCHOOL, userId: "user-1", roleName: "PARENT" })
  stubFetch(() => cookies("access-2", null))

  assert.equal(await refreshSession(SCHOOL), "access-2")
  assert.equal((await getSessionSnapshot())?.refreshToken, "refresh-1")
})

test("a refresh fails cleanly when there is no session or no refresh token", async () => {
  await setStoredSchoolUrl(SCHOOL)
  stubFetch(() => cookies())
  assert.equal(await refreshSession(SCHOOL), null)

  await setStoredSession("access-1", null, { schoolUrl: SCHOOL, userId: "user-1", roleName: "PARENT" })
  assert.equal(await refreshSession(SCHOOL), null)
  assert.equal(calls.length, 0)
})

test("a rejected refresh returns null rather than throwing", async () => {
  await setStoredSchoolUrl(SCHOOL)
  await setStoredSession("access-1", "refresh-1", { schoolUrl: SCHOOL, userId: "user-1", roleName: "PARENT" })
  stubFetch(() => json({ detail: "revoked" }, 401))

  assert.equal(await refreshSession(SCHOOL), null)
})

test("a refresh response without a token leaves the session untouched", async () => {
  await setStoredSchoolUrl(SCHOOL)
  await setStoredSession("access-1", "refresh-1", { schoolUrl: SCHOOL, userId: "user-1", roleName: "PARENT" })
  const before = (await getSessionSnapshot()) as SessionSnapshot
  stubFetch(() => json({ message: "ok" }))

  assert.equal(await refreshSession(SCHOOL, before), null)
  assert.equal((await getSessionSnapshot())?.accessToken, "access-1")
})
