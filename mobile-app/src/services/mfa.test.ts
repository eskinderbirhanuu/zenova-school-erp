import { test, beforeEach, afterEach } from "node:test"
import assert from "node:assert/strict"

import {
  mfaDisable,
  mfaRegenerateBackupCodes,
  mfaSetup,
  mfaStatus,
  mfaVerify,
} from "./mfa.ts"
import { clearCsrfCache } from "./api.ts"
import { setStoredSchoolUrl, setStoredSession } from "./storage.ts"

const SCHOOL = "https://school.test"
const realFetch = globalThis.fetch

type Init = { method?: string; headers?: Record<string, string>; body?: string }
type Call = { url: string; method: string; body?: string }

let calls: Call[] = []

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status })
}

function stubFetch(payload: unknown): void {
  calls = []
  globalThis.fetch = (async (input: unknown, init?: Init) => {
    const url = String(input)
    calls.push({ url, method: init?.method ?? "GET", body: init?.body })
    if (url.endsWith("/auth/csrf-token")) return json({ csrf_token: "csrf-1" })
    return json(payload)
  }) as unknown as typeof fetch
}

async function signIn(): Promise<void> {
  await setStoredSchoolUrl(SCHOOL)
  await setStoredSession("access-1", "refresh-1", {
    schoolUrl: SCHOOL,
    userId: "user-1",
    roleName: "PARENT",
  })
}

function lastWrite(path: string): Call | undefined {
  return calls.find((call) => call.url.endsWith(path))
}

beforeEach(() => {
  ;(globalThis as unknown as { __zenovaSecureStoreReset?: () => void }).__zenovaSecureStoreReset?.()
  clearCsrfCache()
})

afterEach(() => {
  globalThis.fetch = realFetch
})

test("starting MFA setup returns the secret and provisioning URI", async () => {
  await signIn()
  stubFetch({ secret: "ABC123", qr_code_url: "otpauth://totp/Zenova" })

  assert.deepEqual(await mfaSetup(SCHOOL), { secret: "ABC123", qrCodeUrl: "otpauth://totp/Zenova" })
  assert.equal(lastWrite("/auth/mfa/setup")?.method, "POST")
})

test("a minimal setup response degrades to empty strings", async () => {
  await signIn()
  stubFetch({})

  assert.deepEqual(await mfaSetup(SCHOOL), { secret: "", qrCodeUrl: "" })
})

test("confirming a code returns the single-use backup codes", async () => {
  await signIn()
  stubFetch({ backup_codes: ["11111111", "22222222"] })

  assert.deepEqual(await mfaVerify(SCHOOL, "123456"), ["11111111", "22222222"])
  const write = lastWrite("/auth/mfa/verify")
  assert.deepEqual(JSON.parse(write?.body ?? "null"), { code: "123456" })
})

test("disabling MFA confirms the password", async () => {
  await signIn()
  stubFetch({ message: "disabled" })

  await mfaDisable(SCHOOL, "secret-password")

  const write = lastWrite("/auth/mfa/disable")
  assert.ok(write)
  assert.equal(write.method, "POST")
  assert.deepEqual(JSON.parse(write.body ?? "null"), { password: "secret-password" })
})

test("regenerating backup codes returns the new set", async () => {
  await signIn()
  stubFetch({ backup_codes: ["aaaaaaaa"] })

  assert.deepEqual(await mfaRegenerateBackupCodes(SCHOOL), ["aaaaaaaa"])
  assert.equal(lastWrite("/auth/mfa/backup-codes")?.method, "POST")

  stubFetch({})
  assert.deepEqual(await mfaRegenerateBackupCodes(SCHOOL), [])
})

test("MFA status is read from /auth/me", async () => {
  await signIn()
  stubFetch({ id: "user-1", mfa_enabled: true })
  assert.deepEqual(await mfaStatus(SCHOOL), { enabled: true, method: "totp" })

  stubFetch({ id: "user-1", mfa_enabled: false })
  assert.deepEqual(await mfaStatus(SCHOOL), { enabled: false, method: null })

  stubFetch({ id: "user-1" })
  assert.deepEqual(await mfaStatus(SCHOOL), { enabled: false, method: null })
})

test("MFA management requires a session", async () => {
  stubFetch({})
  await assert.rejects(() => mfaSetup(SCHOOL), /Session expired/)
  assert.equal(calls.length, 0)
})
