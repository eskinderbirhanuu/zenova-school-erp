import type { ReactNode } from "react"
import { AlertCircle, Inbox, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * EmptyStateBase — the shared skeleton behind EmptyState / ErrorState /
 * LoadingState on list pages. Kept internal so all three states resolve to the
 * same box, padding and typography: users should not be able to tell which
 * component rendered the region.
 */
export function EmptyStateBase({
  title,
  description,
  icon,
  footer,
  loading,
  error,
  compact,
  className,
}: {
  title: string
  description?: string
  icon?: ReactNode
  footer?: ReactNode
  loading?: boolean
  error?: boolean
  compact?: boolean
  className?: string
}) {
  const fallbackIcon = loading ? (
    <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
  ) : error ? (
    <AlertCircle className="h-5 w-5" aria-hidden />
  ) : (
    <Inbox className="h-5 w-5" aria-hidden />
  )

  const tone = error ? "text-destructive" : "text-muted-foreground"

  return (
    <div
      role={error ? "alert" : "status"}
      className={cn(
        "flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-subtle text-center",
        compact ? "px-4 py-8" : "px-6 py-14",
        className
      )}
    >
      <span
        className={cn(
          "mb-3 flex h-11 w-11 items-center justify-center rounded-full",
          error ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground"
        )}
      >
        {icon ?? fallbackIcon}
      </span>
      <h3 className="text-body font-semibold text-foreground">{title}</h3>
      {description && <p className="mt-1 max-w-md text-caption text-muted-foreground">{description}</p>}
      {footer}
      {loading && <span className="sr-only">Loading content</span>}
      {error && tone === "text-destructive" && <span className="sr-only">Error state</span>}
    </div>
  )
}
