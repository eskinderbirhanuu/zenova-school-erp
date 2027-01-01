"use client"

import { cn } from "@/lib/utils"
import { useLanguage } from "@/lib/i18n"
import {
  CheckCircle2, XCircle, AlertTriangle, Info, MinusCircle,
  Clock, PauseCircle, ShieldCheck, Sparkles, type LucideIcon
} from "lucide-react"

type Variant = "default" | "success" | "warning" | "destructive" | "info" | "purple" | "muted"

interface StatusBadgeProps {
  status: string
  variant?: Variant
  className?: string
  /** Status is also carried by an icon, so colour is never the only signal. */
  showIcon?: boolean
  size?: "sm" | "md"
}

/**
 * Status colour families are token-driven (`*-subtle` background + strong text
 * + matching border), which keeps every status legible in light and dark mode.
 */
const variantStyles: Record<Variant, string> = {
  default: "border-border bg-muted text-muted-foreground",
  muted: "border-border bg-muted text-muted-foreground",
  success: "border-success/25 bg-success-subtle text-success",
  warning: "border-warning/25 bg-warning-subtle text-warning",
  destructive: "border-destructive/25 bg-destructive-subtle text-destructive",
  info: "border-info/25 bg-info-subtle text-info",
  purple: "border-primary/25 bg-accent text-accent-foreground",
}

/** Domain vocabulary → colour family. Extend here, never inline. */
const autoMap: Record<string, Variant> = {
  active: "success", operational: "success", completed: "success", paid: "success", graded: "success",
  present: "success", approved: "success", enabled: "success", verified: "success", valid: "success",
  inactive: "default", archived: "default", draft: "default", disabled: "default", closed: "default",
  down: "destructive", error: "destructive", critical: "destructive", failed: "destructive",
  suspended: "destructive", expired: "destructive", revoked: "destructive", rejected: "destructive",
  absent: "destructive", overdue: "destructive", blocked: "destructive",
  pending: "warning", low_stock: "warning", late: "warning", degraded: "warning", partial: "warning",
  submitted: "info", info: "info", processing: "info", auto_approved: "info", excused: "info",
  new: "purple", flagged: "purple",
}

const iconMap: Record<Variant, LucideIcon> = {
  success: CheckCircle2,
  destructive: XCircle,
  warning: AlertTriangle,
  info: Info,
  default: MinusCircle,
  muted: MinusCircle,
  purple: Sparkles,
}

const statusIconOverride: Record<string, LucideIcon> = {
  active: ShieldCheck,
  suspended: PauseCircle,
  pending: Clock,
  overdue: AlertTriangle,
  expired: XCircle,
  paid: CheckCircle2,
}

/** Turns `low_stock` / `auto_approved` into `Low stock` / `Auto approved`. */
function humanize(value: string): string {
  if (!value) return "Unknown"
  if (!value.includes("_") && value !== value.toUpperCase()) return value
  return value
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")
}

export function StatusBadge({ status, variant, className, showIcon = true, size = "sm" }: StatusBadgeProps) {
  const { t } = useLanguage()
  const key = status?.toLowerCase()
  const resolvedVariant: Variant = variant || autoMap[key] || "default"
  const Icon = statusIconOverride[key] || iconMap[resolvedVariant]

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border font-medium",
        size === "sm" ? "px-1.5 py-0.5 text-caption" : "px-2 py-1 text-caption",
        variantStyles[resolvedVariant],
        className
      )}
      role="status"
    >
      {showIcon && <Icon className={cn("shrink-0", size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5")} aria-hidden />}
      <span>{t(humanize(status))}</span>
    </span>
  )
}

type StatusVariant = "active" | "inactive" | "pending" | "suspended" | "expired" | "operational" | "degraded" | "down"

const statusMap: Record<StatusVariant, { label: string; variant: Variant }> = {
  active: { label: "Active", variant: "success" },
  inactive: { label: "Inactive", variant: "default" },
  pending: { label: "Pending", variant: "warning" },
  suspended: { label: "Suspended", variant: "destructive" },
  expired: { label: "Expired", variant: "destructive" },
  operational: { label: "Operational", variant: "success" },
  degraded: { label: "Degraded", variant: "warning" },
  down: { label: "Down", variant: "destructive" },
}

export function MappedStatusBadge({ status, className }: { status: StatusVariant; className?: string }) {
  const mapped = statusMap[status] || { label: status, variant: "default" as const }
  return <StatusBadge status={mapped.label} variant={mapped.variant} className={className} />
}

