"use client"

import { useState } from "react"
import Link from "next/link"
import { ClipboardCheck, FileSpreadsheet, GraduationCap, LayoutGrid, UserCheck, Users } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { KPICard } from "@/components/ui/kpi-card"
import { PageHeader } from "@/components/ui/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import { ErrorState } from "@/components/ui/error-state"
import DashboardShell from "@/components/dashboard/dashboard-shell"
import {
  useAtRiskStudents,
  useAttendanceSummary,
  useBehaviorSummary,
  useDirectorActivity,
  useDirectorOverview,
  useEnrollmentTrend,
  useGradebookStatus,
  useSchoolDay,
  useStaffDuty,
  useUpcomingEvents,
} from "@/hooks/spine"
import { pick, useLang } from "@/lib/i18n"
import { formatDualDate } from "@/lib/ethiopian-date"
import { cn } from "@/lib/utils"

const COPY = {
  en: {
    title: "School dashboard",
    description: "Today at a glance — the live school day, attendance, gradebooks and the people who need help.",
    alerts: "Alerts",
    noAlerts: "Nothing needs attention right now.",
    students: "Students",
    teachers: "Teachers",
    staff: "Staff",
    sections: "Sections",
    attendanceToday: "Attendance today",
    gradebooksComplete: "Gradebooks complete",
    liveMap: "Live school map",
    liveMapDesc: "Periods 1–7 for every section today.",
    noPeriods: "No periods scheduled today.",
    attendanceBySection: "Attendance today by section",
    behavior: "Behaviour overview",
    positive: "Positive points",
    negative: "Negative points",
    incidents: "Incidents",
    noBehavior: "No behaviour points recorded today.",
    gradebooks: "Gradebook status",
    missing: "missing",
    entered: "entered",
    atRisk: "Students needing attention",
    noAtRisk: "No student is at risk today.",
    reasons: { attendance: "Attendance", behaviour: "Behaviour", fees: "Unpaid fees" },
    calendar: "School calendar",
    noEvents: "No upcoming events.",
    staffDuty: "Staff on duty today",
    onDuty: "Teaching",
    onLeave: "On leave",
    absent: "Not teaching",
    activity: "Recent activity",
    noActivity: "No recent activity.",
    enrollment: "Enrollment trend",
    enrolled: "enrolled",
    quickActions: "Quick actions",
    openAttendance: "Open attendance",
    openTimetable: "Open timetable",
    openGradebooks: "Open gradebooks",
    openCalendar: "Open calendar",
    loadError: "Could not load the school dashboard.",
    noStudents: "No students yet.",
    period: "Period",
  },
  am: {
    title: "የትምህርት ቤት ዳሽቦርድ",
    description: "የዛሬ ሁኔታ — የትምህርት ቀኑ፣ መገኘት፣ የውጤት መዝገቦችና እርዳታ የሚፈልጉ ሰዎች።",
    alerts: "ማስጠንቀቂያዎች",
    noAlerts: "አሁን ትኩረት የሚፈልግ ነገር የለም።",
    students: "ተማሪዎች",
    teachers: "መምህራን",
    staff: "ሰራተኞች",
    sections: "ክፍሎች",
    attendanceToday: "የዛሬ መገኘት",
    gradebooksComplete: "የተጠናቀቁ የውጤት መዝገቦች",
    liveMap: "የቀጥታ ትምህርት ቤት ካርታ",
    liveMapDesc: "የዛሬ ክፍሎች 1–7 ለሁሉም ክፍሎች።",
    noPeriods: "ዛሬ ክፍል አልተያዘም።",
    attendanceBySection: "የዛሬ መገኘት በክፍል",
    behavior: "የባህል አጠቃላይ እይታ",
    positive: "አዎንታዊ ነጥቦች",
    negative: "አሉታዊ ነጥቦች",
    incidents: "ክስተቶች",
    noBehavior: "ዛሬ የባህል ነጥብ አልተመዘገበም።",
    gradebooks: "የውጤት መዝገብ ሁኔታ",
    missing: "ያልተሞላ",
    entered: "የተሞላ",
    atRisk: "ትኩረት የሚፈልጉ ተማሪዎች",
    noAtRisk: "ዛሬ አደጋ ላይ ያለ ተማሪ የለም።",
    reasons: { attendance: "መገኘት", behaviour: "ባህል", fees: "ያልተከፈለ ክፍያ" },
    calendar: "የትምህርት ቤት የቀን መቁጠሪያ",
    noEvents: "መጪ ክንውኖች የሉም።",
    staffDuty: "ዛሬ በስራ ላይ ያሉ ሰራተኞች",
    onDuty: "በማስተማር ላይ",
    onLeave: "በፈቃድ ላይ",
    absent: "አይሰጡም",
    activity: "የቅርብ ጊዜ እንቅስቃሴ",
    noActivity: "የቅርብ ጊዜ እንቅስቃሴ የለም።",
    enrollment: "የምዝገባ አዝማሚያ",
    enrolled: "ተመዝግቧል",
    quickActions: "ፈጣን ተግባራት",
    openAttendance: "መገኘት ክፈት",
    openTimetable: "ጊዜ ሰንጠረዥ ክፈት",
    openGradebooks: "የውጤት መዝገቦችን ክፈት",
    openCalendar: "የቀን መቁጠሪያ ክፈት",
    loadError: "የትምህርት ቤቱን ዳሽቦርድ መጫን አልተቻለም።",
    noStudents: "ገና ተማሪ የለም።",
    period: "ክፍል",
  },
  om: {
    title: "Daashboordii mana barumsaa",
    description: "Haala har'aa — guyyaa barnootaa, arganna, galmee qabxii fi warra gargaarsa barbaadan.",
    alerts: "Akeekkachiisa",
    noAlerts: "Amma xiyyeeffannaa barbaadu hin jiru.",
    students: "Barattoota",
    teachers: "Barsiisota",
    staff: "Hojjettoota",
    sections: "Kutaalee",
    attendanceToday: "Arganna har'aa",
    gradebooksComplete: "Galmeewwan qabxii xumuraman",
    liveMap: "Kaartaa mana barumsaa kallattii",
    liveMapDesc: "Kutaalee har'aa 1–7 kutaa hundaaf.",
    noPeriods: "Har'a kutaan hin qindeeffamne.",
    attendanceBySection: "Arganna har'aa kutaan",
    behavior: "Ilaalcha amalaa",
    positive: "Qabxii gaarii",
    negative: "Qabxii gadhee",
    incidents: "Taateewwan",
    noBehavior: "Har'a qabxiin amalaa hin galmeeffamne.",
    gradebooks: "Haala galmee qabxii",
    missing: "hin guutamne",
    entered: "guutameera",
    atRisk: "Barattoota xiyyeeffannaa barbaadan",
    noAtRisk: "Har'a barataan balaa irra jiru hin jiru.",
    reasons: { attendance: "Arganna", behaviour: "Amala", fees: "Kaffaltii hafe" },
    calendar: "Kalaandarii mana barumsaa",
    noEvents: "Taatewwan dhufan hin jiran.",
    staffDuty: "Hojjettoota har'a hojiirra jiran",
    onDuty: "Barsiisaa",
    onLeave: "Boqonnaa irra",
    absent: "Hin barsiisu",
    activity: "Sochii dhiyeenyaa",
    noActivity: "Sochiin dhiyeenyaa hin jiru.",
    enrollment: "Adeemsa galmee",
    enrolled: "galmaa'an",
    quickActions: "Gochawwan ariifataa",
    openAttendance: "Arganna bani",
    openTimetable: "Sagantaa bani",
    openGradebooks: "Galmee qabxii bani",
    openCalendar: "Kalaandarii bani",
    loadError: "Daashboordii mana barumsaa fe'uu hin dandeenye.",
    noStudents: "Ammaaf barattoonni hin jiran.",
    period: "Kutaa",
  },
} as const

