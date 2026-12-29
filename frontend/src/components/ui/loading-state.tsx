"use client"

import { Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { pick, useLang } from "@/lib/i18n"
import { Skeleton } from "./skeleton"

const COPY = {
  en: {
    loading: "Loading",
    loadingEllipsis: "Loading…",
    loadingData: "Loading data…",
  },
  am: {
    loading: "በመጫን ላይ",
    loadingEllipsis: "በመጫን ላይ...",
    loadingData: "መረጃ በመጫን ላይ...",
  },
  om: {
    loading: "Fe'aa jira",
    loadingEllipsis: "Fe'aa jira…",
    loadingData: "Daataa fe'aa jira…",
  },
  ti: {
    loading: "ይጽዕን ኣሎ",
    loadingEllipsis: "ይጽዕን ኣሎ…",
    loadingData: "ዳታ ይጽዕን ኣሎ…",
  },
}

/**
 * Loading states.
 *
 * Rule: a spinner is only acceptable for a short, indeterminate wait. Anything
 * that paints a page region uses a skeleton that mirrors the final layout so
 * the user learns the shape of the data before it arrives.
 */

/** Inline spinner for buttons/badges inside an already-rendered region. */
export function InlineSpinner({ className, label }: { className?: string; label?: string }) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  return (
    <span role="status" aria-live="polite" className={cn("inline-flex items-center gap-2 text-muted-foreground", className)}>
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      <span className="sr-only">{label ?? t.loading}</span>
    </span>
  )
}

/** Centred spinner for a full route or panel that has no known layout yet. */
export function LoadingState({
  label,
  className,
  minHeight = "16rem",
}: {
  label?: string
  className?: string
  minHeight?: string
}) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  return (
    <div
      role="status"
      aria-live="polite"
      style={{ minHeight }}
      className={cn("flex flex-col items-center justify-center gap-3 rounded-lg border border-border bg-card", className)}
    >
      <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden />
      <p className="text-caption text-muted-foreground">{label ?? t.loadingEllipsis}</p>
    </div>
  )
}

/** Skeleton table that matches the real table's row height and column count. */
export function TableSkeleton({
  rows = 6,
  columns = 5,
  className,
}: {
  rows?: number
  columns?: number
  className?: string
}) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  return (
    <div className={cn("rounded-lg border border-border bg-card", className)} aria-hidden="true">
      <div className="flex items-center gap-4 border-b border-border bg-muted/40 px-4 py-3">
        {Array.from({ length: columns }).map((_, i) => (
          <Skeleton key={i} className="h-3 flex-1" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex items-center gap-4 border-b border-border/60 px-4 py-3.5 last:border-0">
          {Array.from({ length: columns }).map((_, c) => (
            <Skeleton key={c} className={cn("h-3.5 flex-1", c === 0 && "max-w-[38%]")} />
          ))}
        </div>
      ))}
      <span className="sr-only">{t.loadingData}</span>
    </div>
  )
}

/** Skeleton card grid — used by dashboards before metrics resolve. */
export function CardsSkeleton({ count = 4, className }: { count?: number; className?: string }) {
  return (
    <div className={cn("grid gap-4 sm:grid-cols-2 lg:grid-cols-4", className)} aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-lg border border-border bg-card p-4">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="mt-3 h-7 w-20" />
          <Skeleton className="mt-3 h-3 w-32" />
        </div>
      ))}
    </div>
  )
}

/** Skeleton for a full page: header + cards + table. */
export function PageSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("space-y-6", className)} aria-hidden="true">
      <div className="space-y-2">
        <Skeleton className="h-6 w-56" />
        <Skeleton className="h-3.5 w-80" />
      </div>
      <CardsSkeleton count={4} />
      <TableSkeleton rows={5} columns={5} />
    </div>
  )
}
