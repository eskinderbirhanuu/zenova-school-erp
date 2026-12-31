"use client"

import Link from "next/link"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { pick, useLang } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { PeriodRow, PeriodSummary } from "@/services/spine"

const COPY = {
  en: {
    title: "Today's periods",
    description: "Periods 1–7 for today, with the running one marked.",
    now: "Now",
    next: "Next",
    past: "Done",
    upcoming: "Later",
    period: "Period",
    empty: "No periods scheduled for today.",
    loading: "Loading today's periods…",
    open: "Open timetable",
    teacher: "Teacher",
    room: "Room",
  },
  am: {
    title: "የዛሬ ክፍሎች",
    description: "የዛሬ ክፍሎች 1–7 ከአሁኑ ክፍል ምልክት ጋር።",
    now: "አሁን",
    next: "ቀጣይ",
    past: "ተጠናቋል",
    upcoming: "በኋላ",
    period: "ክፍል",
    empty: "ለዛሬ ክፍል አልተያዘም።",
    loading: "የዛሬ ክፍሎች በመጫን ላይ…",
    open: "ጊዜ ሰንጠረዥ ክፈት",
    teacher: "መምህር",
    room: "ክፍር ቁጥር",
  },
  om: {
    title: "Kutaa har'aa",
    description: "Kutaalee har'aa 1–7, kan amma jiru mallattoo qabu.",
    now: "Amma",
    next: "Itti aanu",
    past: "Xumurame",
    upcoming: "Booda",
    period: "Kutaa",
    empty: "Har'aaf kutaan hin qindeeffamne.",
    loading: "Kutaalee har'aa fe'aa jira…",
    open: "Sagantaa bani",
    teacher: "Barsiisaa",
    room: "Kutaa",
  },
} as const

const STATUS_STYLE: Record<PeriodRow["status"], string> = {
  current: "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30",
  next: "border-blue-500 bg-blue-50 dark:bg-blue-950/30",
  past: "border-transparent bg-muted/40 opacity-70",
  upcoming: "border-transparent bg-muted/20",
}

interface TodayPeriodsCardProps {
  periods: PeriodRow[]
  summary?: PeriodSummary
  isLoading?: boolean
  href?: string
  /** Hide the class column on a student's own timetable. */
  showSection?: boolean
}

/** Today's periods 1–7 with the running period marked — shared by all roles. */
export function TodayPeriodsCard({
  periods,
  summary,
  isLoading = false,
  href,
  showSection = true,
}: TodayPeriodsCardProps) {
  const [lang] = useLang()
  const t = pick(COPY, lang)

  const statusLabel = (status: PeriodRow["status"]) => {
    if (status === "current") return t.now
    if (status === "next") return t.next
    if (status === "past") return t.past
    return t.upcoming
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>{t.title}</CardTitle>
          <CardDescription>{t.description}</CardDescription>
        </div>
        {href ? (
          <Link href={href} className="text-sm font-medium text-primary underline-offset-4 hover:underline">
            {t.open}
          </Link>
        ) : null}
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">{t.loading}</p>
        ) : periods.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.empty}</p>
        ) : (
          <ol className="space-y-2" aria-label={t.title}>
            {periods.map((period) => (
              <li
                key={period.entry_id}
                data-status={period.status}
                className={cn(
                  "flex items-center gap-3 rounded-lg border px-3 py-2",
                  STATUS_STYLE[period.status],
                )}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-background text-sm font-semibold">
                  {period.period_number}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{period.subject || "—"}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {period.start_time}
                    {period.end_time ? `–${period.end_time}` : ""}
                    {showSection && period.section_name ? ` · ${period.class_name} ${period.section_name}` : ""}
                    {period.teacher_name ? ` · ${period.teacher_name}` : ""}
                    {period.room ? ` · ${period.room}` : ""}
                  </p>
                </div>
                <span className="shrink-0 text-xs font-medium text-muted-foreground">
                  {statusLabel(period.status)}
                </span>
              </li>
            ))}
          </ol>
        )}
        {summary?.current ? (
          <p className="mt-3 text-xs text-muted-foreground">
            {t.now}: {summary.current.subject} · {summary.current.start_time}–{summary.current.end_time}
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}
