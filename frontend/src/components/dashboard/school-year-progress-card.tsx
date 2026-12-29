"use client"

import { useMemo } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { CalendarRange, CalendarClock } from "lucide-react"
import { useAcademicYears, useSemesters } from "@/hooks/queries"
import { FadeInUp } from "@/components/3d/micro-animations"
import type { AcademicYear, Semester } from "@/types/api"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    academicCalendar: "Academic Calendar",
    noYearConfigured: "No academic year configured",
    noYearBody: "No academic year has been set up for this school yet.",
    termElapsed: "of the term elapsed",
    daysRemaining: "days remaining",
    semesterProgress: "Semester progress",
    termStarts: "Term starts",
    termEnds: "Term ends",
    notSet: "Not set",
    statusDatesNotSet: "Dates not set",
    statusUpcoming: "Upcoming",
    statusCompleted: "Completed",
    statusInProgress: "In progress",
  },
  am: {
    academicCalendar: "የትምህርት ቀን መቁጠሪያ",
    noYearConfigured: "የትምህርት ዘመን አልተዋቀረም",
    noYearBody: "ለዚህ ትምህርት ቤት እስካሁን የትምህርት ዘመን አልተዘጋጀም።",
    termElapsed: "ከዘመኑ ያለፈ",
    daysRemaining: "ቀሪ ቀናት",
    semesterProgress: "የሴሚስተር ሂደት",
    termStarts: "የዘመን መጀመሪያ",
    termEnds: "የዘመን መጨረሻ",
    notSet: "አልተቀመጠም",
    statusDatesNotSet: "ቀኖች አልተቀመጡም",
    statusUpcoming: "መጪ",
    statusCompleted: "ተጠናቋል",
    statusInProgress: "በሂደት ላይ",
  },
  om: {
    academicCalendar: "Kalaandarii Barnootaa",
    noYearConfigured: "Waggaan barnootaa hin qindaa'in",
    noYearBody: "Mana barumsaa kanaaf ammaaf waggaan barnootaa hin qindaa'in.",
    termElapsed: "yeroo barnootaa keessaa darbe",
    daysRemaining: "guyyoota hafan",
    semesterProgress: "Adeemsa simisteerii",
    termStarts: "Yeroon barnootaa eegala",
    termEnds: "Yeroon barnootaa xumurama",
    notSet: "Hin qindaa'in",
    statusDatesNotSet: "Guyyaan hin qindaa'in",
    statusUpcoming: "Dhufaa jira",
    statusCompleted: "Xumurameera",
    statusInProgress: "Adeemsa irra jira",
  },
  ti: {
    academicCalendar: "ኣካዳሚክ ካላንደር",
    noYearConfigured: "ዓመት ትምህርቲ ኣይተዋቀረን",
    noYearBody: "ነዚ ቤት ትምህርቲ ክሳብ ሕጂ ዓመት ትምህርቲ ኣይተዘጋጀን።",
    termElapsed: "ካብ እዋን ትምህርቲ ዝሓለፈ",
    daysRemaining: "ዝተረፉ መዓልታት",
    semesterProgress: "ምዕባለ ሴምስተር",
    termStarts: "እዋን ትምህርቲ ይጅምር",
    termEnds: "እዋን ትምህርቲ ይውዳእ",
    notSet: "ኣይተቐመጠን",
    statusDatesNotSet: "መዓልታት ኣይተቐመጣን",
    statusUpcoming: "ዝመጽእ",
    statusCompleted: "ተወዲኡ",
    statusInProgress: "ኣብ ሂደት",
  },
}

const DAY_MS = 86_400_000

