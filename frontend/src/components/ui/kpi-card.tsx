"use client"

/**
 * KPICard — legacy entry point kept for backwards compatibility.
 *
 * The visual implementation lives in `metric-card.tsx` (`MetricCard`), which is
 * now the single KPI surface used by every dashboard. This wrapper exists so the
 * ~15 dashboards that already import KPICard inherit the new design without a
 * risky mass rename.
 */
import { MetricCard, type MetricCardProps } from "./metric-card"

export type KPICardProps = MetricCardProps

export function KPICard(props: KPICardProps) {
  return <MetricCard {...props} />
}

export { MetricGrid } from "./metric-card"

