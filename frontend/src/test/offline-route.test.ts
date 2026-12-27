import { describe, it, expect } from "vitest"
import { PUBLIC_ROUTES } from "@/config/roles"

const isPublic = (path: string) =>
  PUBLIC_ROUTES.some((r) => path === r || path.startsWith(r + "/"))

describe("public routes", () => {
  it("lets the offline page load without a login cookie", () => {
    expect(isPublic("/offline")).toBe(true)
  })

  it("keeps login reachable and protected areas still protected", () => {
    expect(isPublic("/login")).toBe(true)
    expect(isPublic("/parent")).toBe(false)
    expect(isPublic("/student/dashboard")).toBe(false)
    expect(isPublic("/offlinex")).toBe(false)
  })
})
