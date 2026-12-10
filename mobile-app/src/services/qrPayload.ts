/**
 * ZENOVA QR payload contract (client side).
 *
 * The backend generates a QR *card* whose encoded value is the card `uuid`
 * (see `POST /api/v1/students/{id}/generate-qr` -> `{ uuid, reference_type,
 * reference_id }`). Validation is `GET /api/v1/qr/{uuid}`.
 *
 * This module is deliberately free of React Native / Expo imports so the
 * parsing and reason-mapping rules can be unit-tested in plain Node.
 *
 * Rules:
 *  - only accept a bare uuid, or a URL that carries one (`?uuid=`, `?qr=`, or a
 *    trailing path segment) — anything else is rejected rather than guessed at;
 *  - cap the payload length so a hostile QR (huge string) cannot be forwarded;
 *  - never treat an arbitrary string as a student id: a raw `STU-2026-00001`
 *    style id is NOT a valid card payload.
 */

/** Canonical UUID shape used by the backend `qr_codes.uuid` column. */
export const QR_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Longest payload we will even look at (real payloads are 36 chars). */
export const QR_MAX_PAYLOAD = 512

export type QrInvalidReason = "empty" | "too_long" | "not_zenova_qr"

export type ParsedQr =
  | { kind: "uuid"; uuid: string }
  | { kind: "invalid"; reason: QrInvalidReason }

/** Reasons a payload that *looks* like ours can still be rejected by the server. */
export type QrRejectReason = "not_found" | "inactive" | "expired" | "unknown"

function uuidFromUrl(value: string): string | null {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    // Not an absolute URL — still allow a path-ish form like "zenova/qr/<uuid>".
    const last = value.split(/[/?#]/).filter(Boolean).pop()
    return last && QR_UUID_RE.test(last) ? last.toLowerCase() : null
  }
  const fromQuery =
    url.searchParams.get("uuid") ?? url.searchParams.get("qr") ?? url.searchParams.get("code")
  if (fromQuery && QR_UUID_RE.test(fromQuery.trim())) return fromQuery.trim().toLowerCase()
  const last = url.pathname.split("/").filter(Boolean).pop()
  return last && QR_UUID_RE.test(last) ? last.toLowerCase() : null
}

/**
 * Parse a scanned barcode value into a card uuid.
 * Never throws: an unrecognised payload is a value, not an exception.
 */
export function parseQrPayload(raw: string | null | undefined): ParsedQr {
  const value = (raw ?? "").trim()
  if (!value) return { kind: "invalid", reason: "empty" }
  if (value.length > QR_MAX_PAYLOAD) return { kind: "invalid", reason: "too_long" }
  if (QR_UUID_RE.test(value)) return { kind: "uuid", uuid: value.toLowerCase() }
  const fromUrl = uuidFromUrl(value)
  if (fromUrl) return { kind: "uuid", uuid: fromUrl }
  return { kind: "invalid", reason: "not_zenova_qr" }
}

/**
 * Map the backend's `message` (from `QRValidateResponse`) onto a reason.
 * The server is the authority on validity; this only classifies its answer so
 * the UI can explain *why* a card was refused.
 */
export function rejectReasonFromMessage(message: string | null | undefined): QrRejectReason {
  const text = (message ?? "").toLowerCase()
  if (text.includes("not found")) return "not_found"
  if (text.includes("deactivat") || text.includes("inactive") || text.includes("disabled")) return "inactive"
  if (text.includes("expired") || text.includes("expire")) return "expired"
  return "unknown"
}

/** Reference types that a student card scan may legitimately refer to. */
export const SCANNABLE_REFERENCE_TYPES = ["student"] as const

export function isScannableReferenceType(referenceType: string | null | undefined): boolean {
  return SCANNABLE_REFERENCE_TYPES.includes(
    String(referenceType ?? "").toLowerCase() as (typeof SCANNABLE_REFERENCE_TYPES)[number],
  )
}
