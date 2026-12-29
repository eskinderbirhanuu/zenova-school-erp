"use client"

import { useMemo } from "react"
import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { StatusBadge } from "@/components/ui/status-badge"
import { CalendarCheck, CalendarClock } from "lucide-react"
import { useExams } from "@/hooks/queries"
import { FadeInUp } from "@/components/3d/micro-animations"
import type { Exam } from "@/types/api"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Upcoming Exams",
    description: "Next {limit} scheduled exams",
    empty: "No upcoming exams scheduled.",
    exam: "Exam",
    enterResults: "Enter exam results",
    today: "Today",
    tomorrow: "Tomorrow",
    inDays: "in {days} days",
  },
  am: {
    title: "መጪ ፈተናዎች",
    description: "ቀጣይ {limit} የተያዙ ፈተናዎች",
    empty: "መጪ ፈተና አልተያዘም።",
    exam: "ፈተና",
    enterResults: "የፈተና ውጤት አስገባ",
    today: "ዛሬ",
    tomorrow: "ነገ",
    inDays: "በ{days} ቀናት ውስጥ",
  },
  om: {
    title: "Qormaata Dhufaa",
    description: "Qormaata yeroo {limit} itti aanu",
    empty: "Qormaanni dhufu hin sagantaa'e.",
    exam: "Qormaata",
    enterResults: "Bu'aa qormaataa galchi",
    today: "Har'a",
    tomorrow: "Boru",
    inDays: "guyyaa {days} keessatti",
  },
  ti: {
    title: "ዝመጽኡ ፈተናታት",
    description: "ቀጻሊ {limit} ዝተመደቡ ፈተናታት",
    empty: "ዝመጽእ ፈተና ኣይተመደበን።",
    exam: "ፈተና",
    enterResults: "ውጽኢት ፈተና ኣእቱ",
    today: "ሎሚ",
    tomorrow: "ጽባሕ",
    inDays: "ኣብ {days} መዓልታት",
  },
}

const DAY_MS = 86_400_000

function startOfDay(d: Date): Date {
  const copy = new Date(d)
  copy.setHours(0, 0, 0, 0)
  return copy
}

function countdown(
  date: Date,
  today: Date,
  labels: { today: string; tomorrow: string; inDays: string },
): { label: string; variant: "info" | "warning" | "success" } {
  const diff = Math.round((startOfDay(date).getTime() - today.getTime()) / DAY_MS)
  if (diff <= 0) return { label: labels.today, variant: "warning" }
  if (diff === 1) return { label: labels.tomorrow, variant: "warning" }
  if (diff <= 7) return { label: labels.inDays.replace("{days}", String(diff)), variant: "info" }
  return { label: labels.inDays.replace("{days}", String(diff)), variant: "success" }
}

/**
 * The teacher's next scheduled exams, straight from /exams (real exam_date,
 * subject_name, class_name, exam_type_name). Past and undated exams are
 * excluded rather than guessed.
 */
export default function UpcomingExamsCard({ delay = 0.45, limit = 5 }: { delay?: number; limit?: number }) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: exams, isLoading } = useExams()
  const today = useMemo(() => startOfDay(new Date()), [])

  const upcoming = useMemo(() => {
    return (exams ?? [])
      .map((exam) => ({ exam, date: exam.exam_date ? new Date(exam.exam_date) : null }))
      .filter((x): x is { exam: Exam; date: Date } =>
        !!x.date && !Number.isNaN(x.date.getTime()) && x.date.getTime() >= today.getTime(),
      )
      .sort((a, b) => a.date.getTime() - b.date.getTime())
      .slice(0, limit)
  }, [exams, today, limit])

  return (
    <FadeInUp delay={delay}>
      <Card shadow="colored">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarCheck className="h-4 w-4 text-primary" /> {t.title}
          </CardTitle>
          <CardDescription>{t.description.replace("{limit}", String(limit))}</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="h-24 animate-pulse rounded-xl bg-muted/40" />
          ) : upcoming.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.empty}</p>
          ) : (
            <div className="space-y-3">
              {upcoming.map(({ exam, date }) => {
                const cd = countdown(date, today, t)
                return (
                  <div key={exam.id} className="flex items-center gap-3 rounded-xl border border-border/50 p-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <CalendarClock className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{exam.subject_name || t.exam}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {[exam.exam_type_name, exam.class_name].filter(Boolean).join(" - ") ||
                          date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                      </p>
                    </div>
                    <StatusBadge status={cd.label} variant={cd.variant} />
                  </div>
                )
              })}
              <Link href="/teacher/grades/enter" className="inline-block text-xs font-medium text-primary hover:underline">
                {t.enterResults}
              </Link>
            </div>
          )}
        </CardContent>
      </Card>
    </FadeInUp>
  )
}
