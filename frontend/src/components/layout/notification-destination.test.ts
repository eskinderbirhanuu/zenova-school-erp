import { describe, expect, it } from "vitest"
import { resolveNotificationDestination } from "./notification-destination"

describe("resolveNotificationDestination", () => {
  const studentNotification = {
    notification_type: "student_enrolled",
    reference_type: "student",
    reference_id: "student-id",
  }

  it.each([
    ["ADMIN", "/admin/students/student-id"],
    ["SUPER_ADMIN", "/admin/students/student-id"],
    ["DIRECTOR", "/registrar/students/student-id"],
    ["REGISTRAR", "/registrar/students/student-id"],
  ])("opens a student record for %s", (role, href) => {
    expect(resolveNotificationDestination(studentNotification, role)).toEqual({ href })
  })

  it.each(["TEACHER", "PARENT", "STUDENT"])("does not expose student records to %s", (role) => {
    expect(resolveNotificationDestination(studentNotification, role)).toEqual({
      reason: "You don't have permission to view this student record.",
    })
  })

  it("encodes record IDs before adding them to a route", () => {
    expect(resolveNotificationDestination(
      { reference_type: "student", reference_id: "id/with spaces" },
      "ADMIN",
    )).toEqual({ href: "/admin/students/id%2Fwith%20spaces" })
  })

  it("provides a useful reason when the reference is missing", () => {
    expect(resolveNotificationDestination(
      { notification_type: "student_enrolled", reference_type: "student" },
      "ADMIN",
    )).toEqual({ reason: "This notification doesn't have a linked page." })
  })
})
