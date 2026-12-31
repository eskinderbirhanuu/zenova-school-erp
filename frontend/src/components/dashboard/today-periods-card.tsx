"use client"

import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { FadeInUp } from "@/components/3d/micro-animations"
import { Clock, GraduationCap, MapPin, Users } from "lucide-react"
import { cn } from "@/lib/utils"
import type { PeriodItem, TodayPeriods } from "@/services/api"

interface TodayPeriodsCardProps {
  periods?: TodayPeriods["periods"]
  currentPeriod?: number | null
  nextPeriod?: number | null
  currentSubject?: string | null
  nextSubject?: string | null
  nextStartTime?: string | null
  title?: string
  /** Teacher view: show the class of every period instead of the room only. */
  showSection?: boolean
  delay?: number
}

const STATUS_STYLES: Record<PeriodItem["status"], string> = {
  current: "border-emerald-500/40 bg-emerald-500/10",
  next: "border-primary/40 bg-primary/5",
  past: "border-border/40 opacity-60",
  upcoming: "border-border/40",
}

/**
 * The 1st .. 7th period of the day.
 *
 * One component for every role so the parent, the student, the teacher and
 * the director read exactly the same schedule — same order, same
 * past / running / next markers.
 */
export default function TodayPeriodsCard({
  periods = [],
  currentPeriod = null,
  nextPeriod = null,
  currentSubject = null,
  nextSubject = null,
  nextStartTime = null,
  title = "Today's periods",
  showSection = false,
  delay = 0.2,
}: TodayPeriodsCardProps) {
  return (
    <FadeInUp delay={delay}>
      <Card className="border-border/40 bg-card/80 backdrop-blur-sm">
        <CardContent className="p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-base font-semibold">{title}</h3>
            {currentPeriod ? (
              <Badge className="bg-emerald-500 text-white">Period {currentPeriod} · {currentSubject ?? "—"}</Badge>
            ) : null}
            {nextPeriod ? (
              <Badge variant="outline">
                Next · Period {nextPeriod} · {nextSubject ?? "—"}{nextStartTime ? ` (${nextStartTime})` : ""}
              </Badge>
            ) : null}
          </div>

          {periods.length === 0 ? (
            <p className="text-sm text-muted-foreground">No periods scheduled for today.</p>
          ) : (
            <ol className="space-y-2">
              {periods.map((period, index) => (
                <li
                  key={period.entry_id || `${period.period_number}-${index}`}
                  className={cn(
                    "flex items-center gap-3 rounded-xl border px-3 py-2 transition-colors",
                    STATUS_STYLES[period.status],
                  )}
                >
                  <span
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                      period.status === "current"
                        ? "bg-emerald-500 text-white"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    {period.period_number ?? index + 1}
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{period.subject ?? "No subject"}</p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {period.start_time ?? "--:--"} – {period.end_time ?? "--:--"}
                      </span>
                      {period.room ? (
                        <span className="flex items-center gap-1"><MapPin className="h-3 w-3" /> {period.room}</span>
                      ) : null}
                      {showSection && period.section_name ? (
                        <span className="flex items-center gap-1"><Users className="h-3 w-3" /> {period.section_name}</span>
                      ) : null}
                      {period.teacher_name ? (
                        <span className="flex items-center gap-1"><GraduationCap className="h-3 w-3" /> {period.teacher_name}</span>
                      ) : null}
                    </div>
                  </div>

                  {period.status === "current" ? (
                    <Badge className="bg-emerald-500 text-white">Now</Badge>
                  ) : period.status === "next" ? (
                    <Badge variant="outline">Next</Badge>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>
    </FadeInUp>
  )
}
