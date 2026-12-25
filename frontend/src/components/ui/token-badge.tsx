"use client"

import { cn } from "@/lib/utils"
import type { ReactNode } from "react"

type TokenBadgeVariant = "success" | "warning" | "destructive" | "info" | "purple" | "neutral"

/**
 * Dark-safe status/action badge built on design tokens only (never raw bg-X-100
 * classes, which turn illegible in dark themes). Follows the same token
 * convention as KPICard: token-600 with a dark: token-400 companion.
 */
const variantStyles: Record<TokenBadgeVariant, string> = {
  success: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-1 ring-inset ring-emerald-500/20",
  warning: "bg-amber-500/10 text-amber-600 dark:text-amber-400 ring-1 ring-inset ring-amber-500/20",
  destructive: "bg-red-500/10 text-red-600 dark:text-red-400 ring-1 ring-inset ring-red-500/20",
  info: "bg-blue-500/10 text-blue-600 dark:text-blue-400 ring-1 ring-inset ring-blue-500/20",
  purple: "bg-violet-500/10 text-violet-600 dark:text-violet-400 ring-1 ring-inset ring-violet-500/20",
  neutral: "bg-muted text-muted-foreground ring-1 ring-inset ring-border",
}

interface TokenBadgeProps {
  children: ReactNode
  variant?: TokenBadgeVariant
  className?: string
  mono?: boolean
  title?: string
}

export function TokenBadge({ children, variant = "neutral", className, mono, title }: TokenBadgeProps) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        mono && "font-mono",
        variantStyles[variant],
        className,
      )}
    >
      {children}
    </span>
  )
}

/** Canonical mapping for audit/system action names → badge variant. */
export function actionBadgeVariant(action: string): TokenBadgeVariant {
  const a = action.toUpperCase()
  if (["CREATE", "LOGIN"].includes(a)) return "success"
  if (["UPDATE", "MODIFY", "CHANGE", "RESET"].includes(a)) return "warning"
  if (["DELETE", "FAILED", "REJECT"].includes(a)) return "destructive"
  if (["APPROVE", "RESTORE", "VERIFY"].includes(a)) return "purple"
  return "info"
}
