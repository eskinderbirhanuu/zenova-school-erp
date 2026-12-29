/**
 * Pure rules for the partner feed and the strip visibility.
 *
 * The strip is for children as much as for adults, so these tests pin the
 * privacy/safety defaults: https-only links, inactive/expired items dropped,
 * unknown fields ignored, length limits, `show_to_students` default false, and
 * the "hide for today" expiry.
 */
import { test } from "node:test"
import assert from "node:assert/strict"

import {
  PARTNER_HIDE_FOR_MS,
  PARTNER_LIMITS,
  canShowPartnerStrip,
  isHttpsUrl,
  isPartnerStripHidden,
  sanitizePartner,
  sanitizePartnerFeed,
} from "./partners.ts"

const NOW = Date.parse("2026-12-29T09:00:00.000Z")

test("https-only links are accepted; http, javascript and junk are dropped", () => {
  assert.equal(isHttpsUrl("https://partner.example"), true)
  assert.equal(isHttpsUrl("https://partner.example/logo.png"), true)
  assert.equal(isHttpsUrl("http://partner.example"), false)
  assert.equal(isHttpsUrl("javascript:alert(1)"), false)
  assert.equal(isHttpsUrl("data:image/png;base64,AAAA"), false)
  assert.equal(isHttpsUrl("not a url"), false)
  assert.equal(isHttpsUrl(null), false)
})

test("inactive and out-of-schedule partners are ignored on the client", () => {
  assert.equal(sanitizePartner({ name: "Off", active: false }, NOW), null)
  assert.equal(sanitizePartner({ name: "Later", start_at: "2026-12-30T00:00:00Z" }, NOW), null)
  assert.equal(sanitizePartner({ name: "Done", end_at: "2026-12-28T00:00:00Z" }, NOW), null)
  const live = sanitizePartner({ name: "Live", active: true, start_at: "2026-12-01T00:00:00Z", end_at: "2027-01-01T00:00:00Z" }, NOW)
  assert.deepEqual(live, { name: "Live" })
  assert.equal(sanitizePartner({ name: "   " }, NOW), null)
  assert.equal(sanitizePartner("nope", NOW), null)
})

test("fields are trimmed and length-limited, unknown fields dropped, links https-only", () => {
  const longName = "A".repeat(200)
  const partner = sanitizePartner(
    {
      name: `  ${longName}  `,
      tagline: ` ${"t".repeat(300)} `,
      description: "d".repeat(900),
      logo: "https://cdn.example/logo.png",
      url: "http://insecure.example",
      internal_notes: "secret",
      created_by: "admin",
    },
    NOW,
  )
  assert.ok(partner)
  assert.equal(partner.name.length, PARTNER_LIMITS.name)
  assert.equal(partner.tagline?.length, PARTNER_LIMITS.tagline)
  assert.equal(partner.description?.length, PARTNER_LIMITS.description)
  assert.equal(partner.logo, "https://cdn.example/logo.png")
  assert.equal(partner.url, undefined, "http link dropped")
  assert.deepEqual(Object.keys(partner).sort(), ["description", "logo", "name", "tagline"], "unknown fields dropped")
})

test("sort_order orders the list and the list is capped", () => {
  const feed = sanitizePartnerFeed(
    {
      partners: [
        { name: "Third", sort_order: 20 },
        { name: "First", sort_order: 1 },
        { name: "Second", sort_order: 10 },
      ],
    },
    NOW,
  )
  assert.deepEqual(feed.partners.map((p) => p.name), ["First", "Second", "Third"])
  assert.equal(feed.showToStudents, false)

  const many = sanitizePartnerFeed(
    { partners: Array.from({ length: 40 }, (_, i) => ({ name: `P${i}` })) },
    NOW,
  )
  assert.equal(many.partners.length, PARTNER_LIMITS.partners)
})

test("show_to_students defaults to false and needs an explicit true", () => {
  assert.equal(sanitizePartnerFeed({ partners: [] }, NOW).showToStudents, false)
  assert.equal(sanitizePartnerFeed({ partners: [], show_to_students: "true" }, NOW).showToStudents, false)
  assert.equal(sanitizePartnerFeed({ partners: [], show_to_students: 1 }, NOW).showToStudents, false)
  assert.equal(sanitizePartnerFeed({ partners: [], show_to_students: true }, NOW).showToStudents, true)
})

test("malformed feeds never throw and never invent partners", () => {
  for (const raw of [null, undefined, "nope", 42, {}, { partners: "nope" }, { partners: [null, 1, "x"] }]) {
    assert.deepEqual(sanitizePartnerFeed(raw, NOW), { partners: [], showToStudents: false })
  }
  // A legacy bare array is still accepted.
  assert.deepEqual(sanitizePartnerFeed([{ name: "Chapa" }], NOW).partners, [{ name: "Chapa" }])
})

test("hide-for-today: only a future timestamp hides the strip; 24 h later it is back", () => {
  const now = 1_000_000
  assert.equal(isPartnerStripHidden(null, now), false)
  assert.equal(isPartnerStripHidden(undefined, now), false)
  assert.equal(isPartnerStripHidden("garbage", now), false)
  assert.equal(isPartnerStripHidden(now + PARTNER_HIDE_FOR_MS, now), true)
  assert.equal(isPartnerStripHidden(String(now + PARTNER_HIDE_FOR_MS), now), true)
  assert.equal(isPartnerStripHidden(now, now), false, "expiry is inclusive")
  assert.equal(isPartnerStripHidden(now - 1, now), false)
})

test("strip visibility: school/login/home only; never keyboard, MFA, update or portals; students off by default", () => {
  const base = { now: NOW }
  assert.equal(canShowPartnerStrip({ ...base, screen: "school" }), true)
  assert.equal(canShowPartnerStrip({ ...base, screen: "login" }), true)
  assert.equal(canShowPartnerStrip({ ...base, screen: "home", roleName: "PARENT" }), true)
  assert.equal(canShowPartnerStrip({ ...base, screen: "home", roleName: "TEACHER" }), true)
  assert.equal(canShowPartnerStrip({ ...base, screen: "home", roleName: "REGISTRAR" }), true)

  // Minors: off by default, on only with the Control Center flag.
  assert.equal(canShowPartnerStrip({ ...base, screen: "home", roleName: "STUDENT" }), false)
  assert.equal(canShowPartnerStrip({ ...base, screen: "home", roleName: "student", showToStudents: false }), false)
  assert.equal(canShowPartnerStrip({ ...base, screen: "home", roleName: "STUDENT", showToStudents: true }), true)
  assert.equal(canShowPartnerStrip({ ...base, screen: "home", roleName: null }), false)

  // Never on these screens.
  for (const screen of ["mfa", "update", "staffLogin", "staffDashboard", "portal"] as const) {
    assert.equal(canShowPartnerStrip({ ...base, screen, roleName: "PARENT" }), false, screen)
  }

  // Keyboard open or hidden for today.
  assert.equal(canShowPartnerStrip({ ...base, screen: "school", keyboardVisible: true }), false)
  assert.equal(canShowPartnerStrip({ ...base, screen: "login", hiddenUntil: NOW + 1000 }), false)
  assert.equal(canShowPartnerStrip({ ...base, screen: "login", hiddenUntil: NOW - 1 }), true)
})
