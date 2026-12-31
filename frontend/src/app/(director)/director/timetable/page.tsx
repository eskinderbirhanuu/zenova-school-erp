"use client"

import { useState } from "react"
import { PageHeader } from "@/components/ui/page-header"
import DashboardShell from "@/components/dashboard/dashboard-shell"
import { TodayPeriodsCard } from "@/components/dashboard/today-periods-card"
import { useTimetableToday } from "@/hooks/spine"

export default function DirectorTimetablePage() {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10))
  const today = useTimetableToday(date)

  return (
    <DashboardShell
      header={
        <PageHeader
          title="Timetable"
          description="Every section's periods for the selected date."
          actions={
            <input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="h-10 rounded-md border bg-background px-3 text-sm"
              aria-label="Timetable date"
            />
          }
        />
      }
      widgets={[
        <TodayPeriodsCard
          key="periods"
          periods={today.data?.periods ?? []}
          summary={today.data?.summary}
          isLoading={today.isLoading}
        />,
      ]}
    />
  )
}
