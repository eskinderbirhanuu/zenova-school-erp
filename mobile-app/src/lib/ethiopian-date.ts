import type { Language } from "../i18n"

/**
 * Gregorian and Ethiopian (ዓ.ም / Amete Mihret) calendar conversion, the same
 * arithmetic as `frontend/src/lib/ethiopian-date.ts`: Julian Day Number with
 * the standard Ethiopian epoch offset (JDN 1723856 = 1 Meskerem 1 E.C.), so
 * the arithmetic is timezone-independent.
 */

const ETHIOPIAN_EPOCH_JDN = 1723856

export interface EthiopianDate {
  year: number
  month: number
  day: number
}

export const ETHIOPIAN_MONTHS_AM = [
  "መስከረም", "ጥቅምት", "ኅዳር", "ታኅሣሥ", "ጥር", "የካቲት",
  "መጋቢት", "ሚያዝያ", "ግንቦት", "ሰኔ", "ሐምሌ", "ነሐሴ", "ጳጉሜ",
] as const

export const ETHIOPIAN_MONTHS_TI = [
  "መስከረም", "ጥቅምቲ", "ሕዳር", "ታሕሳስ", "ጥር", "የካቲት",
  "መጋቢት", "ሚያዝያ", "ግንቦት", "ሰነ", "ሓምለ", "ነሓሴ", "ጳጉሜ",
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

function toDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null
  const d = value instanceof Date ? value : new Date(value.length <= 10 ? `${value}T00:00:00Z` : value)
  return Number.isNaN(d.getTime()) ? null : d
}

/** The Ethiopian calendar date for a Gregorian date or ISO string. */
export function toEthiopian(value: Date | string | null | undefined): EthiopianDate | null {
  const date = toDate(value)
  if (!date) return null
  const jdn = gregorianToJDN(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate())
  return jdnToEthiopian(jdn)
}

/** Month name in the language the app is showing: Amharic or Tigrinya. */
export function ethiopianMonthName(month: number, language: Language): string {
  const months = language === "ti" ? ETHIOPIAN_MONTHS_TI : ETHIOPIAN_MONTHS_AM
  return months[month - 1] ?? String(month)
}

/**
 * A date as the app shows it: `YYYY-MM-DD` in English and Afaan Oromoo, and the
 * Ethiopian calendar ("መስከረም 30, 2019 ዓ.ም") in Amharic and Tigrinya, where
 * readers expect it. Missing or unusable values render as an empty string so a
 * screen never guesses a date.
 */
export function formatDisplayDate(value: Date | string | null | undefined, language: Language): string {
  const date = toDate(value)
  if (!date) return ""
  if (language !== "am" && language !== "ti") return date.toISOString().slice(0, 10)
  const eth = toEthiopian(date)
  if (!eth) return ""
  return `${ethiopianMonthName(eth.month, language)} ${eth.day}, ${eth.year} ዓ.ም`
}
