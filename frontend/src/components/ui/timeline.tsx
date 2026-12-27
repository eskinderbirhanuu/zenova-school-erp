import * as React from "react"

import { cn } from "@/lib/utils"

export type TimelineTone = "neutral" | "info" | "success" | "warning" | "danger"

export interface TimelineItem {
  id: string
  /** Shown above the title, for example "Today 08:10". Pass a formatted string. */
  time: string
  title: string
  description?: string
  tone?: TimelineTone
}

const dotClass: Record<TimelineTone, string> = {
  neutral: "bg-ink-300",
  info: "bg-info",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
}

export interface TimelineProps {
  items: TimelineItem[]
  /** Shown instead of the list when there are no items. */
  emptyLabel?: string
  ariaLabel?: string
}

/**
 * Chronological events, newest first as the caller orders them. Used for activity logs, a student's
 * history, and the parent's feed. Renders an ordered list so screen readers announce the position.
 */
export function Timeline({ items, emptyLabel = "Nothing to show yet.", ariaLabel = "Timeline" }: TimelineProps) {
  if (items.length === 0) {
    return <p className="text-[length:var(--fs-13)] text-ink-500">{emptyLabel}</p>
  }
  return (
    <ol aria-label={ariaLabel} className="flex flex-col">
      {items.map((item, index) => (
        <li key={item.id} className="relative flex gap-3 pb-4 last:pb-0">
          <div className="flex flex-col items-center">
            <span
              aria-hidden="true"
              className={cn("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full", dotClass[item.tone ?? "neutral"])}
            />
            {index < items.length - 1 ? <span aria-hidden="true" className="mt-1 w-px flex-1 bg-line" /> : null}
          </div>
          <div className="min-w-0">
            <p className="text-[length:var(--fs-12)] tabular-nums text-ink-500">{item.time}</p>
            <p className="text-[length:var(--fs-14)] font-medium text-ink-900">{item.title}</p>
            {item.description ? (
              <p className="text-[length:var(--fs-13)] text-ink-700">{item.description}</p>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  )
}
