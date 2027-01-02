/**
 * One formatting utility used everywhere — no raw ISO strings, no locale
 * drift between pages. Pure functions, unit-tested in tests/format.test.mjs.
 */

export type DateInput = string | number | Date | null | undefined

function toDate(value: DateInput): Date | null {
  if (value === null || value === undefined || value === "") return null
  const d = value instanceof Date ? value : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Parse a server timestamp. Naive timestamps are UTC (the API says so). */
export function parseDate(value: DateInput): Date | null {
  if (typeof value === "string") {
    const naive = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(value)
    if (naive) return toDate(value + "Z")
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return toDate(value + "T00:00:00Z")
  }
  return toDate(value)
}

const pad = (n: number) => String(n).padStart(2, "0")

export function formatDate(value: DateInput): string {
  const d = parseDate(value)
  if (!d) return "—"
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

export function formatDateTime(value: DateInput): string {
  const d = parseDate(value)
  if (!d) return "—"
  return `${formatDate(d)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`
}

export function formatRelative(value: DateInput, now: Date = new Date()): string {
  const d = parseDate(value)
  if (!d) return "—"
  const diff = Math.round((now.getTime() - d.getTime()) / 1000)
  if (diff < 45) return "just now"
  if (diff < 3600) return `${Math.round(diff / 60)} min ago`
  if (diff < 86400) return `${Math.round(diff / 3600)} h ago`
  if (diff < 86400 * 30) return `${Math.round(diff / 86400)} d ago`
  return formatDate(d)
}

/** ETB money with tabular numerals, e.g. "ETB 12,345.50". */
export function formatMoney(value: number | string | null | undefined, currency = "ETB"): string {
  const n = typeof value === "string" ? Number(value) : value
  if (n === null || n === undefined || Number.isNaN(Number(n))) return `${currency} 0.00`
  const fixed = Number(n).toFixed(2)
  const [intPart, dec] = fixed.split(".")
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
  return `${currency} ${grouped}.${dec}`
}

export function formatCompactMoney(value: number | string | null | undefined, currency = "ETB"): string {
  const n = Number(value || 0)
  if (Math.abs(n) >= 1_000_000) return `${currency} ${(n / 1_000_000).toFixed(1)}M`
  if (Math.abs(n) >= 1_000) return `${currency} ${(n / 1_000).toFixed(1)}K`
  return formatMoney(n, currency)
}

export function formatNumber(value: number | string | null | undefined): string {
  const n = Number(value || 0)
  if (Number.isNaN(n)) return "0"
  const fixed = Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, "")
  const [intPart, dec] = fixed.split(".")
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
  return dec ? `${grouped}.${dec}` : grouped
}

export function formatPercent(value: number | string | null | undefined, digits = 1): string {
  const n = Number(value || 0)
  if (Number.isNaN(n)) return "0%"
  return `${n.toFixed(digits).replace(/\.0+$/, "")}%`
}

export function formatBytes(value: number | null | undefined): string {
  const n = Number(value || 0)
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

/** "Jan 2027" for month keys like 2027-01. */
export function formatMonth(key: string | null | undefined): string {
  if (!key) return "—"
  const [y, m] = key.split("-").map(Number)
  if (!y || !m) return key
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
  return `${names[Math.min(11, Math.max(0, m - 1))]} ${y}`
}

export function formatDay(key: string | null | undefined): string {
  if (!key) return "—"
  const d = parseDate(key)
  if (!d) return key
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
  return `${names[d.getUTCMonth()]} ${d.getUTCDate()}`
}

export function initials(name: string | null | undefined): string {
  const parts = (name || "").trim().split(/[\s@._-]+/).filter(Boolean)
  if (parts.length === 0) return "?"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}
