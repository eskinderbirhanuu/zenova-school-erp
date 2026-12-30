"use client"

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { FadeInUp } from "@/components/3d/micro-animations"
import { TrendingUp } from "lucide-react"
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"
import type { WidgetProps } from "../types"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Enrollment Trend",
    description: "Student enrollment over the academic year",
    empty: "No enrollment data yet",
  },
  am: {
    title: "የምዝገባ አዝማሚያ",
    description: "በትምህርት ዓመቱ ውስጥ የተማሪዎች ምዝገባ",
    empty: "እስካሁን የምዝገባ መረጃ የለም",
  },
  om: {
    title: "Adeemsa Galmaa'insaa",
    description: "Galmaa'insi barataa waggaa barnootaa keessatti",
    empty: "Daataan galmaa'insaa hin jiru",
  },
  ti: {
    title: "ኣዝማሚያ ምዝገባ",
    description: "ምዝገባ ተማሃሮ ኣብ ውሽጢ ዓመት ትምህርቲ",
    empty: "ክሳብ ሕጂ ናይ ምዝገባ ዳታ የለን",
  },
}

interface EnrollmentChartWidgetProps extends WidgetProps {
  data?: { month: string; students: number }[]
}

export default function EnrollmentChartWidget({ data }: EnrollmentChartWidgetProps) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  // No mock fallback: an empty series renders an explicit empty state rather
  // than a fabricated trend (all rows must be real API data).
  const chartData = data ?? []

  return (
    <FadeInUp delay={0.3}>
      <Card shadow="colored">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <TrendingUp className="h-4 w-4 text-primary" /> {t.title}
          </CardTitle>
          <CardDescription>{t.description}</CardDescription>
        </CardHeader>
        <CardContent>
          {chartData.length > 0 ? (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted/50" />
                  <XAxis dataKey="month" className="text-xs" tick={{ fontSize: 12 }} />
                  <YAxis className="text-xs" tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="students" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-72 items-center justify-center text-sm text-muted-foreground">
              {t.empty}
            </div>
          )}
        </CardContent>
      </Card>
    </FadeInUp>
  )
}
