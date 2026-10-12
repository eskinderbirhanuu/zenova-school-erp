import { apiGet, ApiError, SessionExpiredError } from "./api"
import {
  isScannableReferenceType,
  parseQrPayload,
  rejectReasonFromMessage,
  type QrRejectReason,
} from "./qrPayload"

/**
 * QR card scanning (teacher workflow).
 *
 * Flow, and why it is two calls:
 *  1. `GET /api/v1/qr/{uuid}` — the backend's card validation (active + not
 *     expired). This endpoint is unauthenticated and **not** school-scoped, so
 *     a `valid: true` here says nothing about tenancy.
 *  2. `GET /api/v1/students/{reference_id}` — school-scoped (404 outside the
 *     caller's school) and ownership-gated. This is what actually enforces that
 *     a scanned card belongs to *this* school and that the caller may see it.
 *
 * That second call is why a card from another school is reported as
 * `wrong_school` rather than being silently accepted.
 */

export interface ScannedStudent {
  id: string
  studentId: string
  fullName: string
  gradeName: string | null
  sectionName: string | null
  photoUrl: string | null
  status: string | null
}

export type QrScanOutcome =
  | { status: "valid"; uuid: string; student: ScannedStudent }
  | { status: "malformed"; reason: string }
  | { status: "rejected"; reason: QrRejectReason }
  | { status: "wrong_type"; referenceType: string }
  | { status: "wrong_school" }
  | { status: "offline" }
  | { status: "expired_session" }
  | { status: "error"; message: string }

interface QrValidateResponse {
  valid: boolean
  reference_type?: string | null
  reference_id?: string | null
  message: string
}

interface StudentResponse {
  id: string
  student_id: string
  first_name: string
  middle_name?: string | null
  last_name: string
  grade_name?: string | null
  section_name?: string | null
  photo_url?: string | null
  status?: string | null
}

/** fetch() rejects with a TypeError when the host is unreachable. */
export function isNetworkFailure(error: unknown): boolean {
  return error instanceof TypeError
}

function fullNameOf(student: StudentResponse): string {
  return [student.first_name, student.middle_name, student.last_name]
    .filter((part) => !!part && part.trim().length > 0)
    .join(" ")
}

function toScannedStudent(student: StudentResponse): ScannedStudent {
  return {
    id: student.id,
    studentId: student.student_id,
    fullName: fullNameOf(student),
    gradeName: student.grade_name ?? null,
    sectionName: student.section_name ?? null,
    photoUrl: student.photo_url ?? null,
    status: student.status ?? null,
  }
}

/** Validate a card uuid with the backend. */
export async function validateCard(baseUrl: string, uuid: string): Promise<QrScanOutcome> {
  const result = await apiGet<QrValidateResponse>(
    baseUrl,
    `/qr/${encodeURIComponent(uuid)}`,
  )
  if (!result.valid) {
    return { status: "rejected", reason: rejectReasonFromMessage(result.message) }
  }
  if (!isScannableReferenceType(result.reference_type)) {
    return { status: "wrong_type", referenceType: String(result.reference_type ?? "unknown") }
  }
  if (!result.reference_id) {
    return { status: "rejected", reason: "unknown" }
  }
  return { status: "valid", uuid, student: await resolveStudent(baseUrl, result.reference_id) }
}

/** Resolve a card reference to a student *within the caller's school*. */
async function resolveStudent(baseUrl: string, referenceId: string): Promise<ScannedStudent> {
  const student = await apiGet<StudentResponse>(
    baseUrl,
    `/students/${encodeURIComponent(referenceId)}`,
  )
  return toScannedStudent(student)
}

/**
 * Parse + validate + resolve a scanned payload into a single outcome the UI can
 * render. Never throws for expected refusals; only programming errors escape.
 */
export async function scanCard(baseUrl: string, rawPayload: string): Promise<QrScanOutcome> {
  const parsed = parseQrPayload(rawPayload)
  if (parsed.kind === "invalid") {
    return { status: "malformed", reason: parsed.reason }
  }
  try {
    return await validateCard(baseUrl, parsed.uuid)
  } catch (error) {
    if (error instanceof SessionExpiredError) return { status: "expired_session" }
    if (isNetworkFailure(error)) return { status: "offline" }
    if (error instanceof ApiError) {
      // The card validated, but the referenced student is not visible in this
      // school (404) — a card from another school, or a deleted record.
      if (error.status === 404) return { status: "wrong_school" }
      return { status: "error", message: error.message }
    }
    throw error
  }
}
