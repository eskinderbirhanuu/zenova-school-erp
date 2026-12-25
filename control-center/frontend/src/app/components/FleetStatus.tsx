"use client"

/**
 * Fleet-status atoms — the two things an operator scans a school list for:
 * whether the deployment reported recently, and whether its licence still lets
 * it serve users.
 *
 * Both are derived from data the school itself reports (its heartbeat), so the
 * Control Center never guesses. The licence status is computed server-side by
 * one shared rule (see backend `app/services/license_status.py`); this file only
 * decides how to render it.
 */
import { useEffect, useState } from "react"

/**
 * A school reports hourly; two intervals of silence before the fleet view calls
 * it offline. Must stay in step with the backend's PRESENCE_WINDOW.
 */
export const REPORTING_WINDOW_MS = 2 * 60 * 60 * 1000

const LICENSE_LABELS: Record<string, string> = {
  active: "Active",
  pending: "Pending",
  expired: "Expired",
  suspended: "Suspended",
  revoked: "Revoked",
  unknown: "No licence",
}

const LICENSE_CLASSES: Record<string, string> = {
  active: "status-active",
  pending: "status-pending",
  expired: "status-expired",
  suspended: "status-suspended",
  revoked: "status-revoked",
  unknown: "status-inactive",
}

export function licenseLabel(status?: string | null): string {
  const key = (status || "unknown").toLowerCase()
  return LICENSE_LABELS[key] ?? key
}

export function LicenseBadge({ status }: { status?: string | null }) {
  const key = (status || "unknown").toLowerCase()
  const className = LICENSE_CLASSES[key] ?? "status-inactive"
  return <span className={`status-badge ${className}`}>{licenseLabel(status)}</span>
}

/**
 * A timestamp with no offset is UTC on the wire (the Control Center stores UTC).
 * `new Date("2026-10-13T10:05:23")` would be read as *local* time, shifting
 * every reading by the viewer's UTC offset, so label it before parsing.
 */
const NAIVE_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?$/

export function timestampMs(at: string): number {
  return new Date(NAIVE_TIMESTAMP.test(at) ? `${at}Z` : at).getTime()
}

export function formatLastSeen(at?: string | null, now: number = Date.now()): string {
  if (!at) return "Never"
  const then = timestampMs(at)
  if (Number.isNaN(then)) return "Never"
  const minutes = Math.floor((now - then) / 60000)
  if (minutes < 1) return "Just now"
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days} d ago`
  return new Date(then).toLocaleDateString()
}

export function isReporting(at?: string | null, now: number = Date.now()): boolean {
  if (!at) return false
  const then = timestampMs(at)
  if (Number.isNaN(then)) return false
  return now - then <= REPORTING_WINDOW_MS
}

/**
 * Relative time is computed after mount: the server and the browser would
 * otherwise render different text for the same timestamp and React would report
 * a hydration mismatch.
 */
export function LastSeen({ at, dot = false }: { at?: string | null; dot?: boolean }) {
  const [text, setText] = useState<string | null>(null)
  const [reporting, setReporting] = useState(false)

  useEffect(() => {
    setText(formatLastSeen(at))
    setReporting(isReporting(at))
  }, [at])

  const label = text ?? "—"
  const active = reporting

  return (
    <span
      className={active ? "text-success-600 dark:text-success-400" : "text-slate-500 dark:text-slate-400"}
      title={at ? new Date(timestampMs(at)).toLocaleString() : "This school has never reported"}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={`mr-1.5 inline-block h-1.5 w-1.5 rounded-full ${active ? "bg-success-500" : "bg-slate-400"}`}
        />
      )}
      {label}
    </span>
  )
}
