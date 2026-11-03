import { afterEach, beforeEach, test } from "node:test"
import assert from "node:assert/strict"

import { installRuntimeRequire } from "../../scripts/test/react-harness.ts"
import { isPushEnabled, isPushRuntimeSupported, registerDeviceForPush, unregisterDeviceForPush } from "./push.ts"
import { clearCsrfCache } from "./api.ts"
import { setStoredSchoolUrl, setStoredSession } from "./storage.ts"

const SCHOOL = "https://school.test"

interface PlatformControls {
  platformOS: string
}

interface DeviceControls {
  isDevice: boolean
}

interface ExpoControls {
  isExpoGo: boolean
}

/** Published by the stubs under scripts/test/stubs/. */
function platformControls(): PlatformControls {
  return (globalThis as unknown as { __zenovaRnTest: PlatformControls }).__zenovaRnTest
}
function deviceControls(): DeviceControls {
  return (globalThis as unknown as { __zenovaExpoDeviceTest: DeviceControls }).__zenovaExpoDeviceTest
}
function expoControls(): ExpoControls {
  return (globalThis as unknown as { __zenovaExpoTest: ExpoControls }).__zenovaExpoTest
}

interface RecordedRequest {
  method: string
  path: string
  headers: Record<string, string>
  body: unknown
}

interface FakeNotifications {
  AndroidImportance: { HIGH: number }
  channels: string[]
  permissionRequests: number
  token: { data?: unknown } | null
  tokenError: Error | null
  grantedStatus: string
  requestedStatus: string
  setNotificationChannelAsync(id: string, options: unknown): Promise<void>
  getPermissionsAsync(): Promise<{ status: string }>
  requestPermissionsAsync(): Promise<{ status: string }>
  getDevicePushTokenAsync(): Promise<{ data?: unknown }>
}

function fakeNotifications(): FakeNotifications {
  const fake: FakeNotifications = {
    AndroidImportance: { HIGH: 5 },
    channels: [],
    permissionRequests: 0,
    token: { data: "fcm-token-1" },
    tokenError: null,
    grantedStatus: "granted",
    requestedStatus: "denied",
    async setNotificationChannelAsync(id) {
      fake.channels.push(id)
    },
    async getPermissionsAsync() {
      return { status: fake.grantedStatus }
    },
    async requestPermissionsAsync() {
      fake.permissionRequests += 1
      return { status: fake.requestedStatus }
    },
    async getDevicePushTokenAsync() {
      if (fake.tokenError) throw fake.tokenError
      return fake.token ?? {}
    },
  }
  return fake
}

const requests: RecordedRequest[] = []
let pushFlag = true
let offline = false
let deleteStatus = 200

async function fakeFetch(input: string | URL, init?: RequestInit): Promise<Response> {
  const url = String(input)
  const path = url.slice(url.indexOf("/api/v1") + "/api/v1".length)
  const method = (init?.method ?? "GET").toUpperCase()
  requests.push({
    method,
    path,
    headers: (init?.headers ?? {}) as Record<string, string>,
    body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
  })
  if (offline) throw new Error("network down")

  const respond = (body: unknown, status = 200): Response =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })

  if (path === "/auth/csrf-token") return respond({ csrf_token: "csrf-1" })
  if (path === "/config/features") return respond({ push: pushFlag })
  if (path.startsWith("/notifications/device-token")) {
    return method === "DELETE" ? respond({ message: "ok" }, deleteStatus) : respond({ message: "ok" })
  }
  return respond({ detail: "not found" }, 404)
}

function posts(path: string): RecordedRequest[] {
  return requests.filter((request) => request.method === "POST" && request.path === path)
}

async function signIn(): Promise<void> {
  await setStoredSchoolUrl(SCHOOL)
  await setStoredSession("access-1", "refresh-1", {
    schoolUrl: SCHOOL,
    userId: "user-1",
    roleName: "TEACHER",
  })
}

let notifications: FakeNotifications
let restoreRequire: () => void = () => {}
const realFetch = globalThis.fetch

beforeEach(() => {
  ;(globalThis as unknown as { __zenovaSecureStoreReset?: () => void }).__zenovaSecureStoreReset?.()
  clearCsrfCache()
  requests.length = 0
  pushFlag = true
  offline = false
  deleteStatus = 200
  platformControls().platformOS = "android"
  deviceControls().isDevice = true
  expoControls().isExpoGo = false
  globalThis.fetch = fakeFetch as unknown as typeof fetch
  notifications = fakeNotifications()
  restoreRequire = installRuntimeRequire({ "expo-notifications": notifications })
})

afterEach(() => {
  restoreRequire()
  globalThis.fetch = realFetch
})

// ---------------------------------------------------------------------------
// runtime gates
// ---------------------------------------------------------------------------

test("web and Expo Go cannot receive push", () => {
  assert.equal(isPushRuntimeSupported(), true, "a native build outside Expo Go can")

  platformControls().platformOS = "web"
  assert.equal(isPushRuntimeSupported(), false)

  platformControls().platformOS = "ios"
  expoControls().isExpoGo = true
  assert.equal(isPushRuntimeSupported(), false, "Expo Go has no FCM credentials")
})

test("the school's push flag decides whether the channel is on", async () => {
  await signIn()

  pushFlag = true
  assert.equal(await isPushEnabled(SCHOOL), true)

  pushFlag = false
  assert.equal(await isPushEnabled(SCHOOL), false)
})

