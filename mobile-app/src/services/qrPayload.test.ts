import { test } from "node:test"
import assert from "node:assert/strict"

import {
  QR_MAX_PAYLOAD,
  isScannableReferenceType,
  parseQrPayload,
  parseSchoolQrPayload,
  rejectReasonFromMessage,
} from "./qrPayload.ts"

const UUID = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d"

test("accepts a bare card uuid", () => {
  assert.deepEqual(parseQrPayload(UUID), { kind: "uuid", uuid: UUID })
})

test("normalises uuid case", () => {
  assert.deepEqual(parseQrPayload(UUID.toUpperCase()), { kind: "uuid", uuid: UUID })
})

test("trims surrounding whitespace", () => {
  assert.deepEqual(parseQrPayload(`  ${UUID}\n`), { kind: "uuid", uuid: UUID })
})

test("extracts a uuid from a scanned URL (?uuid=)", () => {
  assert.deepEqual(
    parseQrPayload(`https://school.example.com/verify?uuid=${UUID}&x=1`),
    { kind: "uuid", uuid: UUID },
  )
})

test("extracts a uuid from a trailing path segment", () => {
  assert.deepEqual(parseQrPayload(`https://school.example.com/qr/${UUID}`), {
    kind: "uuid",
    uuid: UUID,
  })
})

test("rejects an empty payload", () => {
  assert.deepEqual(parseQrPayload(""), { kind: "invalid", reason: "empty" })
  assert.deepEqual(parseQrPayload(null), { kind: "invalid", reason: "empty" })
  assert.deepEqual(parseQrPayload("   "), { kind: "invalid", reason: "empty" })
})

test("rejects an oversized payload without inspecting it", () => {
  const hostile = `${UUID}${"x".repeat(QR_MAX_PAYLOAD)}`
  assert.deepEqual(parseQrPayload(hostile), { kind: "invalid", reason: "too_long" })
})

test("rejects a business student id (never treat an id as a card)", () => {
  assert.deepEqual(parseQrPayload("STU-2026-00001"), {
    kind: "invalid",
    reason: "not_zenova_qr",
  })
})

test("rejects unrelated URLs and text", () => {
  assert.equal(parseQrPayload("https://example.com/").kind, "invalid")
  assert.equal(parseQrPayload("WIFI:S:Guest;T:WPA;P:secret;;").kind, "invalid")
  assert.equal(parseQrPayload("tel:+251900000000").kind, "invalid")
})

test("rejects a url whose uuid query value is malformed", () => {
  assert.equal(parseQrPayload("https://school.example.com/verify?uuid=not-a-uuid").kind, "invalid")
})

test("maps backend refusal messages to reasons", () => {
  assert.equal(rejectReasonFromMessage("QR code not found"), "not_found")
  assert.equal(rejectReasonFromMessage("QR code is deactivated"), "inactive")
  assert.equal(rejectReasonFromMessage("QR code has expired"), "expired")
  assert.equal(rejectReasonFromMessage("something else entirely"), "unknown")
  assert.equal(rejectReasonFromMessage(null), "unknown")
})

test("only student cards are scannable by this app", () => {
  assert.equal(isScannableReferenceType("student"), true)
  assert.equal(isScannableReferenceType("STUDENT"), true)
  assert.equal(isScannableReferenceType("staff"), false)
  assert.equal(isScannableReferenceType("parent"), false)
  assert.equal(isScannableReferenceType(null), false)
})

test("school QR: a bare code or deep link resolves to a school code", () => {
  assert.deepEqual(parseSchoolQrPayload("OMEGA"), { kind: "school", code: "omega" })
  assert.deepEqual(parseSchoolQrPayload("  omega  "), { kind: "school", code: "omega" })
  assert.deepEqual(parseSchoolQrPayload("zenova://school/OMEGA"), { kind: "school", code: "omega" })
  assert.deepEqual(parseSchoolQrPayload("https://cc.example/?school=omega"), { kind: "school", code: "omega" })
  assert.deepEqual(parseSchoolQrPayload("https://cc.example/join?school_code=omega-2"), { kind: "school", code: "omega-2" })
})

test("school QR: a school address resolves to its https origin", () => {
  assert.deepEqual(parseSchoolQrPayload("omega.zenova.et"), { kind: "address", url: "https://omega.zenova.et" })
  assert.deepEqual(parseSchoolQrPayload("https://omega.zenova.et/login?x=1"), { kind: "address", url: "https://omega.zenova.et" })
})

test("school QR: empty, oversized and unrelated payloads are rejected", () => {
  assert.deepEqual(parseSchoolQrPayload(""), { kind: "invalid", reason: "empty" })
  assert.deepEqual(parseSchoolQrPayload(null), { kind: "invalid", reason: "empty" })
  assert.deepEqual(parseSchoolQrPayload("x".repeat(QR_MAX_PAYLOAD + 1)), { kind: "invalid", reason: "too_long" })
  assert.deepEqual(parseSchoolQrPayload("not a school code!"), { kind: "invalid", reason: "not_school_qr" })
  assert.deepEqual(parseSchoolQrPayload("WIFI:S:Guest;T:WPA;P:secret;;"), { kind: "invalid", reason: "not_school_qr" })
})
