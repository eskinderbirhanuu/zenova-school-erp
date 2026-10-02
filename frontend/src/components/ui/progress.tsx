import { cn } from "@/lib/utils"

interface ProgressProps {
  /** 0–100. Values outside the range are clamped. */
  value: number
  max?: number
  label?: string
  /** Show the numeric value beside the track. */
  showValue?: boolean
  tone?: "primary" | "success" | "warning" | "destructive"
  className?: string
}

const TONES: Record<NonNullable<ProgressProps["tone"]>, string> = {
  primary: "bg-primary",
  success: "bg-success",
  warning: "bg-warning",
  destructive: "bg-destructive",
}

/**
 * Progress — determinate progress for anything measurable (data import,
 * license usage, report-card completion). Always exposes role="progressbar"
 * with real values so screen readers can announce it.
 */
export function Progress({ value, max = 100, label, showValue, tone = "primary", className }: ProgressProps) {
  const clamped = Math.min(Math.max(0, value), max)
  const pct = max === 0 ? 0 : (clamped / max) * 100

  return (
    <div className={cn("space-y-1.5", className)}>
      {(label || showValue) && (
        <div className="flex items-center justify-between gap-3">
          {label && <span className="text-caption text-muted-foreground">{label}</span>}
          {showValue && <span className="tnum text-caption font-medium text-foreground">{Math.round(pct)}%</span>}
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={Math.round(clamped)}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-label={label}
        className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
      >
        <div
          className={cn("h-full rounded-full transition-[width] duration-[var(--dur-slow)] ease-[var(--ease-standard)]", TONES[tone])}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}
