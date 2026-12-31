import { test } from "node:test"
import assert from "node:assert/strict"

import {
  canOpenPortal,
  isStaffRole,
  isSupportedRole,
  normalizeRole,
  portalsForRole,
  supportedRole,
} from "./roleRouting.ts"

test("normalizes role names", () => {
  assert.equal(normalizeRole(" teacher "), "TEACHER")
  assert.equal(normalizeRole(null), "")
  assert.equal(normalizeRole(undefined), "")
})

test("recognises the four APU roles", () => {
  assert.equal(supportedRole("TEACHER"), "TEACHER")
  assert.equal(supportedRole("parent"), "PARENT")
  assert.equal(supportedRole("Student"), "STUDENT")
  assert.equal(supportedRole("director"), "DIRECTOR")
  assert.equal(supportedRole("ADMIN"), null)
  assert.equal(supportedRole("REGISTRAR"), null)
  assert.equal(supportedRole(null), null)
})

test("isSupportedRole guards unknown and staff roles", () => {
  assert.equal(isSupportedRole("TEACHER"), true)
  assert.equal(isSupportedRole("DIRECTOR"), true)
  assert.equal(isSupportedRole("ADMIN"), false)
  assert.equal(isSupportedRole(""), false)
})

test("each role only exposes its own experience", () => {
  assert.deepEqual(portalsForRole("PARENT"), [
    "parent",
    "announcements",
    "notifications",
    "security",
  ])
  assert.ok(portalsForRole("TEACHER").includes("teacher"))
  assert.ok(!portalsForRole("TEACHER").includes("parent"))
  assert.ok(!portalsForRole("STUDENT").includes("teacher"))
  assert.deepEqual(portalsForRole("DIRECTOR"), ["director", "announcements", "notifications", "security"])
})

test("unknown roles get only the common portals (no role experience)", () => {
  assert.deepEqual(portalsForRole("ADMIN"), ["announcements", "notifications", "security"])
  assert.deepEqual(portalsForRole(null), ["announcements", "notifications", "security"])
})

test("canOpenPortal refuses cross-role deep links", () => {
  assert.equal(canOpenPortal("TEACHER", "teacher"), true)
  assert.equal(canOpenPortal("TEACHER", "parent"), false)
  assert.equal(canOpenPortal("PARENT", "student"), false)
  assert.equal(canOpenPortal("ADMIN", "teacher"), false)
  assert.equal(canOpenPortal("ADMIN", "director"), false)
  assert.equal(canOpenPortal("DIRECTOR", "director"), true)
  assert.equal(canOpenPortal("DIRECTOR", "parent"), false)
  assert.equal(canOpenPortal("ADMIN", "announcements"), true)
})

test("staff hints cover the administrative role families", () => {
  assert.equal(isStaffRole("SCHOOL_ADMIN"), true)
  assert.equal(isStaffRole("finance"), true)
  assert.equal(isStaffRole("TEACHER"), false)
  assert.equal(isStaffRole(null), false)
})
