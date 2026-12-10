import { test } from "node:test"
import assert from "node:assert/strict"

import { resolveNotificationTarget, resolvePushTarget } from "./deepLink.ts"

const note = (notification_type: string | null, reference_type: string | null = null) => ({
  notification_type,
  reference_type,
})

test("messages always open the inbox on the Messages tab", () => {
  for (const role of [null, "TEACHER", "PARENT", "STUDENT"]) {
    assert.deepEqual(resolveNotificationTarget(role, note("message")), {
      portal: "notifications",
      tab: "messages",
    })
  }
  // The backend sometimes sets only the reference type.
  assert.deepEqual(resolveNotificationTarget("TEACHER", note(null, "message")), {
    portal: "notifications",
    tab: "messages",
  })
})

test("an invoice opens the payer's billing screen, never a teacher's", () => {
  assert.deepEqual(resolveNotificationTarget("STUDENT", note("invoice_created")), {
    portal: "student",
    view: "finance",
  })
  for (const role of ["PARENT", "ADMIN", null]) {
    assert.deepEqual(resolveNotificationTarget(role, note("invoice_created")), {
      portal: "parent",
      view: "invoices",
    })
  }
  // Reference-only payloads (no notification_type) resolve the same way.
  assert.deepEqual(resolveNotificationTarget("PARENT", note(null, "invoice")), {
    portal: "parent",
    view: "invoices",
  })
})

test("exam results land on the marksheet for teachers and the exams tab for students", () => {
  assert.deepEqual(resolveNotificationTarget("TEACHER", note("exam_results")), {
    portal: "teacher",
    view: "marksheet",
  })
  assert.deepEqual(resolveNotificationTarget("STUDENT", note("exam_results")), {
    portal: "student",
    view: "exams",
  })
  assert.deepEqual(resolveNotificationTarget("PARENT", note("exam_results")), {
    portal: "parent",
    view: "dashboard",
  })
  assert.deepEqual(resolveNotificationTarget("TEACHER", note(null, "exam")), {
    portal: "teacher",
    view: "marksheet",
  })
})

test("attendance alerts follow the role", () => {
  assert.deepEqual(resolveNotificationTarget("TEACHER", note("attendance")), {
    portal: "teacher",
    view: "attendance",
  })
  assert.deepEqual(resolveNotificationTarget("STUDENT", note("attendance")), {
    portal: "student",
    view: "dashboard",
  })
  assert.deepEqual(resolveNotificationTarget("PARENT", note("attendance")), {
    portal: "parent",
    view: "dashboard",
  })
})

test("enrolment and announcements have dedicated destinations", () => {
  assert.deepEqual(resolveNotificationTarget("ADMIN", note("student_enrolled")), {
    portal: "student",
    view: "dashboard",
  })
  assert.deepEqual(resolveNotificationTarget("PARENT", note("announcement")), {
    portal: "announcements",
  })
  assert.deepEqual(resolveNotificationTarget("PARENT", note(null, "announcement")), {
    portal: "announcements",
  })
})

test("role names are matched case-insensitively and tolerantly", () => {
  assert.deepEqual(resolveNotificationTarget("teacher", note("attendance")), {
    portal: "teacher",
    view: "attendance",
  })
  assert.deepEqual(resolveNotificationTarget("ROLE_STUDENT", note("exam_results")), {
    portal: "student",
    view: "exams",
  })
})

test("unknown notifications do not navigate anywhere", () => {
  assert.equal(resolveNotificationTarget("PARENT", note("device_login")), null)
  assert.equal(resolveNotificationTarget("PARENT", note("device_review")), null)
  assert.equal(resolveNotificationTarget("PARENT", note(null, null)), null)
  assert.equal(resolveNotificationTarget("PARENT", note("")), null)
})

test("push payloads resolve the types FCM actually sends", () => {
  assert.deepEqual(resolvePushTarget({ type: "message" }), {
    portal: "notifications",
    tab: "messages",
  })
  assert.deepEqual(resolvePushTarget({ type: "invoice_created" }), {
    portal: "parent",
    view: "invoices",
  })
  assert.deepEqual(resolvePushTarget({ type: "exam_results" }), {
    portal: "student",
    view: "exams",
  })
  assert.deepEqual(resolvePushTarget({ type: "attendance" }), {
    portal: "student",
    view: "dashboard",
  })
})

test("unknown or empty push payloads are a no-op instead of a wrong screen", () => {
  assert.equal(resolvePushTarget(undefined), null)
  assert.equal(resolvePushTarget({}), null)
  assert.equal(resolvePushTarget({ type: "" }), null)
  assert.equal(resolvePushTarget({ type: "device_login" }), null)
  // A falsy non-string type (numeric 0) must not be coerced into a match.
  assert.equal(resolvePushTarget({ type: 0 }), null)
})
