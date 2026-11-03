import { test, beforeEach, afterEach } from "node:test"
import assert from "node:assert/strict"

import {
  fetchMessages,
  fetchNotifications,
  markAllNotificationsRead,
  markMessageRead,
  markNotificationRead,
} from "./notifications.ts"
import { fetchAnnouncements } from "./announcements.ts"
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

function stubFetch(payload: unknown = { items: [], total: 0, page: 1, page_size: 50, total_pages: 0 }): void {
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

beforeEach(() => {
  // Each test starts signed out, so "no session" really means no session.
  ;(globalThis as unknown as { __zenovaSecureStoreReset?: () => void }).__zenovaSecureStoreReset?.()
  clearCsrfCache()
  stubFetch()
})

afterEach(() => {
  globalThis.fetch = realFetch
})

test("the inbox is requested unread-only=false by default and pages through", async () => {
  await signIn()

  await fetchNotifications(SCHOOL)
  assert.equal(calls.at(-1)?.url, `${SCHOOL}/api/v1/notifications?unread_only=false&page=1&page_size=50`)

  await fetchNotifications(SCHOOL, true, 2, 20)
  assert.equal(calls.at(-1)?.url, `${SCHOOL}/api/v1/notifications?unread_only=true&page=2&page_size=20`)
})

test("reading one notification or all of them is a POST under /notifications", async () => {
  await signIn()

  await markNotificationRead(SCHOOL, "notif-1")
  const one = calls.find((call) => call.url.endsWith("/notifications/notif-1/read"))
  assert.ok(one)
  assert.equal(one.method, "POST")

  await markAllNotificationsRead(SCHOOL)
  const all = calls.find((call) => call.url.endsWith("/notifications/read-all"))
  assert.ok(all, "marking all read must hit /notifications/read-all")
  assert.equal(all.method, "POST")
})

test("messages keep the sent box out unless asked for", async () => {
  await signIn()

  await fetchMessages(SCHOOL)
  assert.equal(calls.at(-1)?.url, `${SCHOOL}/api/v1/messages?include_sent=false&page=1&page_size=50`)

  await fetchMessages(SCHOOL, true, 3, 10)
  assert.equal(calls.at(-1)?.url, `${SCHOOL}/api/v1/messages?include_sent=true&page=3&page_size=10`)
})

test("reading a message is a POST under /messages", async () => {
  await signIn()

  await markMessageRead(SCHOOL, "msg-1")

  const call = calls.find((entry) => entry.url.endsWith("/messages/msg-1/read"))
  assert.ok(call)
  assert.equal(call.method, "POST")
})

test("announcements are a plain array endpoint", async () => {
  await signIn()
  const list = [{ id: "a1", title: "Sports day", content: "Friday", is_published: true, created_by: "u1" }]
  stubFetch(list)

  assert.deepEqual(await fetchAnnouncements(SCHOOL), list)
  assert.equal(calls.at(-1)?.url, `${SCHOOL}/api/v1/announcements`)
})

test("the inbox requires a session", async () => {
  stubFetch()
  await assert.rejects(() => fetchNotifications(SCHOOL), /Session expired/)
  await assert.rejects(() => fetchAnnouncements(SCHOOL), /Session expired/)
  assert.equal(calls.length, 0)
})
