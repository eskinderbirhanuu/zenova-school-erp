"use client"

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { FadeInUp } from "@/components/3d/micro-animations"
import { DollarSign } from "lucide-react"
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"
import type { WidgetProps } from "../types"

interface RevenueChartWidgetProps extends WidgetProps {
  data?: { month: string; revenue: number; expenses: number }[]
  title?: string
  description?: string
  /** Displayed legend names for the two areas — defaults keep the original
   * "Revenue"/"Expenses" labels. Data keys stay revenue/expenses internally. */
  seriesNames?: [string, string]
}

export default function RevenueChartWidget({
  data,
  title = "Revenue vs Expenses",
  description = "Monthly financial performance",
  seriesNames = ["Revenue", "Expenses"],
}: RevenueChartWidgetProps) {
  // No mock fallback: an empty series renders an explicit empty state rather
  // than fabricated revenue/expense figures.
  const chartData = data ?? []

  return (
    <FadeInUp delay={0.4}>
      <Card shadow="colored">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <DollarSign className="h-4 w-4 text-primary" /> {title}
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          {chartData.length === 0 ? (
            <div className="flex h-72 items-center justify-center text-sm text-muted-foreground">
              No revenue data yet
            </div>
          ) : (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted/50" />
                <XAxis dataKey="month" className="text-xs" tick={{ fontSize: 12 }} />
                <YAxis className="text-xs" tick={{ fontSize: 12 }} />
                <Tooltip />
                <Area type="monotone" dataKey="revenue" stroke="hsl(var(--primary))" fill="hsl(var(--primary) / 0.15)" name={seriesNames[0]} strokeWidth={2} />
                <Area type="monotone" dataKey="expenses" stroke="hsl(var(--destructive))" fill="hsl(var(--destructive) / 0.08)" name={seriesNames[1]} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          )}
        </CardContent>
      </Card>
    </FadeInUp>
  )
}
