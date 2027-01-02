"use client"

import type { ReactNode } from "react"
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { CardHeader } from "./ui"

export const CHART_COLORS = ["#2a4696", "#e8a317", "#0e9384", "#d92d20", "#12b76a", "#7a5af8", "#2e90fa", "#dd2590"]

const AXIS = { fontSize: 11, fill: "rgb(var(--c-subtle))" }
const GRID = "rgb(var(--c-line))"

const tooltipStyle = {
  background: "rgb(var(--c-panel))",
  border: "1px solid rgb(var(--c-line))",
  borderRadius: 10,
  fontSize: 12,
  color: "rgb(var(--c-ink))",
  boxShadow: "0 12px 32px -8px rgb(16 24 40 / 0.22)",
}

export interface Series {
  key: string
  name: string
  color?: string
}

export function ChartCard({ title, subtitle, action, children, className }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={`card min-w-0 ${className || ""}`}>
      <CardHeader title={title} subtitle={subtitle} action={action} />
      <div className="p-4">{children}</div>
    </div>
  )
}

export function TrendArea({ data, xKey, series, height = 240, stacked }: { data: any[]; xKey: string; series: Series[]; height?: number; stacked?: boolean }) {
  if (!data.length) return <EmptyChart height={height} />
  return (
    <div style={{ height }} role="img" aria-label={series.map((s) => s.name).join(", ")}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
          <defs>
            {series.map((s, i) => (
              <linearGradient key={s.key} id={`grad-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color || CHART_COLORS[i % CHART_COLORS.length]} stopOpacity={0.28} />
                <stop offset="100%" stopColor={s.color || CHART_COLORS[i % CHART_COLORS.length]} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
          <XAxis dataKey={xKey} tick={AXIS} axisLine={false} tickLine={false} />
          <YAxis tick={AXIS} axisLine={false} tickLine={false} width={54} />
          <Tooltip contentStyle={tooltipStyle} />
          {series.length > 1 ? <Legend wrapperStyle={{ fontSize: 12 }} /> : null}
          {series.map((s, i) => (
            <Area
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.name}
              stackId={stacked ? "1" : undefined}
              stroke={s.color || CHART_COLORS[i % CHART_COLORS.length]}
              strokeWidth={2}
              fill={`url(#grad-${s.key})`}
              isAnimationActive={false}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export function GroupedBars({ data, xKey, series, height = 240, stacked }: { data: any[]; xKey: string; series: Series[]; height?: number; stacked?: boolean }) {
  if (!data.length) return <EmptyChart height={height} />
  return (
    <div style={{ height }} role="img" aria-label={series.map((s) => s.name).join(", ")}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
          <XAxis dataKey={xKey} tick={AXIS} axisLine={false} tickLine={false} />
          <YAxis tick={AXIS} axisLine={false} tickLine={false} width={54} />
          <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "rgb(var(--c-line) / 0.35)" }} />
          {series.length > 1 ? <Legend wrapperStyle={{ fontSize: 12 }} /> : null}
          {series.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.name}
              stackId={stacked ? "1" : undefined}
              fill={s.color || CHART_COLORS[i % CHART_COLORS.length]}
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function Donut({ data, height = 220, colors }: { data: { name: string; value: number }[]; height?: number; colors?: string[] }) {
  const total = data.reduce((s, d) => s + Number(d.value || 0), 0)
  if (!total) return <EmptyChart height={height} />
  const palette = colors || CHART_COLORS
  return (
    <div style={{ height }} role="img" aria-label={data.map((d) => `${d.name} ${d.value}`).join(", ")}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="82%" paddingAngle={2} isAnimationActive={false} stroke="none">
            {data.map((_, i) => (
              <Cell key={i} fill={palette[i % palette.length]} />
            ))}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Lightweight horizontal bars: good for "top N" lists without a chart lib. */
export function HBars({ items, format }: { items: { label: string; value: number; hint?: string }[]; format?: (n: number) => string }) {
  const max = Math.max(...items.map((i) => i.value), 1)
  return (
    <ul className="space-y-3">
      {items.map((item, i) => (
        <li key={`${item.label}-${i}`}>
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="truncate text-ink">{item.label}</span>
            <span className="tabular shrink-0 text-muted">{format ? format(item.value) : item.value}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-panel2">
            <div className="h-full rounded-full bg-brand-600" style={{ width: `${Math.max(3, (item.value / max) * 100)}%` }} />
          </div>
          {item.hint ? <p className="mt-0.5 text-xs text-subtle">{item.hint}</p> : null}
        </li>
      ))}
    </ul>
  )
}

export function EmptyChart({ height = 200 }: { height?: number }) {
  return (
    <div style={{ height }} className="flex items-center justify-center rounded-control border border-dashed border-line text-xs text-subtle">
      —
    </div>
  )
}
