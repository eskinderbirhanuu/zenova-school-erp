"use client"

import Link from "next/link"
import { ArrowDownRight, ArrowRight, ArrowUpRight, type LucideIcon } from "lucide-react"
import { Card } from "./card"
import { cn } from "@/lib/utils"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: { viewDetails: "View details" },
  am: { viewDetails: "ዝርዝሮችን ይመልከቱ" },
  om: { viewDetails: "Bal'ina ilaali" },
  ti: { viewDetails: "ዝርዝር ርአ" },
}

/**
 * MetricCard — the single KPI presentation used by every dashboard.
 *
 * Design rules enforced here:
 *  - the value is the largest element on the card and uses tabular numerals so
 *    figures stay aligned as they change;
 *  - the label sits above the value in sentence case (uppercase micro-type is
 *    reserved for table headers);
 *  - a trend only renders when a real comparison exists, and it always states
 *    the comparison window in `trend.label`;
 *  - the icon is decorative (aria-hidden) — the label already names the metric;
 *  - when `href` is supplied the whole card becomes a keyboard-reachable link,
 *    which is what makes a dashboard "actionable" rather than decorative.
 */
export interface MetricCardProps {
  title: string
  value: string | number
  icon?: LucideIcon
  description?: string
  trend?: { value: string; positive: boolean; label?: string }
  /** Token class for the icon chip, e.g. `text-success`. */
  iconColor?: string
  /** Deprecated no-op kept for API compatibility — the rail is derived from
   * `iconColor` (see RAIL_BY_ICON). New code must pass a semantic token. */
  accentColor?: string
  sparklineData?: number[]
  previousValue?: string | number
  href?: string
  className?: string
}

function Sparkline({ data, positive }: { data: number[]; positive: boolean }) {
  if (data.length < 2) return null
  const min = Math.min(...data)
  const max = Math.max(...data)
  const range = max - min || 1
  const height = 28
  const width = 88
  const points = data.map((v, i) => {
    const x = (i / (data.length - 1)) * width
    const y = height - ((v - min) / range) * height
    return `${x},${y}`
  })
  const line = points.join(" ")
  const area = `0,${height} ${line} ${width},${height}`

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-7 w-22 text-current"
      fill="none"
      aria-hidden
      preserveAspectRatio="none"
    >
      <polygon points={area} className={positive ? "fill-success/10" : "fill-destructive/10"} />
      <polyline
        points={line}
        className={positive ? "stroke-success" : "stroke-destructive"}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

const RAIL_BY_ICON: Record<string, string> = {
  "text-success": "border-l-success",
  "text-warning": "border-l-warning",
  "text-destructive": "border-l-destructive",
  "text-info": "border-l-info",
  "text-primary": "border-l-primary",
}

export function MetricCard({
  title,
  value,
  icon: Icon,
  description,
  trend,
  iconColor = "text-primary",
  sparklineData,
  previousValue,
  href,
  className,
}: MetricCardProps) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const rail = RAIL_BY_ICON[iconColor] || "border-l-primary"

  const body = (
    <Card
      shadow="default"
      interactive={Boolean(href)}
      className={cn("group h-full border-l-[3px] p-4", rail, className)}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-caption font-medium text-muted-foreground">{title}</p>
        {Icon && (
          <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-muted", iconColor)}>
            <Icon className="h-3.5 w-3.5" aria-hidden />
          </span>
        )}
      </div>

      <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <p className="tnum text-h2 font-semibold tracking-tight text-foreground">{value}</p>
        {previousValue !== undefined && (
          <span className="tnum text-caption text-muted-foreground line-through">{previousValue}</span>
        )}
      </div>

      <div className="mt-1 flex items-end justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          {trend && (
            <p
              className={cn(
                "inline-flex items-center gap-1 text-caption font-medium",
                trend.positive ? "text-success" : "text-destructive"
              )}
            >
              {trend.positive ? (
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              ) : (
                <ArrowDownRight className="h-3.5 w-3.5" aria-hidden />
              )}
              <span className="tnum">{trend.value}</span>
              {trend.label && <span className="font-normal text-muted-foreground">{trend.label}</span>}
            </p>
          )}
          {description && <p className="truncate text-caption text-muted-foreground">{description}</p>}
        </div>
        {sparklineData && sparklineData.length > 1 && (
          <Sparkline data={sparklineData} positive={trend?.positive ?? true} />
        )}
      </div>

      {href && (
        <span className="mt-2 inline-flex items-center gap-1 text-caption font-medium text-primary opacity-0 transition-opacity duration-[var(--dur-fast)] group-hover:opacity-100 group-focus-visible:opacity-100">
          {t.viewDetails}
          <ArrowRight className="h-3 w-3" aria-hidden />
        </span>
      )}
    </Card>
  )

  if (href) {
    return (
      <Link
        href={href}
        className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        {body}
      </Link>
    )
  }

  return body
}

/**
 * MetricGrid — responsive KPI row.
 * 1 column on phones, 2 on tablets, 4 on wide screens; the count is passed
 * explicitly so layouts stay predictable instead of auto-fitting.
 */
export function MetricGrid({
  children,
  columns = 4,
  className,
}: {
  children: React.ReactNode
  columns?: 2 | 3 | 4
  className?: string
}) {
  const cols = {
    2: "sm:grid-cols-2",
    3: "sm:grid-cols-2 lg:grid-cols-3",
    4: "sm:grid-cols-2 lg:grid-cols-4",
  }[columns]

  return <div className={cn("grid grid-cols-1 gap-4", cols, className)}>{children}</div>
}
