"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { PageHeader } from "@/components/ui/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import DashboardShell from "@/components/dashboard/dashboard-shell"
import { useAttendanceSummary } from "@/hooks/spine"
import { cn } from "@/lib/utils"

export default function DirectorAttendancePage() {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10))
  const summary = useAttendanceSummary(date)

  return (
    <DashboardShell
      header={
        <PageHeader
          title="Attendance today"
          description="Per-section presence for the selected date."
          actions={
            <input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="h-10 rounded-md border bg-background px-3 text-sm"
              aria-label="Attendance date"
            />
          }
        />
      }
      widgets={[
        <Card key="attendance">
        <CardHeader>
          <CardTitle>{summary.data?.date ?? date}</CardTitle>
          <CardDescription>Present + late over the records marked for the day.</CardDescription>
        </CardHeader>
        <CardContent>
          {summary.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : summary.data?.sections.length ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-2">Section</th>
                  <th className="py-2">Present</th>
                  <th className="py-2">Late</th>
                  <th className="py-2">Absent</th>
                  <th className="py-2">%</th>
                </tr>
              </thead>
              <tbody>
                {summary.data.sections.map((row) => (
                  <tr key={row.section_id} className="border-t">
                    <td className="py-2 font-medium">{row.section_name}</td>
                    <td className="py-2">{row.present}</td>
                    <td className="py-2">{row.late}</td>
                    <td className="py-2">{row.absent}</td>
                    <td className={cn("py-2 font-semibold", row.pct < 75 && "text-destructive")}>{row.pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-sm text-muted-foreground">No attendance marked for this date.</p>
          )}
        </CardContent>
        </Card>,
      ]}
    />
  )
}
