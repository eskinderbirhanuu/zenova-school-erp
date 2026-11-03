import assert from "node:assert/strict"
import { test } from "node:test"

import {
  classifyFleetResult,
  classifyLastSeen,
  classifySchoolsResult,
  classifyStaffLogin,
  fleetSummaryLine,
  fleetWindowLine,
  formatCount,
  isCcUrlUsable,
  normalizeCcUrl,
  parseFleetDashboard,
  parseFleetSchools,
  parseTokenVerify,
  sortSchoolsForDrilldown,
} from "./staffModel.ts"

test("normalizeCcUrl strips scheme, path slashes and whitespace", () => {
  assert.equal(normalizeCcUrl("  https://cc.zenova.et/  "), "cc.zenova.et")
  assert.equal(normalizeCcUrl("HTTP://CC.Zenova.et"), "CC.Zenova.et")
  assert.equal(normalizeCcUrl(""), "")
})

test("isCcUrlUsable accepts hosts and localhost, rejects fragments", () => {
  assert.equal(isCcUrlUsable("cc.zenova.et"), true)
  assert.equal(isCcUrlUsable("localhost:8000"), true)
  assert.equal(isCcUrlUsable(""), false)
  assert.equal(isCcUrlUsable("   "), false)
})

test("classifyStaffLogin maps HTTP outcomes", () => {
  assert.equal(classifyStaffLogin(null), "network")
  assert.equal(classifyStaffLogin(401), "invalid")
  assert.equal(classifyStaffLogin(403), "invalid")
  assert.equal(classifyStaffLogin(429), "rate_limited")
  assert.equal(classifyStaffLogin(200), "ok")
  assert.equal(classifyStaffLogin(500), "network")
})

test("parseFleetDashboard accepts the CC payload and rejects malformed shapes", () => {
  const fleet = parseFleetDashboard({
    total_customers: 12,
    active_licenses: 9,
    online_now: 4,
    online_window_minutes: 120,
  })
  assert.deepEqual(fleet, {
    totalCustomers: 12,
    activeLicenses: 9,
    onlineNow: 4,
    onlineWindowMinutes: 120,
  })
  assert.equal(parseFleetDashboard(null), null)
  assert.equal(parseFleetDashboard("nope"), null)
  assert.equal(parseFleetDashboard({ total_customers: -1 }), null)
  assert.equal(parseFleetDashboard({ total_customers: 1, active_licenses: "x", online_now: 0 }), null)
  // The window is optional; a sane default keeps the caption honest.
  const noWindow = parseFleetDashboard({ total_customers: 1, active_licenses: 1, online_now: 0 })
  assert.equal(noWindow?.onlineWindowMinutes, 120)
})

test("parseTokenVerify accepts only an explicit valid flag", () => {
  assert.equal(parseTokenVerify({ valid: true, email: "a@zenova.et" }), true)
  assert.equal(parseTokenVerify({ valid: false }), false)
  assert.equal(parseTokenVerify(null), false)
  assert.equal(parseTokenVerify("ok"), false)
})

test("classifyFleetResult: a valid 200 payload is ok", () => {
  const body = { total_customers: 3, active_licenses: 2, online_now: 1, online_window_minutes: 120 }
  assert.deepEqual(classifyFleetResult(200, body), {
    kind: "ok",
    fleet: { totalCustomers: 3, activeLicenses: 2, onlineNow: 1, onlineWindowMinutes: 120 },
  })
})

test("classifyFleetResult: 401/403 mean the session is dead", () => {
  assert.deepEqual(classifyFleetResult(401, null), { kind: "expired" })
  assert.deepEqual(classifyFleetResult(403, null), { kind: "expired" })
})

test("classifyFleetResult: network, 5xx and malformed payloads are retryable", () => {
  assert.deepEqual(classifyFleetResult(null, null), { kind: "unavailable" })
  assert.deepEqual(classifyFleetResult(500, null), { kind: "unavailable" })
  assert.deepEqual(classifyFleetResult(200, "junk"), { kind: "unavailable" })
  assert.deepEqual(classifyFleetResult(200, { total_customers: -1 }), { kind: "unavailable" })
})

test("parseFleetSchools accepts the drill-down payload and rejects malformed shapes", () => {
  const schools = parseFleetSchools({
    online_window_minutes: 120,
    schools: [
      {
        id: 1,
        name: "Alpha",
        school_code: "ALP01",
        version: "1.2.3",
        is_active: true,
        last_seen_at: "2026-10-17T09:00:00+00:00",
        online: true,
      },
      { id: 2, name: "Beta", school_code: "BET01", version: "", online: false, last_seen_at: null },
    ],
  })
  assert.deepEqual(schools, [
    {
      id: 1,
      name: "Alpha",
      schoolCode: "ALP01",
      version: "1.2.3",
      online: true,
      lastSeenAt: "2026-10-17T09:00:00+00:00",
    },
    { id: 2, name: "Beta", schoolCode: "BET01", version: "", online: false, lastSeenAt: null },
  ])
  assert.equal(parseFleetSchools(null), null)
  assert.equal(parseFleetSchools("junk"), null)
  assert.equal(parseFleetSchools({ schools: "nope" }), null)
  // One bad row poisons the whole list — safer than silently dropping it.
  assert.equal(parseFleetSchools({ schools: [{ id: "x" }] }), null)
})