const SEVERITY_STYLE: Record<string, string> = {
  destructive: "border-destructive/50 bg-destructive/10 text-destructive",
  warning: "border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  info: "border-blue-500/50 bg-blue-500/10 text-blue-700 dark:text-blue-400",
}

export default function DirectorDashboard() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10))

  const overview = useDirectorOverview(date)
  const schoolDay = useSchoolDay(date)
  const attendance = useAttendanceSummary(date)
  const behavior = useBehaviorSummary(date)
  const gradebooks = useGradebookStatus()
  const atRisk = useAtRiskStudents()
  const staffDuty = useStaffDuty(date)
  const activity = useDirectorActivity()
  const enrollment = useEnrollmentTrend()
  const events = useUpcomingEvents(30)

  const hero = overview.data?.hero
  const totals = overview.data?.totals ?? {}

  const classMap = new Map<string, { subject: string; teacher: string; room: string }>()
  for (const row of schoolDay.data?.periods ?? []) {
    for (const cell of row.sections) {
      classMap.set(`${row.period_number}:${cell.section_id}`, {
        subject: cell.subject,
        teacher: cell.teacher_name,
        room: cell.room,
      })
    }
  }

  return (
    <DashboardShell
      header={
        <PageHeader
          title={t.title}
          description={t.description}
          actions={
            <div className="flex items-center gap-2">
              <label className="sr-only" htmlFor="director-date">
                {t.period}
              </label>
              <input
                id="director-date"
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className="h-10 rounded-md border bg-background px-3 text-sm"
              />
              <Button asChild variant="outline" size="sm">
                <Link href="/director/timetable">{t.openTimetable}</Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/director/attendance">{t.openAttendance}</Link>
              </Button>
            </div>
          }
        />
      }
      widgets={[
        <div key="director" className="space-y-6">
      {overview.isLoading ? (
        <div className="grid gap-4 md:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-24 w-full" />
          ))}
        </div>
      ) : overview.isError ? (
        <ErrorState message={t.loadError} onRetry={() => overview.refetch()} />
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-2xl">{hero?.school_name}</CardTitle>
              <CardDescription>
                {[hero?.academic_year, hero?.semester, hero?.date ? formatDualDate(hero.date) : null]
                  .filter(Boolean)
                  .join(" · ")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2" aria-label={t.alerts}>
                {overview.data?.alerts.length ? (
                  overview.data.alerts.map((alert) => (
                    <Link
                      key={alert.kind}
                      href={alert.link}
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-medium",
                        SEVERITY_STYLE[alert.severity] ?? SEVERITY_STYLE.info,
                      )}
                    >
                      {alert.message}
                    </Link>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">{t.noAlerts}</p>
                )}
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-6">
            <KPICard title={t.students} value={totals.students ?? 0} icon={Users} />
            <KPICard title={t.teachers} value={totals.teachers ?? 0} icon={GraduationCap} />
            <KPICard title={t.staff} value={totals.staff ?? 0} icon={UserCheck} />
            <KPICard title={t.sections} value={totals.sections ?? 0} icon={LayoutGrid} />
            <KPICard title={t.attendanceToday} value={`${overview.data?.attendance_today_pct ?? 0}%`} icon={ClipboardCheck} />
            <KPICard title={t.gradebooksComplete} value={`${overview.data?.gradebooks_complete_pct ?? 0}%`} icon={FileSpreadsheet} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t.liveMap}</CardTitle>
                <CardDescription>{t.liveMapDesc}</CardDescription>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                {schoolDay.data?.periods.length ? (
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr>
                        <th className="p-1 text-left font-medium text-muted-foreground">{t.period}</th>
                        {(schoolDay.data.sections ?? []).map((section) => (
                          <th key={section.section_id} className="p-1 text-left font-medium text-muted-foreground">
                            {section.section_name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {schoolDay.data.periods.map((row) => (
                        <tr key={row.period_number} data-status={row.status}>
                          <td className="p-1 align-top font-semibold">
                            {row.period_number}
                            <span className="block text-xs font-normal text-muted-foreground">
                              {row.start_time}
                            </span>
                          </td>
                          {(schoolDay.data?.sections ?? []).map((section) => {
                            const cell = classMap.get(`${row.period_number}:${section.section_id}`)
                            return (
                              <td
                                key={section.section_id}
                                className={cn(
                                  "p-1 align-top",
                                  row.status === "current" && "bg-emerald-50 dark:bg-emerald-950/30",
                                )}
                              >
                                {cell ? (
                                  <>
                                    <span className="block font-medium">{cell.subject}</span>
                                    <span className="block text-xs text-muted-foreground">
                                      {[cell.teacher, cell.room].filter(Boolean).join(" · ")}
                                    </span>
                                  </>
                                ) : (
                                  <span className="text-muted-foreground">—</span>
                                )}
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="text-sm text-muted-foreground">{t.noPeriods}</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t.attendanceBySection}</CardTitle>
              </CardHeader>
              <CardContent>
                {attendance.data?.sections.length ? (
                  <ul className="space-y-2">
                    {attendance.data.sections.map((row) => (
                      <li key={row.section_id} className="space-y-1">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-medium">{row.section_name}</span>
                          <span className={cn(row.pct < 75 && "text-destructive")}>{row.pct}%</span>
                        </div>
                        <div className="h-2 rounded-full bg-muted">
                          <div
                            className={cn(
                              "h-2 rounded-full",
                              row.pct < 75 ? "bg-destructive" : "bg-emerald-500",
                            )}
                            style={{ width: `${Math.min(100, row.pct)}%` }}
                          />
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {row.present} / {row.total}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">{t.noPeriods}</p>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t.behavior}</CardTitle>
              </CardHeader>
              <CardContent>
                {behavior.data && behavior.data.positive_points + behavior.data.negative_points > 0 ? (
                  <div className="space-y-3">
                    <div className="flex gap-4 text-sm">
                      <span>
                        {t.positive}: <strong>{behavior.data.positive_points}</strong>
                      </span>
                      <span>
                        {t.negative}: <strong>{behavior.data.negative_points}</strong>
                      </span>
                      <span>
                        {t.incidents}: <strong>{behavior.data.incidents}</strong>
                      </span>
                    </div>
                    <ul className="space-y-1 text-sm">
                      {behavior.data.top_classes.map((row) => (
                        <li key={row.section_id} className="flex justify-between">
                          <span>{row.section_name}</span>
                          <Badge variant={row.points < 0 ? "destructive" : "secondary"}>{row.points}</Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">{t.noBehavior}</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t.gradebooks}</CardTitle>
              </CardHeader>
              <CardContent>
                {gradebooks.data?.items.length ? (
                  <ul className="space-y-2 text-sm">
                    {gradebooks.data.items.map((row) => (
                      <li key={row.subject_id} className="flex items-center justify-between">
                        <span>{row.subject}</span>
                        <span className="text-xs text-muted-foreground">
                          {row.results_entered}/{row.exams_total} {t.entered}
                          {row.missing > 0 ? (
                            <Badge variant="destructive" className="ml-2">
                              {row.missing} {t.missing}
                            </Badge>
                          ) : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">{t.noStudents}</p>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t.atRisk}</CardTitle>
              </CardHeader>
              <CardContent>
                {atRisk.data?.items.length ? (
                  <table className="w-full text-sm">
                    <tbody>
                      {atRisk.data.items.map((student) => (
                        <tr key={student.student_id} className="border-b last:border-0">
                          <td className="py-2 font-medium">{student.name}</td>
                          <td className="py-2 text-muted-foreground">{student.section}</td>
                          <td className="py-2">
                            <div className="flex flex-wrap gap-1">
                              {student.reasons.map((reason) => (
                                <Badge key={reason} variant="outline">
                                  {t.reasons[reason as keyof typeof t.reasons] ?? reason}
                                </Badge>
                              ))}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="text-sm text-muted-foreground">{t.noAtRisk}</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t.staffDuty}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {staffDuty.data ? (
                  <>
                    <p>
                      {t.onDuty}: <strong>{staffDuty.data.on_duty.length}</strong>
                    </p>
                    <p>
                      {t.onLeave}: <strong>{staffDuty.data.on_leave.length}</strong>
                    </p>
                    <p>
                      {t.absent}: <strong>{staffDuty.data.absent.length}</strong>
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">{t.noStudents}</p>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>{t.calendar}</CardTitle>
                <Link href="/director/calendar" className="text-sm text-primary hover:underline">
                  {t.openCalendar}
                </Link>
              </CardHeader>
              <CardContent>
                {events.data?.items.length ? (
                  <ul className="space-y-2 text-sm">
                    {events.data.items.slice(0, 7).map((event) => (
                      <li key={event.id} className="flex justify-between gap-2">
                        <span className="font-medium">{event.title}</span>
                        <span className="text-muted-foreground">{event.event_date?.slice(0, 10)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">{t.noEvents}</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t.activity}</CardTitle>
              </CardHeader>
              <CardContent>
                {activity.data?.items.length ? (
                  <ul className="space-y-2 text-sm">
                    {activity.data.items.slice(0, 8).map((entry, index) => (
                      <li key={`${entry.created_at}-${index}`} className="flex justify-between gap-2">
                        <span>
                          <strong>{entry.actor}</strong> {entry.action} {entry.table_name}
                        </span>
                        <span className="text-muted-foreground">{entry.created_at?.slice(0, 16)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">{t.noActivity}</p>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>{t.enrollment}</CardTitle>
            </CardHeader>
            <CardContent>
              {enrollment.data?.items.length ? (
                <div className="flex flex-wrap gap-3 text-sm">
                  {enrollment.data.items.map((point) => (
                    <div key={point.month} className="rounded-md border px-3 py-2">
                      <p className="text-xs text-muted-foreground">{point.label}</p>
                      <p className="font-semibold">
                        {point.enrolled} {t.enrolled}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">{t.noStudents}</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t.quickActions}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <Link href="/director/attendance">{t.openAttendance}</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/director/timetable">{t.openTimetable}</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/director/gradebooks">{t.openGradebooks}</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/director/calendar">{t.openCalendar}</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/director/messages">{t.liveMap}</Link>
              </Button>
            </CardContent>
          </Card>
        </>
      )}
        </div>,
      ]}
    />
  )
}
