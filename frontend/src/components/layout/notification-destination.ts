export interface NotificationLink {
  notification_type?: string | null
  reference_type?: string | null
  reference_id?: string | null
}

export type NotificationDestination =
  | { href: string }
  | { reason: string }

export function resolveNotificationDestination(
  notification: NotificationLink,
  role: string | undefined,
): NotificationDestination {
  const referenceId = notification.reference_id
  const referenceType = notification.reference_type?.toLowerCase()
  const normalizedRole = role?.toUpperCase()

  if (!referenceId || !referenceType) {
    return { reason: "This notification doesn't have a linked page." }
  }

  const id = encodeURIComponent(referenceId)

  if (referenceType === "student") {
    if (normalizedRole === "ADMIN" || normalizedRole === "SUPER_ADMIN") {
      return { href: `/admin/students/${id}` }
    }
    if (normalizedRole === "DIRECTOR" || normalizedRole === "REGISTRAR") {
      return { href: `/registrar/students/${id}` }
    }
    return { reason: "You don't have permission to view this student record." }
  }

  if (referenceType === "invoice" && normalizedRole === "PARENT") {
    return { href: `/parent/payments?invoice_id=${id}` }
  }

  if (referenceType === "exam" && normalizedRole === "PARENT") {
    return { href: `/parent/results?exam_id=${id}` }
  }

  if (referenceType === "exam" && normalizedRole === "STUDENT") {
    return { href: `/student/results?exam_id=${id}` }
  }

  return { reason: "This notification doesn't have a page available for your account." }
}