function parseDate(value?: string | null): Date | null {
  if (!value) return null
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

function daysBetween(from: Date, to: Date): number {
  return Math.ceil((to.getTime() - from.getTime()) / DAY_MS)
}

/** Current academic year: the flagged one, else the most recently started. */
function pickYear(years: AcademicYear[]): AcademicYear | null {
  if (years.length === 0) return null
  const flagged = years.find((y) => y.is_current)
  if (flagged) return flagged
  return [...years].sort(
    (a, b) => (parseDate(b.start_date)?.getTime() ?? 0) - (parseDate(a.start_date)?.getTime() ?? 0),
  )[0]
}

/** Active semester (today inside its range), else the next one, else the last. */
function pickSemester(semesters: Semester[], yearId: string, now: Date): Semester | null {
  const scoped = semesters.filter((s) => s.academic_year_id === yearId)
  if (scoped.length === 0) return null
  const active = scoped.find((s) => {
    const start = parseDate(s.start_date)
    const end = parseDate(s.end_date)
    return !!start && !!end && now >= start && now <= end
  })
  if (active) return active
  const upcoming = scoped
    .map((s) => ({ s, start: parseDate(s.start_date) }))
    .filter((x): x is { s: Semester; start: Date } => !!x.start && x.start > now)
    .sort((a, b) => a.start.getTime() - b.start.getTime())
  if (upcoming.length > 0) return upcoming[0].s
  return scoped[scoped.length - 1]
}

function formatDay(value: string | null | undefined, notSet: string): string {
  const d = parseDate(value)
  return d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : notSet
}

/**
 * School academic-calendar progress from the real academic year + semester
 * dates. Shows an explicit empty state instead of inventing a term length when
 * the school has not configured its dates.
 */
export default function SchoolYearProgressCard({ delay = 0.35 }: { delay?: number }) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: years, isLoading: loadingYears } = useAcademicYears()

  const now = useMemo(() => new Date(), [])
  const year = useMemo(() => pickYear(years ?? []), [years])
  // GET /semesters requires academic_year_id, so scope the request to the year
  // shown on the card instead of fetching blindly (QA bug B10).
  const { data: semesters, isLoading: loadingSemesters } = useSemesters(
    year ? { academic_year_id: year.id } : undefined,
  )
  const semester = useMemo(
    () => (year ? pickSemester(semesters ?? [], year.id, now) : null),
    [year, semesters, now],
  )

  const start = parseDate(semester?.start_date)
  const end = parseDate(semester?.end_date)
  const totalDays = start && end ? Math.max(daysBetween(start, end), 1) : 0
  const elapsed = start && end ? Math.min(Math.max(daysBetween(start, now), 0), totalDays) : 0
  const pct = totalDays > 0 ? Math.round((elapsed / totalDays) * 100) : 0
  const daysLeft = end ? Math.max(daysBetween(now, end), 0) : 0
  const status = !start || !end ? "notSet" : now < start ? "upcoming" : now > end ? "completed" : "inProgress"
  const statusLabel =
    status === "notSet" ? t.statusDatesNotSet
    : status === "upcoming" ? t.statusUpcoming
    : status === "completed" ? t.statusCompleted
    : t.statusInProgress

  if (loadingYears || loadingSemesters) {
    return (
      <FadeInUp delay={delay}>
        <Card shadow="colored">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarRange className="h-4 w-4 text-primary" /> {t.academicCalendar}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-24 animate-pulse rounded-xl bg-muted/40" />
          </CardContent>
        </Card>
      </FadeInUp>
    )
  }

  return (
    <FadeInUp delay={delay}>
      <Card shadow="colored">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarRange className="h-4 w-4 text-primary" /> {t.academicCalendar}
          </CardTitle>
          <CardDescription>
            {year ? year.name : t.noYearConfigured}
            {semester ? ` — ${semester.name}` : ""}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {!year ? (
            <p className="text-sm text-muted-foreground">
              {t.noYearBody}
            </p>
          ) : (
            <>
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-3xl font-bold tabular-nums">{pct}%</p>
                  <p className="text-xs text-muted-foreground">{t.termElapsed}</p>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-semibold tabular-nums text-primary">
                    {status === "inProgress" ? daysLeft : "—"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {status === "inProgress" ? t.daysRemaining : statusLabel}
                  </p>
                </div>
              </div>
              <div
                className="h-2.5 overflow-hidden rounded-full bg-muted/50"
                role="progressbar"
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={t.semesterProgress}
              >
                <div
                  className="h-full rounded-full bg-primary transition-all duration-700 ease-out"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div className="flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-xs text-muted-foreground">{t.termStarts}</p>
                    <p className="font-medium">{formatDay(semester?.start_date, t.notSet)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-xs text-muted-foreground">{t.termEnds}</p>
                    <p className="font-medium">{formatDay(semester?.end_date, t.notSet)}</p>
                  </div>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </FadeInUp>
  )
}
