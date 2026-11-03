/**
 * A fake school backend for screen tests.
 *
 * A screen loads through `apiGet`/`apiPost`, which need two things a unit test
 * cannot provide: an authenticated session and a reachable server. This module
 * installs both — a `fetch` replacement routed by method + path, and the stored
 * session those helpers read — and records every request so a test can assert
 * what the screen actually sent.
 *
 * Routes are keyed `"METHOD /path"` and matched by longest prefix, so a single
 * `"GET /notifications"` entry serves the list, the filtered list and anything
 * else under that path. An unstated path answers 404 with the missed route in
 * the body, which makes a typo obvious instead of looking like an empty screen.
 */

import { clearCsrfCache } from "../../src/services/api.ts"
import { setStoredSchoolUrl, setStoredSession } from "../../src/services/storage.ts"

export interface RecordedRequest {
  method: string
  /** Path below `/api/v1`, query string included. */
  path: string
  body: unknown
  /** Request headers as sent (e.g. `X-Idempotency-Key`, `X-CSRF-Token`). */
  headers: Record<string, string>
}

export interface Reply {
  status?: number
  body?: unknown
  /**
   * Extra response headers. The login endpoints set their session through
   * `set-cookie`, so a test that exercises a real sign-in has to return them.
   */
  headers?: Record<string, string>
}

export type RouteHandler = (request: RecordedRequest) => Reply | Promise<Reply>

export interface BackendStub {
  /** Every request the screen made, in order. */
  requests: RecordedRequest[]
  /** Add or replace a route mid-test (e.g. to make a retry succeed). */
  route(method: string, path: string, handler: RouteHandler): void
  /** Requests for a method under a path prefix, in order. */
  requestsTo(method: string, pathPrefix: string): RecordedRequest[]
  restore(): void
}

/** The default school every test signs in against. */
export const TEST_SCHOOL = "https://school.test"

const CSRF_PATH = "/auth/csrf-token"
const CSRF_TOKEN = "csrf-test-token"

/** Clear the in-memory store between tests (the SecureStore stub publishes this). */
export function resetMobileStore(): void {
  ;(globalThis as unknown as { __zenovaSecureStoreReset?: () => void }).__zenovaSecureStoreReset?.()
}

/**
 * Sign a test user in so `apiGet`/`apiPost` have a session to send. Call after
 * `resetMobileStore()`.
 */
export async function signInForTest(baseUrl = TEST_SCHOOL): Promise<string> {
  await setStoredSchoolUrl(baseUrl)
  await setStoredSession("access-test-1", "refresh-test-1", {
    schoolUrl: baseUrl,
    userId: "user-test-1",
    roleName: "PARENT",
  })
  return baseUrl
}

/** A paginated payload, shaped like the backend's list endpoints. */
export function page<T>(items: T[]): {
  items: T[]
  total: number
  page: number
  page_size: number
  total_pages: number
} {
  return {
    items,
    total: items.length,
    page: 1,
    page_size: 50,
    total_pages: items.length > 0 ? 1 : 0,
  }
}

function respond(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  })
}

/** Flatten whatever `fetch` was given as headers into a plain map. */
function parseHeaders(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  if (!raw) return out
  if (typeof Headers !== "undefined" && raw instanceof Headers) {
    raw.forEach((value, key) => { out[key] = value })
    return out
  }
  if (Array.isArray(raw)) {
    for (const [key, value] of raw as [string, string][]) out[key] = String(value)
    return out
  }
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (value !== undefined && value !== null) out[key] = String(value)
  }
  return out
}

/** Split a request into the shape the stub routes on. */
function parseRequest(input: unknown, init?: unknown): RecordedRequest {
  const url = String(input)
  const marker = url.indexOf("/api/v1")
  const path = marker === -1 ? url : url.slice(marker + "/api/v1".length)
  const options = (init ?? {}) as { method?: string; body?: unknown; headers?: unknown }
  return {
    method: (options.method ?? "GET").toUpperCase(),
    path,
    body: typeof options.body === "string" ? JSON.parse(options.body) : undefined,
    headers: parseHeaders(options.headers),
  }
}

/**
 * Install the fake backend. Always `restore()` it (a `finally` or `afterEach`):
 * leaving a stub in place silently affects every later test in the file.
 */
export function installBackendStub(routes: Record<string, RouteHandler> = {}): BackendStub {
  clearCsrfCache()

  const table = new Map(Object.entries(routes))
  const requests: RecordedRequest[] = []
  const realFetch = globalThis.fetch

  const findHandler = (method: string, path: string): RouteHandler | undefined => {
    let best: { length: number; handler: RouteHandler } | undefined
    for (const [key, handler] of table) {
      const space = key.indexOf(" ")
      if (key.slice(0, space) !== method) continue
      const routePath = key.slice(space + 1)
      if (!path.startsWith(routePath)) continue
      if (!best || routePath.length > best.length) best = { length: routePath.length, handler }
    }
    return best?.handler
  }

  globalThis.fetch = (async (input: unknown, init?: unknown) => {
    const request = parseRequest(input, init)
    requests.push(request)

    // CSRF is infrastructure, not subject matter: answer it unless a test
    // deliberately stubs it.
    if (request.method === "GET" && request.path === CSRF_PATH && !findHandler("GET", CSRF_PATH)) {
      return respond({ csrf_token: CSRF_TOKEN })
    }

    const handler = findHandler(request.method, request.path)
    if (!handler) {
      return respond({ detail: `No stub for ${request.method} ${request.path}` }, 404)
    }

    const reply = await handler(request)
    return respond(reply.body ?? {}, reply.status ?? 200, reply.headers)
  }) as typeof fetch

  return {
    requests,
    route(method, path, handler) {
      table.set(`${method.toUpperCase()} ${path}`, handler)
    },
    requestsTo(method, pathPrefix) {
      const wanted = method.toUpperCase()
      return requests.filter(
        (request) => request.method === wanted && request.path.startsWith(pathPrefix),
      )
    },
    restore() {
      globalThis.fetch = realFetch
    },
  }
}
