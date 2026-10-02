import { readdirSync } from "fs"
import { join } from "path"

import { describe, expect, it } from "vitest"

import { PUBLIC_ROUTES, ROLE_PREFIXES, ROLE_DASHBOARD, ROUTE_GROUP_ACCESS } from "@/config/roles"

// §10.35 — route-reachability guard.
//
// §10.34 found that /(legacy)/academic/exams was fully coded yet invisible: no
// entry in ROLE_PREFIXES covered its path, so proxy.ts bounced every visit to
// the role dashboard and no nav linked it. Nothing would have caught that.
// This test walks every page.tsx in the app router and asserts each resulting
// route is either PUBLIC, reachable by at least one role's prefixes, or listed
// in INTENTIONALLY_UNREACHABLE below. A new page that nobody can reach fails
// CI instead of shipping invisible.

const APP_DIR = join(__dirname, "..", "app")

// Routes deliberately kept unreachable (reviewed — do not grow casually).
// - "/" — the root page is handled by proxy.ts before the gate (redirects to
//   the best dashboard or login), so the gate never applies to it.
// - "/dashboard" — §10.35 finding: a legacy overview duplicate of the role
//   dashboards (src/app/dashboard/page.tsx) that no role can reach and no nav
//   links. Unwired on purpose; delete it or wire it, but flag it here.
// - The rest of the legacy "(legacy)" route-group tree (including all of
//   /academic except the audited /academic/exams from §10.34): unreviewed
//   legacy pages deliberately kept behind the gate until they are walked.
const INTENTIONALLY_UNREACHABLE: string[] = [
  "/",
  "/dashboard",
  "/academic",
  "/bulk-import",
  "/calendar",
  "/communications",
  "/payroll-budget",
  "/procurement",
  "/reports",
  "/settings",
  "/users",
]

type PageFile = { file: string; route: string }

function collectPageFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name)
    if (entry.isDirectory()) collectPageFiles(p, out)
    else if (/^page\.tsx?$/.test(entry.name)) out.push(p)
  }
  return out
}

// Filesystem path -> URL pathname. Route groups "(x)" never appear in URLs;
// "page.tsx" is dropped; dynamic "[param]" segments become ":param" (a static
// ancestor segment still anchors canAccessRoute's startsWith match, and there
// are no dynamic segments at the app root).
function toRoute(file: string): string {
  const segments = file
    .replace(/\\/g, "/")
    .split("/app/")[1]
    .split("/")
    .filter(Boolean)
    .filter((s) => !s.startsWith("("))
    .filter((s) => !/^page\.tsx?$/.test(s))
    .map((s) =>
      s
        .replace(/^\[\.\.\..*\]$/, "**")
        .replace(/^\[\[(.*)\]\]$/, ":$1")
        .replace(/^\[(.*)\]$/, ":$1"),
    )
  return "/" + segments.join("/")
}

function isPublic(route: string): boolean {
  return PUBLIC_ROUTES.some((r) => route === r || route.startsWith(r + "/"))
}

function reachableBySomeRole(route: string): boolean {
  return Object.values(ROLE_PREFIXES).some((prefixes) =>
    prefixes.some((prefix) => route.startsWith(prefix)),
  )
}

function isIntentionallyUnreachable(route: string): boolean {
  return INTENTIONALLY_UNREACHABLE.some((r) => route === r || route.startsWith(r + "/"))
}

describe("route reachability (§10.35)", () => {
  const pages: PageFile[] = collectPageFiles(APP_DIR)
    .map((file) => ({ file, route: toRoute(file) }))
    .sort((a, b) => a.route.localeCompare(b.route))

  it("found a plausible number of pages", () => {
    expect(pages.length).toBeGreaterThan(100)
  })

  it("every page route is public, reachable by a role, or intentionally unreachable", () => {
    const orphans = pages
      .filter(
        (p) =>
          !isPublic(p.route) &&
          !reachableBySomeRole(p.route) &&
          !isIntentionallyUnreachable(p.route),
      )
      .map((p) => p.route)

    expect(
      orphans,
      "These page routes cannot be reached by ANY role (proxy.ts bounces them " +
        "to the dashboard). Add a ROLE_PREFIXES entry, make them public, or " +
        "allowlist them in INTENTIONALLY_UNREACHABLE with a reason.",
    ).toEqual([])
  })

  it("every route group with pages has a dashboard or is public", () => {
    const topSegments = new Set(pages.map((p) => "/" + p.route.split("/")[1]))
    const missing = [...topSegments].filter((top) => {
      const group = top.slice(1)
      // A dashboard for the group exists if any dashboard URL is the group
      // itself or lives under it (ROLE_DASHBOARD values are full paths).
      if (Object.values(ROLE_DASHBOARD).some((d) => d === top || d.startsWith(top + "/"))) return false
      if (isPublic(top)) return false
      // A group with no ROUTE_GROUP_ACCESS entry and no dashboard is fine only
      // if none of its pages are reachable — the main test above covers that.
      return Object.keys(ROUTE_GROUP_ACCESS).includes(group)
    })
    expect(missing).toEqual([])
  })
})