test("an unreachable or feature-less school backend reads as disabled", async () => {
  await signIn()

  offline = true
  assert.equal(await isPushEnabled(SCHOOL), false, "a network failure must not throw")
  offline = false

  requests.length = 0
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({}), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })) as unknown as typeof fetch
  assert.equal(await isPushEnabled(SCHOOL), false, "a missing flag is off, not on")

  // Signed out: the request is not even attempted.
  assert.equal(await isPushEnabled(SCHOOL), false)
})

// ---------------------------------------------------------------------------
// registration
// ---------------------------------------------------------------------------

test("a disabled channel registers nothing", async () => {
  await signIn()
  pushFlag = false

  await registerDeviceForPush(SCHOOL)

  assert.deepEqual(posts("/notifications/device-token"), [])
})

test("a simulator never registers a token", async () => {
  await signIn()
  deviceControls().isDevice = false

  await registerDeviceForPush(SCHOOL)

  assert.deepEqual(posts("/notifications/device-token"), [])
})

test("denied permission stops before a token exists", async () => {
  await signIn()
  notifications.grantedStatus = "denied"
  notifications.requestedStatus = "denied"

  await registerDeviceForPush(SCHOOL)

  assert.equal(notifications.permissionRequests, 1, "permission is asked once")
  assert.deepEqual(posts("/notifications/device-token"), [])
})

test("a granted permission posts the Android token with CSRF", async () => {
  await signIn()
  notifications.grantedStatus = "denied"
  notifications.requestedStatus = "granted"

  await registerDeviceForPush(SCHOOL)

  assert.deepEqual(notifications.channels, ["default"], "the notification channel is created first")
  const [post] = posts("/notifications/device-token")
  assert.ok(post, "the token must be registered")
  assert.deepEqual(post.body, { platform: "android", token: "fcm-token-1" })
  assert.equal(post.headers.Authorization, "Bearer access-1")
  assert.equal(post.headers["X-CSRF-Token"], "csrf-1")
  assert.equal(post.headers.Cookie, "csrf_token=csrf-1")
})

test("iOS skips the Android channel and the prompt when already granted", async () => {
  await signIn()
  platformControls().platformOS = "ios"

  await registerDeviceForPush(SCHOOL)

  assert.deepEqual(notifications.channels, [], "no Android channel on iOS")
  assert.equal(notifications.permissionRequests, 0, "an existing grant is not re-prompted")
  const [post] = posts("/notifications/device-token")
  assert.deepEqual(post?.body, { platform: "ios", token: "fcm-token-1" })
})

test("a native failure never breaks the signed-in flow", async () => {
  await signIn()
  notifications.tokenError = new Error("FCM unavailable")

  await registerDeviceForPush(SCHOOL)

  assert.deepEqual(posts("/notifications/device-token"), [])
})

test("a missing native module is a no-op, not a crash", async () => {
  await signIn()
  restoreRequire()
  // No `expo-notifications` fake: the require throws, which must be swallowed.
  restoreRequire = installRuntimeRequire({})

  await registerDeviceForPush(SCHOOL)

  assert.deepEqual(posts("/notifications/device-token"), [])
})

test("an empty token is not registered", async () => {
  await signIn()
  notifications.token = null

  await registerDeviceForPush(SCHOOL)

  assert.deepEqual(posts("/notifications/device-token"), [])
})

test("an object token is stringified before it is sent", async () => {
  await signIn()
  notifications.token = { data: { endpoint: "https://push.test/abc" } }

  await registerDeviceForPush(SCHOOL)

  const [post] = posts("/notifications/device-token")
  assert.deepEqual(post?.body, { platform: "android", token: '{"endpoint":"https://push.test/abc"}' })
})

// ---------------------------------------------------------------------------
// unregistration
// ---------------------------------------------------------------------------

test("signing out deletes the current token", async () => {
  await signIn()

  await unregisterDeviceForPush(SCHOOL)

  const deletes = requests.filter((request) => request.method === "DELETE")
  assert.equal(deletes.length, 1, "the token is removed exactly once")
  assert.equal(deletes[0].path, "/notifications/device-token/fcm-token-1")
  assert.equal(deletes[0].headers.Authorization, "Bearer access-1")
})

test("unregistering is a no-op when the channel is off or unsupported", async () => {
  await signIn()
  pushFlag = false
  await unregisterDeviceForPush(SCHOOL)

  pushFlag = true
  platformControls().platformOS = "web"
  await unregisterDeviceForPush(SCHOOL)

  assert.deepEqual(
    requests.filter((request) => request.method === "DELETE"),
    [],
  )
})

test("a token that cannot be read skips the delete", async () => {
  await signIn()
  notifications.token = null

  await unregisterDeviceForPush(SCHOOL)

  assert.deepEqual(
    requests.filter((request) => request.method === "DELETE"),
    [],
  )
})

test("a token read that throws is swallowed on sign-out", async () => {
  await signIn()
  notifications.tokenError = new Error("FCM unavailable")

  await unregisterDeviceForPush(SCHOOL)

  assert.deepEqual(
    requests.filter((request) => request.method === "DELETE"),
    [],
  )
})

test("a failed delete never blocks sign-out", async () => {
  await signIn()
  deleteStatus = 500

  // Must resolve: sign-out proceeds locally even when the server rejects.
  await unregisterDeviceForPush(SCHOOL)

  assert.equal(
    requests.filter((request) => request.method === "DELETE").length,
    1,
    "the delete was attempted",
  )
})