test("classifySchoolsResult mirrors classifyFleetResult", () => {
  const body = {
    online_window_minutes: 120,
    schools: [{ id: 1, name: "A", school_code: "A1", version: "1.0.0", online: true, last_seen_at: null }],
  }
  const ok = classifySchoolsResult(200, body)
  assert.equal(ok.kind, "ok")
  assert.equal(ok.kind === "ok" && ok.schools.length === 1, true)
  assert.equal(ok.kind === "ok" && ok.onlineWindowMinutes === 120, true)
  assert.deepEqual(classifySchoolsResult(401, null), { kind: "expired" })
  assert.deepEqual(classifySchoolsResult(403, null), { kind: "expired" })
  assert.deepEqual(classifySchoolsResult(null, null), { kind: "unavailable" })
  assert.deepEqual(classifySchoolsResult(500, null), { kind: "unavailable" })
  assert.deepEqual(classifySchoolsResult(200, "junk"), { kind: "unavailable" })
  assert.deepEqual(classifySchoolsResult(200, { schools: [] }), { kind: "ok", schools: [], onlineWindowMinutes: 120 })
})

test("sortSchoolsForDrilldown puts online first, then most recently heard from", () => {
  const sorted = sortSchoolsForDrilldown([
    { id: 1, name: "Old online", schoolCode: "A", version: "", online: true, lastSeenAt: "2026-10-17T08:00:00+00:00" },
    { id: 2, name: "Never reported", schoolCode: "B", version: "", online: false, lastSeenAt: null },
    { id: 3, name: "Fresh online", schoolCode: "C", version: "", online: true, lastSeenAt: "2026-10-17T10:00:00+00:00" },
    { id: 4, name: "Recent offline", schoolCode: "D", version: "", online: false, lastSeenAt: "2026-10-17T09:00:00+00:00" },
  ])
  assert.deepEqual(
    sorted.map((s) => s.id),
    [3, 1, 4, 2],
  )
  // The input list is never mutated.
  const input = [
    { id: 1, name: "B", schoolCode: "B", version: "", online: false, lastSeenAt: null },
    { id: 2, name: "A", schoolCode: "A", version: "", online: false, lastSeenAt: null },
  ]
  sortSchoolsForDrilldown(input)
  assert.equal(input[0].name, "B")
})

test("classifyLastSeen buckets relative age for i18n", () => {
  const now = Date.parse("2026-10-17T12:00:00Z")
  assert.deepEqual(classifyLastSeen(null, now), { key: "lastSeenNever", count: 0 })
  assert.deepEqual(classifyLastSeen("garbage", now), { key: "lastSeenNever", count: 0 })
  // A timestamp from the future is treated as unreadable, not negative.
  assert.deepEqual(classifyLastSeen("2026-10-17T13:00:00Z", now), { key: "lastSeenNever", count: 0 })
  assert.deepEqual(classifyLastSeen("2026-10-17T11:59:30Z", now), { key: "lastSeenMinutes", count: 1 })
  assert.deepEqual(classifyLastSeen("2026-10-17T11:30:00Z", now), { key: "lastSeenMinutes", count: 30 })
  assert.deepEqual(classifyLastSeen("2026-10-17T10:00:00Z", now), { key: "lastSeenHours", count: 2 })
  assert.deepEqual(classifyLastSeen("2026-10-16T06:00:00Z", now), { key: "lastSeenHours", count: 30 })
  // 47 h stays in hours; 54 h crosses into days.
  assert.deepEqual(classifyLastSeen("2026-10-15T13:00:00Z", now), { key: "lastSeenHours", count: 47 })
  assert.deepEqual(classifyLastSeen("2026-10-15T06:00:00Z", now), { key: "lastSeenDays", count: 2 })
})

const stubT = (key: string) =>
  ({
    fleetSchools: "{count} schools",
    fleetLicenses: "{count} active licenses",
    fleetOnline: "{count} online now",
    fleetWindow: "Presence counted over the last {count} minutes.",
    fleetSchoolsHeading: "Schools",
    fleetNoSchools: "No schools registered yet.",
    schoolOnline: "Online",
    schoolOffline: "Offline",
    lastSeenNever: "Never reported",
    lastSeenMinutes: "{count} min ago",
    lastSeenHours: "{count} h ago",
    lastSeenDays: "{count} d ago",
  })[key] ?? key

test("formatCount substitutes the count placeholder", () => {
  assert.equal(formatCount("{count} schools", 12), "12 schools")
  assert.equal(formatCount("no placeholder", 3), "no placeholder")
  assert.equal(formatCount("{count} schools", 0), "0 schools")
})

test("fleetSummaryLine joins the three counts", () => {
  const fleet = {
    totalCustomers: 12,
    activeLicenses: 9,
    onlineNow: 4,
    onlineWindowMinutes: 120,
  }
  assert.equal(
    fleetSummaryLine(fleet, stubT),
    "12 schools · 9 active licenses · 4 online now",
  )
})

test("fleetWindowLine reports the CC presence window", () => {
  const fleet = {
    totalCustomers: 1,
    activeLicenses: 1,
    onlineNow: 0,
    onlineWindowMinutes: 120,
  }
  assert.equal(
    fleetWindowLine(fleet, stubT),
    "Presence counted over the last 120 minutes.",
  )
})
