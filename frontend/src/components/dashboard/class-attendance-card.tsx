"use client"

import { useMemo } from "react"
import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { CheckCircle2, XCircle, Clock3, ShieldCheck, AlertTriangle } from "lucide-react"
import { useAttendance, useMyTimetable } from "@/hooks/queries"
import { FadeInUp } from "@/components/3d/micro-animations"
import { cn } from "@/lib/utils"
import type { Attendance } from "@/types/api"

type AttendanceRow = Attendance & { student_name?: string }

const STATUS_TILES = [
  { key: "present", label: "Present", icon: CheckCircle2, className: "bg-success/10 text-success" },
  { key: "absent", label: "Absent", icon: XCircle, className: "bg-destructive/10 text-destructive" },
  { key: "late", label: "Late", icon: Clock3, className: "bg-warning/10 text-warning" },
  { key: "excused", label: "Excused", icon: ShieldCheck, className: "bg-info/10 text-info" },
] as const

/**
 * Today's attendance records plus the classes the teacher has today. Counts
 * come only from real attendance rows — and, because the attendance API is not
 * teacher-scoped, the card labels them as school-wide rather than implying
 * they are this teacher's own classes (see the me/attendance/summary gap).
 * When nothing is marked the card says so and links to the marking screen
 * instead of showing a fabricated rate.
 */
export default function ClassAttendanceCard({ delay = 0.4 }: { delay?: number }) {
  const today = new Date().toISOString().slice(0, 10)
  const { data: records, isLoading: loadingRecords } = useAttendance({ date: today })
  const { data: timetable, isLoading: loadingTimetable } = useMyTimetable()

  const rows = (records ?? []) as AttendanceRow[]
  const loading = loadingRecords || loadingTimetable

  const counts = useMemo(() => {
    const c: Record<string, number> = { present: 0, absent: 0, late: 0, excused: 0, other: 0 }
    for (const r of rows) {
      const status = (r.status || "").toLowerCase()
      if (status !== "other" && status in c) c[status] += 1
      else c.other += 1
    }
    return c
  }, [rows])

  const marked = rows.length

  const todayClasses = useMemo(() => {
    const dow = new Date().getDay()
    const names = new Set<string>()
    for (const entry of timetable ?? []) {
      if (entry.day_of_week !== dow) continue
      const enriched = entry as unknown as { class_name?: string; subject_name?: string }
      names.add(enriched.class_name || enriched.subject_name || "Class")
    }
    return [...names]
  }, [timetable])

  const dateLabel = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  })

  return (
    <FadeInUp delay={delay}>
      <Card shadow="colored">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CheckCircle2 className="h-4 w-4 text-primary" /> Attendance Today
          </CardTitle>
          <CardDescription>{dateLabel} · school-wide records</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {loading ? (
            <div className="h-24 animate-pulse rounded-xl bg-muted/40" />
          ) : marked === 0 ? (
            <div className="flex flex-col gap-3 rounded-xl border border-warning/30 bg-warning/5 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
                <div>
                  <p className="text-sm font-medium">No attendance marked yet today</p>
                  <p className="text-xs text-muted-foreground">
                    {todayClasses.length > 0
                      ? "You have " + todayClasses.length + " class(es) scheduled today."
                      : "Marking takes a minute and keeps guardians informed."}
                  </p>
                </div>
              </div>
              <Link href="/teacher/attendance/mark">
                <Button size="sm">Mark attendance</Button>
              </Link>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {STATUS_TILES.map((tile) => {
                  const Icon = tile.icon
                  return (
                    <div key={tile.key} className="rounded-xl border border-border/50 p-3">
                      <div className={cn("mb-2 inline-flex h-8 w-8 items-center justify-center rounded-lg", tile.className)}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <p className="text-xl font-semibold tabular-nums">{counts[tile.key]}</p>
                      <p className="text-xs text-muted-foreground">{tile.label}</p>
                    </div>
                  )
                })}
              </div>
              <p className="text-xs text-muted-foreground">
                {marked} record{marked !== 1 ? "s" : ""} marked today
                {counts.other > 0 ? " - " + counts.other + " with another status" : ""}
              </p>
            </>
          )}

          {!loading && todayClasses.length > 0 && (
            <p className="text-xs font-medium text-muted-foreground">Your classes today</p>
          )}
          {!loading && todayClasses.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {todayClasses.map((name) => (
                <span key={name} className="rounded-full border border-border/50 bg-muted/30 px-3 py-1 text-xs font-medium">
                  {name}
                </span>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </FadeInUp>
  )
}
