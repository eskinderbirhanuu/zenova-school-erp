import { test, beforeEach } from "node:test"
import assert from "node:assert/strict"

import { ApiError, SchoolLockedError, apiGet, apiPost, clearCsrfCache } from "./api.ts"
import { getSessionSnapshot, setStoredSchoolUrl, setStoredSession } from "./storage.ts"

const SCHOOL = "https://school.test"

/** The exact shape the school backend sends when the licence gate refuses a write. */
const VIEW_ONLY = {
  detail: "View only mode: changes are disabled (licence suspended)",
  code: "PERM_001",
}

async function signIn(): Promise<void> {
  await setStoredSchoolUrl(SCHOOL)
  await setStoredSession("access-1", "refresh-1", {
    schoolUrl: SCHOOL,
    userId: "user-1",
    roleName: "PARENT",
  })
  assert.ok(await getSessionSnapshot(SCHOOL))
}

function stub(handler: (url: string, init?: { method?: string }) => Response): void {
  globalThis.fetch = (async (input: unknown, init?: { method?: string }) =>
    handler(String(input), init)) as unknown as typeof fetch
}

beforeEach(async () => {
  ;(globalThis as unknown as { __zenovaSecureStoreReset?: () => void }).__zenovaSecureStoreReset?.()
  clearCsrfCache()
  await signIn()
})

test("a mid-session licence refusal surfaces as SchoolLockedError", async () => {
  stub((url) =>
    url.endsWith("/auth/csrf-token")
      ? new Response(JSON.stringify({ csrf_token: "csrf-1" }), { status: 200 })
      : new Response(JSON.stringify(VIEW_ONLY), { status: 403 }),
  )

  await assert.rejects(
    () => apiPost(SCHOOL, "/attendance", { present: true }),
    (error: unknown) => {
      assert.ok(error instanceof SchoolLockedError)
      assert.ok(error instanceof ApiError, "still an ApiError so existing handlers keep working")
      assert.equal(error.status, 403)
      assert.equal(error.code, "LICENCE_LOCKED")
      assert.match(error.detail, /View only mode/)
      return true
    },
  )
})

test("a read is refused with the same typed error", async () => {
  stub(() => new Response(JSON.stringify(VIEW_ONLY), { status: 403 }))

  await assert.rejects(
    () => apiGet(SCHOOL, "/me"),
    (error: unknown) => error instanceof SchoolLockedError,
  )
})

test("an ordinary 403 from a permission check stays a plain ApiError", async () => {
  stub(
    () =>
      new Response(
        JSON.stringify({ detail: "You do not have permission to perform this action", code: "PERM_001" }),
        { status: 403 },
      ),
  )

  await assert.rejects(
    () => apiGet(SCHOOL, "/admin/users"),
    (error: unknown) => {
      assert.ok(error instanceof ApiError)
      assert.equal(error instanceof SchoolLockedError, false)
      assert.equal(error.status, 403)
      return true
    },
  )
})

test("the server's own refusal text is kept, not replaced", async () => {
  const detail = "View only mode: changes are disabled (licence expired 2026-12-01)"
  stub(() => new Response(JSON.stringify({ detail, code: "PERM_001" }), { status: 403 }))

  await assert.rejects(
    () => apiGet(SCHOOL, "/me"),
    (error: unknown) => error instanceof SchoolLockedError && error.detail === detail,
  )
})
