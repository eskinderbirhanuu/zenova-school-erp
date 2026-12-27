import { readdirSync, readFileSync } from "fs"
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
// - "/design" — the dev-only design-system gallery. Its own docstring says it is
//   reachable by URL only (Playwright screenshots per theme); nobody links to it
//   from the product.
// - The rest of the legacy "(legacy)" route-group tree (including all of
//   /academic except the audited /academic/exams from §10.34): unreviewed
//   legacy pages deliberately kept behind the gate until they are walked.
const INTENTIONALLY_UNREACHABLE: string[] = [
  "/",
  "/dashboard",
  "/design",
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

// ── Inbound-link guard (ZEN-011) ─────────────────────────────────────────────
//
// The test above proves a role *could* open a page; it does not prove any UI
// links to it. ZEN-011 found four fully implemented pages with zero inbound
// links — the backup UI and the password-recovery workflow were invisible to
// operators. This guard extracts every link target in the app (nav entries,
// `href` props and objects, `router.push/replace`, `redirect`) and asserts each
// modern, non-public page is the target of at least one of them. Legacy
// `(legacy)` pages are excluded — ZEN-024 tracks that tree separately.
const SRC_DIR = join(__dirname, "..")

function collectSourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === "test") continue
      collectSourceFiles(p, out)
    } else if (/\.tsx?$/.test(entry.name)) out.push(p)
  }
  return out
}

const LINK_PATTERNS = [
  /\bhref\s*[:=]\s*["'`]([^"'`\s]+)/g, // href="/x" | href: "/x" | href=`/x`
  /\bhref\s*[:=]\s*\{\s*["'`]([^"'`\s]+)/g, // href={"/x"}
  /\.(?:push|replace)\(\s*["'`]([^"'`\s]+)/g, // router.push("/x")
  /\bredirect\(\s*["'`]([^"'`\s]+)/g,
]

type LinkTarget = { target: string; file: string }

function collectLinkTargets(): LinkTarget[] {
  const targets: LinkTarget[] = []
  for (const file of collectSourceFiles(SRC_DIR)) {
    const source = readFileSync(file, "utf8")
    for (const pattern of LINK_PATTERNS) {
      for (const match of source.matchAll(pattern)) {
        if (match[1].startsWith("/")) targets.push({ target: match[1], file })
      }
    }
  }
  return targets
}

// Entry points that nothing in the app is expected to link to: group roots that
// immediately redirect to their dashboard, and the payment-gateway return URLs
// the provider redirects the payer back to.
const EXTERNAL_ENTRY_ROUTES: string[] = [
  "/parent/payment/success",
  "/parent/payment/failed",
]

// Genuinely unlinked detail pages found by this guard (2026-10-27), beyond the
// four ZEN-011 routes. Wiring them needs a UI decision on the parent list page,
// so they are tracked here instead of being silently unasserted. Remove an
// entry once a list/detail link exists.
const INTENTIONALLY_UNLINKED: string[] = [
  "/admin/report-cards/:cardId", // list page renders no row action or link
  "/registrar/students/:id/edit", // no edit entry point on the students list
]

// A page that immediately redirects (e.g. `/admin` → `/admin/dashboard`) is an
// entry point, not a destination: nothing should link to it. Real pages that
// call `redirect()` inside a guard still return JSX, so they stay asserted.
function isRedirectStub(file: string): boolean {
  const source = readFileSync(file, "utf8")
  return source.includes("redirect(") && !/return\s*[(<]/.test(source)
}

// "[id]" routes and "${...}" / ":param" link targets are all wildcards.
function pathSegments(path: string): string[] {
  return path
    .split("/")
    .filter(Boolean)
    .map((s) => (s.startsWith(":") || s.includes("${") ? "*" : s))
}

function linksTo(route: string, pageFile: string, targets: LinkTarget[]): boolean {
  const routeSegs = pathSegments(route)
  return targets.some(({ target, file }) => {
    if (file === pageFile) return false
    const targetSegs = pathSegments(target)
    if (targetSegs.length !== routeSegs.length) return false
    return routeSegs.every(
      (seg, i) => seg === "*" || targetSegs[i] === "*" || seg === targetSegs[i],
    )
  })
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

  it("every modern non-public page has at least one inbound link (ZEN-011)", () => {
    const targets = collectLinkTargets()
    const orphans = pages
      .filter(
        (p) =>
          !isPublic(p.route) &&
          !isIntentionallyUnreachable(p.route) &&
          !p.file.includes("(legacy)") &&
          !EXTERNAL_ENTRY_ROUTES.includes(p.route) &&
          !INTENTIONALLY_UNLINKED.includes(p.route) &&
          !isRedirectStub(p.file),
      )
      .filter((p) => !linksTo(p.route, p.file, targets))
      .map((p) => p.route)

    expect(
      orphans,
      "These pages exist but no nav entry, href or router.push reaches them — " +
        "either link them or delete them deliberately:",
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
