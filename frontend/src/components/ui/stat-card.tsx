import type { LucideIcon } from "lucide-react"
import { MetricCard } from "./metric-card"
import { cn } from "@/lib/utils"

interface StatCardProps {
  label: string
  value: string | number
  icon?: LucideIcon
  description?: string
  trend?: { value: string; positive: boolean; label?: string }
  className?: string
}

/**
 * StatCard — compact secondary metric (counts inside a detail page, totals in a
 * summary strip). Renders through MetricCard so both share one shape, one
 * typography scale and one set of semantic colours.
 */
export function StatCard({ label, value, icon, description, trend, className }: StatCardProps) {
  return (
    <MetricCard
      title={label}
      value={value}
      icon={icon}
      description={description}
      trend={trend}
      className={cn(className)}
    />
  )
}

