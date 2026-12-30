"use client"

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { FadeInUp } from "@/components/3d/micro-animations"
import { DollarSign } from "lucide-react"
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"
import type { WidgetProps } from "../types"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Revenue vs Expenses",
    description: "Monthly financial performance",
    empty: "No revenue data yet",
    revenue: "Revenue",
    expenses: "Expenses",
  },
  am: {
    title: "ገቢ እና ወጪ",
    description: "ወርሃዊ የፋይናንስ አፈጻጸም",
    empty: "እስካሁን የገቢ መረጃ የለም",
    revenue: "ገቢ",
    expenses: "ወጪ",
  },
  om: {
    title: "Galii fi Baasii",
    description: "Raawwii faayinaansii ji'aa",
    empty: "Daataan galii hin jiru",
    revenue: "Galii",
    expenses: "Baasii",
  },
  ti: {
    title: "ኣታዊ ምስ ወጻኢታት",
    description: "ወርሃዊ ኣፈጻጽማ ፋይናንስ",
    empty: "ክሳብ ሕጂ ናይ ኣታዊ ዳታ የለን",
    revenue: "ኣታዊ",
    expenses: "ወጻኢታት",
  },
}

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
  title,
  description,
  seriesNames,
}: RevenueChartWidgetProps) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const resolvedTitle = title ?? t.title
  const resolvedDescription = description ?? t.description
  const resolvedSeries: [string, string] = seriesNames ?? [t.revenue, t.expenses]
  // No mock fallback: an empty series renders an explicit empty state rather
  // than fabricated revenue/expense figures.
  const chartData = data ?? []

  return (
    <FadeInUp delay={0.4}>
      <Card shadow="colored">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <DollarSign className="h-4 w-4 text-primary" /> {resolvedTitle}
          </CardTitle>
          <CardDescription>{resolvedDescription}</CardDescription>
        </CardHeader>
        <CardContent>
          {chartData.length === 0 ? (
            <div className="flex h-72 items-center justify-center text-sm text-muted-foreground">
              {t.empty}
            </div>
          ) : (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted/50" />
                <XAxis dataKey="month" className="text-xs" tick={{ fontSize: 12 }} />
                <YAxis className="text-xs" tick={{ fontSize: 12 }} />
                <Tooltip />
                <Area type="monotone" dataKey="revenue" stroke="hsl(var(--primary))" fill="hsl(var(--primary) / 0.15)" name={resolvedSeries[0]} strokeWidth={2} />
                <Area type="monotone" dataKey="expenses" stroke="hsl(var(--destructive))" fill="hsl(var(--destructive) / 0.08)" name={resolvedSeries[1]} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          )}
        </CardContent>
      </Card>
    </FadeInUp>
  )
}
