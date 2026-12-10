/**
 * Gregorian ⇄ Ethiopian (ዓ.ም / Amete Mihret) calendar conversion.
 *
 * Uses the Julian Day Number so the arithmetic is timezone-independent, and the
 * standard Ethiopian epoch offset (JDN 1723856 = 1 Meskerem 1 E.C.). Verified
 * against known anchors in ethiopian-date tests (Ethiopian New Year = Sep 11,
 * or Sep 12 in the Gregorian year preceding an E.C. leap year).
 */

const ETHIOPIAN_EPOCH_JDN = 1723856

export interface EthiopianDate {
  year: number
  month: number
  day: number
}

export const ETHIOPIAN_MONTHS = [
  "መስከረም", "ጥቅምት", "ኅዳር", "ታኅሣሥ", "ጥር", "የካቲት",
  "መጋቢት", "ሚያዝያ", "ግንቦት", "ሰኔ", "ሐምሌ", "ነሐሴ", "ጳጉሜ",
] as const

/** Julian Day Number from a Gregorian calendar date (proleptic Gregorian). */
export function gregorianToJDN(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12)
  const y = year + 4800 - a
  const m = month + 12 * a - 3
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  )
}

/** Ethiopian calendar date for a Julian Day Number. */
export function jdnToEthiopian(jdn: number): EthiopianDate {
  const r = (jdn - ETHIOPIAN_EPOCH_JDN) % 1461
  const n = (r % 365) + 365 * Math.floor(r / 1460)
  const year = 4 * Math.floor((jdn - ETHIOPIAN_EPOCH_JDN) / 1461) + Math.floor(r / 365) - Math.floor(r / 1460)
  const month = Math.floor(n / 30) + 1
  const day = (n % 30) + 1
  return { year, month, day }
}

/** Read a Date's calendar day in UTC — avoids timezone shifts on date-only values. */
function utcParts(date: Date): { year: number; month: number; day: number } {
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() }
}

/** Accepts a Date or an ISO date/date-time string; returns null when unusable. */
function toDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null
  const d = value instanceof Date ? value : new Date(value.length <= 10 ? `${value}T00:00:00Z` : value)
  return Number.isNaN(d.getTime()) ? null : d
}

export function toEthiopian(value: Date | string | null | undefined): EthiopianDate | null {
  const date = toDate(value)
  if (!date) return null
  const { year, month, day } = utcParts(date)
  return jdnToEthiopian(gregorianToJDN(year, month, day))
}

/** e.g. "መስከረም 30, 2019 ዓ.ም" */
export function formatEthiopian(value: Date | string | null | undefined): string {
  const eth = toEthiopian(value)
  if (!eth) return "—"
  const month = ETHIOPIAN_MONTHS[eth.month - 1] ?? `ወር ${eth.month}`
  return `${month} ${eth.day}, ${eth.year} ዓ.ም`
}

/** e.g. "Oct 10, 2026 · መስከረም 30, 2019 ዓ.ም" — Gregorian first, E.C. alongside. */
export function formatDualDate(value: Date | string | null | undefined): string {
  const date = toDate(value)
  if (!date) return "—"
  const gregorian = date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  })
  return `${gregorian} · ${formatEthiopian(date)}`
}
