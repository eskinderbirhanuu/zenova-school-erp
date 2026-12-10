/**
 * The licence lock, in one place.
 *
 * The Control Center decides whether a school may serve its users (its licence
 * can be suspended, revoked or expired) and reports that decision with the
 * school's public configuration. Before this rule existed the app walked a
 * parent into a login that failed on every call; now the school is refused at
 * selection time, with the operator's own reason when they wrote one.
 *
 * Kept free of imports so it can be unit-tested with plain `node --test` and
 * reused by any screen that resolves a school.
 */

/** The licence fields a resolved school carries from the Control Center. */
export interface LicensableSchool {
  locked?: boolean | null
  lock_message?: string | null
  license_status?: string | null
}

/** True when the Control Center says this school may not serve its users. */
export function isSchoolLocked(school: LicensableSchool | null | undefined): boolean {
  return Boolean(school && school.locked)
}

/**
 * The operator's reason, when they supplied one. Returns null for a lock with no
 * message, so the caller falls back to its own translated copy.
 */
export function schoolLockMessage(school: LicensableSchool | null | undefined): string | null {
  const message = (school?.lock_message ?? "").trim()
  return message.length > 0 ? message : null
}
