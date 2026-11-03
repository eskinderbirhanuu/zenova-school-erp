// ZEN-008 — page authorisation must derive roles from the signed session token.
//
// Before this change the middleware read `user_role` / `user_roles`, and
// `auth-context.tsx` wrote `user_role` from JavaScript. Setting
// `document.cookie = "user_role=ADMIN"` was therefore enough to be routed into
// the admin area (the API still rejected data calls, but the UI shell rendered).
import { readFileSync } from "node:fs"
import { resolve } from "node:path"

import { describe, expect, it } from "vitest"

import { decodeJwtPayload, rolesFromAccessToken } from "../lib/session-roles"

/** Build a JWT-shaped token. The signature is irrelevant: the middleware never
 *  verifies it, and the API does — independently. */
function token(payload: Record<string, unknown>): string {
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value))
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "")
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}.signature`
}

describe("rolesFromAccessToken", () => {
  it("returns every role for a multi-role account", () => {
    expect(rolesFromAccessToken(token({ sub: "u1", roles: ["DIRECTOR", "TEACHER"] }))).toEqual([
      "DIRECTOR",
      "TEACHER",
    ])
  })

  it("falls back to the singular claim for tokens minted before roles existed", () => {
    expect(rolesFromAccessToken(token({ sub: "u1", role: "TEACHER" }))).toEqual(["TEACHER"])
  })

  it("prefers the list and de-duplicates it", () => {
    expect(rolesFromAccessToken(token({ role: "STUDENT", roles: ["ADMIN", "ADMIN"] }))).toEqual([
      "ADMIN",
    ])
  })

  it("returns nothing when the token carries no role at all", () => {
    expect(rolesFromAccessToken(token({ sub: "u1" }))).toEqual([])
  })

  it("returns nothing for a missing, malformed or truncated token", () => {
    expect(rolesFromAccessToken(undefined)).toEqual([])
    expect(rolesFromAccessToken(null)).toEqual([])
    expect(rolesFromAccessToken("")).toEqual([])
    expect(rolesFromAccessToken("not-a-jwt")).toEqual([])
    expect(rolesFromAccessToken("a.b")).toEqual([])
    expect(rolesFromAccessToken("a.!!!not-base64!!!.c")).toEqual([])
  })

  it("ignores non-string entries instead of trusting them", () => {
    expect(rolesFromAccessToken(token({ roles: ["ADMIN", 42, null, ""] }))).toEqual(["ADMIN"])
  })

  it("handles payloads that need base64url padding", () => {
    // "DIRECTOR" forces a longer payload; padding must not break decoding.
    expect(rolesFromAccessToken(token({ sub: "u", roles: ["DIRECTOR"] }))).toEqual(["DIRECTOR"])
  })

  it("decodes non-ASCII payloads (Amharic names in a token)", () => {
    expect(decodeJwtPayload(token({ sub: "u", name: "ትምህርት ቤት" }))?.name).toBe("ትምህርት ቤት")
  })

  it("takes only the token — a forged role cookie cannot influence it", () => {
    // The signature of the helper is the guarantee: there is no cookie argument.
    expect(rolesFromAccessToken.length).toBe(1)
    expect(rolesFromAccessToken(token({ roles: ["STUDENT"] }))).toEqual(["STUDENT"])
  })
})

describe("middleware behaviour with a forged role cookie", () => {
  async function runMiddleware(url: string, cookie: string) {
    const { NextRequest } = await import("next/server")
    const { proxy } = await import("../proxy")
    const request = new NextRequest(url, { headers: { cookie } })
    return proxy(request)
  }

  it("routes a TEACHER away from /admin even if user_role says ADMIN", async () => {
    const forged = [
      `access_token=${token({ sub: "u1", roles: ["TEACHER"] })}`,
      "user_role=ADMIN",
      "user_roles=ADMIN",
    ].join("; ")
    const response = await runMiddleware("http://localhost/admin/students", forged)
    // Not a pass-through into the admin tree: it redirects to the teacher area.
    const location = response.headers.get("location")
    expect(location).toBeTruthy()
    expect(location).not.toContain("/admin")
    expect(location).toContain("/teacher")
  })

  it("lets the token's own ADMIN role through", async () => {
    const legit = `access_token=${token({ sub: "u1", roles: ["ADMIN"] })}`
    const response = await runMiddleware("http://localhost/admin/students", legit)
    expect(response.headers.get("location")).toBeNull()
  })

  it("ignores user_role when the token carries no role at all", async () => {
    const cookie = `access_token=${token({ sub: "u1" })}; user_role=ADMIN`
    const response = await runMiddleware("http://localhost/admin/students", cookie)
    const location = response.headers.get("location")
    expect(location).toContain("/login")
  })
})

describe("middleware source no longer trusts the role cookie", () => {
  const middleware = readFileSync(resolve(process.cwd(), "src/proxy.ts"), "utf8")
  const authContext = readFileSync(
    resolve(process.cwd(), "src/services/auth-context.tsx"),
    "utf8",
  )

  it("does not read user_role / user_roles for authorisation", () => {
    expect(middleware).not.toMatch(/cookies\.get\(\s*["']user_role["']/)
    expect(middleware).not.toMatch(/cookies\.get\(\s*["']user_roles["']/)
  })

  it("derives roles from the access token", () => {
    expect(middleware).toContain("rolesFromAccessToken")
    expect(middleware).toContain('cookies.get("access_token")')
  })

  it("no longer writes user_role from the browser", () => {
    expect(authContext).not.toMatch(/document\.cookie\s*=\s*`user_role=/)
    expect(authContext).not.toMatch(/document\.cookie\s*=\s*["']user_role=/)
  })
})
