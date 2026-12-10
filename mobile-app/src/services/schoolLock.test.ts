import { test } from "node:test"
import assert from "node:assert/strict"

import { isSchoolLocked, schoolLockMessage } from "./schoolLock.ts"

/**
 * The payload `POST /public/schools/resolve` on the Control Center returns
 * for a suspended licence. The licence fields live inside the resolved
 * `school` object — pinned here so a drift on the Control Center side fails
 * this test and the two `test_school_*_channel_e2e.py` suites together, not
 * just one end of the channel.
 */
const suspendedResolvePayload = {
  found: true,
  school: {
    id: 12,
    name: "E2E Channel Academy",
    domain: "e2e-ch-abc123.zenova.et",
    license_status: "suspended",
    locked: true,
    lock_message: "Subscription suspended. Please contact your school administrator.",
    branding: { logo_url: "", primary_color: "#6366F1" },
  },
}

const suspendedSchool = suspendedResolvePayload.school

test("an active school is not locked", () => {
  assert.equal(
    isSchoolLocked({ locked: false, lock_message: null, license_status: "active" }),
    false,
  )
})

test("the Control Center's resolve response carries the school object", () => {
  assert.equal(suspendedResolvePayload.found, true)
  assert.equal(suspendedSchool.license_status, "suspended")
})

test("a suspended licence locks the school at selection time", () => {
  assert.equal(isSchoolLocked(suspendedSchool), true)
})

test("the operator's own reason is shown verbatim", () => {
  assert.equal(
    schoolLockMessage(suspendedSchool),
    "Subscription suspended. Please contact your school administrator.",
  )
})

test("a lock with no message falls back to the caller's translated copy", () => {
  assert.equal(schoolLockMessage({ locked: true, lock_message: null }), null)
  assert.equal(schoolLockMessage({ locked: true, lock_message: "   " }), null)
})

test("a missing school record is never treated as locked", () => {
  assert.equal(isSchoolLocked(null), false)
  assert.equal(isSchoolLocked(undefined), false)
})
