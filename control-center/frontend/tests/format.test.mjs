import test from "node:test"
import assert from "node:assert/strict"
import { formatDate, formatDateTime, formatMoney, formatCompactMoney, formatNumber, formatPercent, formatMonth, formatDay, formatBytes, initials, parseDate } from "../src/lib/format.ts"

test("naive server timestamps are read as UTC", () => {
  assert.equal(formatDate("2027-01-02T10:30:00"), "2027-01-02")
  assert.equal(formatDateTime("2027-01-02T10:30:00"), "2027-01-02 10:30 UTC")
  assert.equal(parseDate("2027-01-02T10:30:00").getTime(), Date.UTC(2027, 0, 2, 10, 30))
  assert.equal(parseDate("2027-01-02").getTime(), Date.UTC(2027, 0, 2))
  assert.equal(parseDate(null), null)
  assert.equal(parseDate("not a date"), null)
})

test("money and numbers are grouped and stable", () => {
  assert.equal(formatMoney(12345.5), "ETB 12,345.50")
  assert.equal(formatMoney("207"), "ETB 207.00")
  assert.equal(formatMoney(null), "ETB 0.00")
  assert.equal(formatCompactMoney(1_240_000), "ETB 1.2M")
  assert.equal(formatCompactMoney(48_200), "ETB 48.2K")
  assert.equal(formatNumber(1234567), "1,234,567")
  assert.equal(formatNumber(12.5), "12.5")
  assert.equal(formatPercent(42.21), "42.2%")
  assert.equal(formatPercent(100), "100%")
})

test("month, day, bytes, initials", () => {
  assert.equal(formatMonth("2027-01"), "Jan 2027")
  assert.equal(formatMonth(""), "—")
  assert.equal(formatDay("2027-01-05"), "Jan 5")
  assert.equal(formatBytes(512), "512 B")
  assert.equal(formatBytes(2048), "2.0 KB")
  assert.equal(initials("Hanna Tesfaye"), "HT")
  assert.equal(initials("owner@zenova.app"), "OZ")
  assert.equal(initials(""), "?")
})
