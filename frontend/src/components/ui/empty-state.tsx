"use client"

import type { ReactNode } from "react"
import { Inbox } from "lucide-react"
import { Button } from "./button"
import { EmptyStateBase } from "./_empty-state-base"

interface EmptyStateProps {
  icon?: ReactNode
  title: string
  description?: string
  action?: { label: string; onClick: () => void }
  /** Legacy variants kept so existing pages keep rendering correctly. */
  variant?: "empty" | "loading" | "error"
  /** Optional second, lower-emphasis action (e.g. "Import instead"). */
  secondaryAction?: { label: string; onClick: () => void }
  /** Tighter padding for empty states rendered inside a table body. */
  compact?: boolean
  className?: string
}

/**
 * EmptyState — the "nothing here yet" state.
 *
 * An empty state must answer three questions: what is missing, why it might be
 * missing, and what the user can do next. The primary action is always present
 * when the page has a create flow.
 *
 * Note: for failures use <ErrorState>, for waiting use <LoadingState>. The
 * legacy `variant` prop delegates to those so a caller can never render an
 * error as a plain placeholder.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  variant = "empty",
  secondaryAction,
  compact,
  className,
}: EmptyStateProps) {
  if (variant === "loading") {
    return <EmptyStateBase title={title} description={description} loading compact={compact} className={className} />
  }
  if (variant === "error") {
    return <EmptyStateBase title={title} description={description} error compact={compact} className={className} />
  }

  return (
    <EmptyStateBase
      title={title}
      description={description}
      compact={compact}
      className={className}
      icon={
        icon ?? (
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Inbox className="h-5 w-5" aria-hidden />
          </span>
        )
      }
      footer={
        (action || secondaryAction) && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {action && <Button size="sm" onClick={action.onClick}>{action.label}</Button>}
            {secondaryAction && (
              <Button size="sm" variant="outline" onClick={secondaryAction.onClick}>
                {secondaryAction.label}
              </Button>
            )}
          </div>
        )
      }
    />
  )
}
