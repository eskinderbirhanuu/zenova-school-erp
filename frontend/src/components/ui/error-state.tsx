"use client"

import { AlertCircle, RefreshCw, ShieldAlert, WifiOff } from "lucide-react"
import { Button } from "./button"
import { cn } from "@/lib/utils"

type ErrorKind = "generic" | "network" | "permission"

const KIND_PRESETS: Record<ErrorKind, { title: string; description: string; icon: typeof AlertCircle }> = {
  generic: {
    title: "Something went wrong",
    description: "We couldn't load this data. Try again, and if it keeps failing contact your administrator.",
    icon: AlertCircle,
  },
  network: {
    title: "Connection problem",
    description: "The server didn't respond. Check your network connection and try again.",
    icon: WifiOff,
  },
  permission: {
    title: "You don't have access",
    description: "Your role doesn't include permission for this section. Ask an administrator to grant access.",
    icon: ShieldAlert,
  },
}

interface ErrorStateProps {
  /** Message from the API. Rendered as-is, so keep server messages user-safe. */
  message?: string
  kind?: ErrorKind
  title?: string
  onRetry?: () => void
  className?: string
  /** Optional error id for support (never a stack trace). */
  reference?: string
}

/**
 * ErrorState — one consistent failure presentation for every page.
 * Errors are announced to assistive tech (`role="alert"`) and always offer a
 * recovery action when one exists. Raw exception text is never displayed.
 */
export function ErrorState({
  message,
  kind = "generic",
  title,
  onRetry,
  className,
  reference,
}: ErrorStateProps) {
  const preset = KIND_PRESETS[kind]
  const Icon = preset.icon

  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-lg border border-destructive/25 bg-destructive-subtle px-6 py-10 text-center",
        className
      )}
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <div className="space-y-1">
        <h3 className="text-body font-semibold text-foreground">{title || preset.title}</h3>
        <p className="mx-auto max-w-md text-caption text-muted-foreground">
          {message || preset.description}
        </p>
        {reference && (
          <p className="text-micro font-mono text-muted-foreground/80">Reference: {reference}</p>
        )}
      </div>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} className="mt-1">
          <RefreshCw aria-hidden />
          Try again
        </Button>
      )}
    </div>
  )
}

export default ErrorState
