import { test } from "node:test"
import assert from "node:assert/strict"

import {
  ethiopianMonthName,
  formatDisplayDate,
  gregorianToJDN,
  toEthiopian,
} from "./ethiopian-date.ts"

// Anchors from the Ethiopian calendar definition (Meskerem 1 = New Year); the
// frontend conversion is verified against the same days.
const ANCHORS: [string, string][] = [
  ["2026-09-11", "መስከረም 1, 2019 ዓ.ም"],
  ["2026-09-10", "ጳጉሜ 5, 2018 ዓ.ም"],
  ["2026-10-10", "መስከረም 30, 2019 ዓ.ም"],
  ["2027-01-01", "ታኅሣሥ 23, 2019 ዓ.ም"],
]

test("Amharic dates follow the Ethiopian calendar", () => {
  for (const [gregorian, ethiopian] of ANCHORS) {
    assert.equal(formatDisplayDate(gregorian, "am"), ethiopian)
  }
})

test("Tigrinya uses its own month spellings", () => {
  assert.equal(formatDisplayDate("2027-01-01", "ti"), "ታሕሳስ 23, 2019 ዓ.ም")
  assert.equal(formatDisplayDate("2026-09-11", "ti"), "መስከረም 1, 2019 ዓ.ም")
  assert.equal(ethiopianMonthName(4, "am"), "ታኅሣሥ")
  assert.equal(ethiopianMonthName(4, "ti"), "ታሕሳስ")
})

test("English and Afaan Oromoo keep the Gregorian date they were given", () => {
  assert.equal(formatDisplayDate("2026-10-10", "en"), "2026-10-10")
  assert.equal(formatDisplayDate("2026-10-10T14:05:00Z", "om"), "2026-10-10")
  assert.equal(formatDisplayDate("2026-09-11", "en"), "2026-09-11")
})

test("a missing or unusable date renders as nothing", () => {
  assert.equal(formatDisplayDate(null, "am"), "")
  assert.equal(formatDisplayDate(undefined, "en"), "")
  assert.equal(formatDisplayDate("not-a-date", "ti"), "")
})

test("the Julian Day Number matches the known value for 2000-01-01", () => {
  assert.equal(gregorianToJDN(2000, 1, 1), 2451545)
})

test("every day of a Gregorian year lands inside the Ethiopian month/day range", () => {
  const start = Date.UTC(2026, 0, 1)
  for (let i = 0; i < 365; i++) {
    const eth = toEthiopian(new Date(start + i * 86_400_000))
    assert.ok(eth, "a valid Gregorian day must convert")
    assert.ok(eth.month >= 1 && eth.month <= 13, `month out of range: ${eth.month}`)
    assert.ok(eth.day >= 1 && eth.day <= 30, `day out of range: ${eth.day}`)
  }
})
