"use client"

import Link from "next/link"
import { ArrowUpRight, Award, CalendarDays, CircleAlert, ClipboardCheck, Wallet } from "lucide-react"
import type { LucideIcon } from "lucide-react"
import { useStudentPortalDashboard } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { PageHeader } from "@/components/ui/page-header"
import DashboardShell from "@/components/dashboard/dashboard-shell"
import { TodayPeriodsCard } from "@/components/dashboard/today-periods-card"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    noDueDate: "No due date",
    couldNotLoad: "Your dashboard could not be loaded",
    checkConnection: "Check your connection and try again.",
    tryAgain: "Try again",
    studentProfile: "Student profile",
    studentFallback: "Student",
    profileAlt: "profile",
    section: "Section {name}",
    enrolled: "Enrolled {date}",
    viewProfile: "View profile",
    academicOverview: "Academic overview",
    attendance: "Attendance",
    presentOf: "{present} present of {total} recorded days",
    noAttendance: "No attendance records yet",
    examResults: "Exam results",
    recordedResults: "Recorded subject results",
    todaysTimetable: "Today's timetable",
    classPeriod: "Class period",
    classPeriods: "Class periods",
    walletBalance: "Wallet balance",
    noWallet: "No wallet account on record",
    currentBalance: "Current available balance",
    recentResults: "Recent exam results",
    latestResult: "Latest recorded result for each subject",
    allResults: "All results",
    noExamResults: "No exam results are available yet.",
    gradeLabel: "Grade {grade}",
    upcomingAssignments: "Upcoming assignments",
    upcomingSub: "Work assigned to your class or section",
    allAssignments: "All assignments",
    noAssignments: "No upcoming assignments are available.",
    general: "General",
    timetableDesc: "Class periods from your assigned section timetable",
    fullTimetable: "Full timetable",
    noTimetable: "No timetable entries are available for today.",
    classFallback: "Class",
    roomNotAssigned: "Room not assigned",
    welcome: "Welcome",
    welcomeDesc: "Your school progress and upcoming work, in one place.",
    classRank: "Class rank",
    rankOf: "{rank} of {size}",
    rankEmpty: "No class rank yet",
    classAverage: "Class average {avg}",
    behaviorPoints: "Behaviour points",
    positivePoints: "{count} positive",
  },
  am: {
    noDueDate: "የመጨረሻ ቀን የለም",
    couldNotLoad: "ዳሽቦርድዎ ሊጫን አልቻለም",
    checkConnection: "ግንኙነትዎን ያረጋግጡና እንደገና ይሞክሩ።",
    tryAgain: "እንደገና ይሞክሩ",
    studentProfile: "የተማሪ መገለጫ",
    studentFallback: "ተማሪ",
    profileAlt: "መገለጫ",
    section: "ምድብ {name}",
    enrolled: "የተመዘገበበት {date}",
    viewProfile: "መገለጫ ይመልከቱ",
    academicOverview: "የትምህርት አጠቃላይ እይታ",
    attendance: "መገኘት",
    presentOf: "{present} ተገኝቷል ከ{total} የተመዘገቡ ቀናት",
    noAttendance: "እስካሁን የመገኘት መዝገብ የለም",
    examResults: "የፈተና ውጤቶች",
    recordedResults: "የተመዘገቡ የትምህርት አይነት ውጤቶች",
    todaysTimetable: "የዛሬ የጊዜ ሰሌዳ",
    classPeriod: "የክፍል ክፍለ ጊዜ",
    classPeriods: "የክፍል ክፍለ ጊዜዎች",
    walletBalance: "የኪስ ቦርሳ ቀሪ ሂሳብ",
    noWallet: "በመዝገብ ላይ የኪስ ቦርሳ ሂሳብ የለም",
    currentBalance: "የአሁን ተገኝነት ቀሪ ሂሳብ",
    recentResults: "የቅርብ ጊዜ የፈተና ውጤቶች",
    latestResult: "ለእያንዳንዱ ትምህርት አይነት የቅርብ ጊዜ ውጤት",
    allResults: "ሁሉም ውጤቶች",
    noExamResults: "እስካሁን የፈተና ውጤቶች አልተገኙም።",
    gradeLabel: "ውጤት {grade}",
    upcomingAssignments: "መጪ ምደባዎች",
    upcomingSub: "ለክፍልዎ ወይም ለምድብዎ የተመደበ ሥራ",
    allAssignments: "ሁሉም ምደባዎች",
    noAssignments: "መጪ ምደባዎች አልተገኙም።",
    general: "አጠቃላይ",
    timetableDesc: "ከተመደበው የምድብ የጊዜ ሰሌዳ የክፍል ክፍለ ጊዜዎች",
    fullTimetable: "ሙሉ የጊዜ ሰሌዳ",
    noTimetable: "ለዛሬ የጊዜ ሰሌዳ መዝገቦች አልተገኙም።",
    classFallback: "ክፍል",
    roomNotAssigned: "ክፍል አልተመደበም",
    welcome: "እንኳን ደህና መጡ",
    welcomeDesc: "የትምህርት ቤት እድገትዎ እና መጪ ሥራዎ በአንድ ቦታ።",
    classRank: "የክፍል ደረጃ",
    rankOf: "{rank} ከ{size}",
    rankEmpty: "የክፍል ደረጃ ገና የለም",
    classAverage: "የክፍል አማካይ {avg}",
    behaviorPoints: "የባህል ነጥቦች",
    positivePoints: "{count} አዎንታዊ",
  },
  om: {
    noDueDate: "Guyyaan dhumaa hin jiru",
    couldNotLoad: "Daashboordiin kee hin fe'amne",
    checkConnection: "Interneetii kee ilaalii irra deebi'ii yaali.",
    tryAgain: "Irra deebi'ii yaali",
    studentProfile: "Eenyummeessa barataa",
    studentFallback: "Barataa",
    profileAlt: "eenyummeessa",
    section: "Kutaa xiqqaa {name}",
    enrolled: "Galmaa'eera {date}",
    viewProfile: "Eenyummeessa ilaali",
    academicOverview: "Ilaalcha waliigalaa barnootaa",
    attendance: "Argannaa",
    presentOf: "{present} argameera kan {total} guyyaa galmaa'ee",
    noAttendance: "Galmeen argannaa ammaaf hin jiru",
    examResults: "Bu'aa qormaataa",
    recordedResults: "Bu'aa barnootaa galmaa'ee",
    todaysTimetable: "Sagantaa yeroo har'aa",
    classPeriod: "Yeroo kutaa",
    classPeriods: "Yeroo kutaa",
    walletBalance: "Baqii walletii",
    noWallet: "Herrega walletii galmee irra hin jiru",
    currentBalance: "Baqii amma jiru",
    recentResults: "Bu'aa qormaataa dhiyoo",
    latestResult: "Bu'aa dhiyoo barnoota tokkoon tokkoon isaa",
    allResults: "Bu'aa hundaa",
    noExamResults: "Bu'aan qormaataa ammaaf hin jiru.",
    gradeLabel: "Qabxii {grade}",
    upcomingAssignments: "Hojiiwwan dhufan",
    upcomingSub: "Hojii kutaa yookaan ramaddii keetiif ramadame",
    allAssignments: "Hojiiwwan hundaa",
    noAssignments: "Hojiiwwan dhufan hin jiran.",
    general: "Waliigala",
    timetableDesc: "Yeroo kutaa sagantaa ramaddii kee irraa",
    fullTimetable: "Sagantaa yeroo guutuu",
    noTimetable: "Har'aaf galmeen sagantaa yeroo hin jiru.",
    classFallback: "Kutaa",
    roomNotAssigned: "Kutaan hin ramadamne",
    welcome: "Baga nagaan dhufte",
    welcomeDesc: "Guddina barnootaa kee fi hojiin dhufu bakka tokkotti.",
    classRank: "Sadarkaa kutaa",
    rankOf: "{rank} keessaa {size}",
    rankEmpty: "Sadarkaan kutaa ammaaf hin jiru",
    classAverage: "Giddu-galeessi kutaa {avg}",
    behaviorPoints: "Qabxii amalaa",
    positivePoints: "{count} gaarii",
  },
  ti: {
    noDueDate: "መዓልቲ ምዝዛም የለን",
    couldNotLoad: "ዳሽቦርድካ ክጽዓን ኣይከኣለን",
    checkConnection: "ግንኙነትካ ኣረጋግጽን እንደገና ፈትን።",
    tryAgain: "እንደገና ፈትን",
    studentProfile: "ፕሮፋይል ተማሃራይ",
    studentFallback: "ተማሃራይ",
    profileAlt: "ፕሮፋይል",
    section: "ክፍሊ {name}",
    enrolled: "ዝተመዝገበሉ {date}",
    viewProfile: "ፕሮፋይል ተዕዘብ",
    academicOverview: "ኣጠቃላይ እይታ ትምህርቲ",
    attendance: "ቅርቦት",
    presentOf: "{present} ቅርበት ካብ {total} ዝተመዝገቡ መዓልታት",
    noAttendance: "ክሳብ ሕጂ ናይ ቅርቦት መዝገብ የለን",
    examResults: "ውጽኢት ፈተናታት",
    recordedResults: "ዝተመዝገቡ ውጽኢታት ትምህርቲ",
    todaysTimetable: "መደብ ሰዓት ሎሚ",
    classPeriod: "ሰዓት ክፍሊ",
    classPeriods: "ሰዓታት ክፍሊ",
    walletBalance: "ቀሪ ሂሳብ ዋሌት",
    noWallet: "ኣብ መዝገብ ዋሌት የለን",
    currentBalance: "ህሉው ቀሪ ሂሳብ",
    recentResults: "ቀረባ ውጽኢት ፈተናታት",
    latestResult: "ንነፍሲ ወከፍ ትምህርቲ ዝቐረበ ውጽኢት",
    allResults: "ኩሎም ውጽኢታት",
    noExamResults: "ክሳብ ሕጂ ውጽኢት ፈተና የለን።",
    gradeLabel: "ነጥቢ {grade}",
    upcomingAssignments: "ዝመጹ ዕማማት",
    upcomingSub: "ንክፍልኻ ወይ ንጉጅለኻ ዝተመደበ ዕማም",
    allAssignments: "ኩሎም ዕማማት",
    noAssignments: "ዝመጹ ዕማማት የለዉን።",
    general: "ጠቕላላ",
    timetableDesc: "ካብ መደብ ሰዓት ናይ ዝተመደበካ ክፍሊ ሰዓታት ክፍሊ",
    fullTimetable: "ምሉእ መደብ ሰዓት",
    noTimetable: "ንሎሚ ናይ መደብ ሰዓት መዝገብ የለን።",
    classFallback: "ክፍሊ",
    roomNotAssigned: "ክፍሊ ኣይተመደበን",
    welcome: "እንቋዕ ደሓን መጻእካ",
    welcomeDesc: "ናይ ቤት ትምህርትኻ ምዕባለን ዝመጽእ ዕማምን ኣብ ሓደ ቦታ።",
  },
}

function formatDueDate(value: string, noDueDate: string): string {
  if (!value) return noDueDate
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString()
}

function SummaryCard({
  href,
  title,
  value,
  detail,
  icon: Icon,
}: {
  href: string
  title: string
  value: string
  detail: string
  icon: LucideIcon
}) {
  return (
    <Link href={href} className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Card className="h-full transition-colors hover:border-primary/40 hover:bg-accent/30">
        <CardContent className="flex items-start justify-between gap-3 p-5">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</p>
            <p className="mt-2 truncate text-2xl font-semibold tabular-nums">{value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
          </div>
          <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        </CardContent>
      </Card>
    </Link>
  )
}

export function StudentDashboardView() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data, isLoading, isError, error, refetch } = useStudentPortalDashboard()
  const grades = data?.subject_grades ?? []
  const schedule = data?.today_schedule ?? []
  const periods =
    data?.today_periods && data.today_periods.length > 0
      ? data.today_periods
      : schedule.map((item, index) => ({
          entry_id: `legacy-${index}`,
          period_number: index + 1,
          start_time: item.time,
          end_time: "",
          status: "upcoming" as const,
          subject_id: null,
          subject: item.subject,
          teacher_id: null,
          teacher_name: "",
          section_id: "",
          section_name: "",
          class_name: "",
          room: item.room,
        }))
  const assignments = data?.upcoming_assignments ?? []
  const hasAttendance = (data?.total_days ?? 0) > 0

  const widgets = isError
    ? [
        <Card key="error" role="alert" className="border-destructive/30">
          <CardContent className="flex flex-col items-start gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <CircleAlert className="mt-0.5 h-5 w-5 text-destructive" />
              <div>
                <p className="font-medium">{t.couldNotLoad}</p>
                <p className="text-sm text-muted-foreground">
                  {error instanceof Error ? error.message : t.checkConnection}
                </p>
              </div>
            </div>
            <Button variant="outline" onClick={() => void refetch()}>{t.tryAgain}</Button>
          </CardContent>
        </Card>,
      ]
    : [
        <Card key="profile" className="border-border/70">
          <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
            <div className="flex min-w-0 items-center gap-4">
              <Avatar className="h-14 w-14 shrink-0">
                {data?.photo_url && <AvatarImage src={data.photo_url} alt={`${data.student_name || t.studentFallback} ${t.profileAlt}`} />}
                <AvatarFallback>
                  {(data?.student_name || "S").split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{t.studentProfile}</p>
                <h2 className="mt-2 truncate text-2xl font-semibold tracking-tight">{data?.student_name || t.studentFallback}</h2>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                  {data?.student_id && <span className="font-mono">{data.student_id}</span>}
                  {data?.grade_name && <span>{data.grade_name}</span>}
                  {data?.section_name && <span>{t.section.replace("{name}", data.section_name)}</span>}
                  {data?.admission_date && <span>{t.enrolled.replace("{date}", formatDueDate(data.admission_date, t.noDueDate))}</span>}
                </div>
              </div>
            </div>
            <Link href="/student/profile" className="inline-flex items-center gap-2 text-sm font-medium text-primary">
              {t.viewProfile} <ArrowUpRight className="h-4 w-4" />
            </Link>
          </CardContent>
        </Card>,
        <section key="overview" aria-labelledby="student-overview-heading" className="space-y-3">
          <h2 id="student-overview-heading" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            {t.academicOverview}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryCard
              href="/student/attendance"
              title={t.attendance}
              value={hasAttendance ? `${data?.attendance_pct ?? 0}%` : "—"}
              detail={hasAttendance
                ? t.presentOf.replace("{present}", String(data?.present_days ?? 0)).replace("{total}", String(data?.total_days ?? 0))
                : t.noAttendance}
              icon={ClipboardCheck}
            />
            <SummaryCard
              href="/student/results"
              title={t.examResults}
              value={String(grades.length)}
              detail={t.recordedResults}
              icon={Award}
            />
            <SummaryCard
              href="/student/timetable"
              title={t.todaysTimetable}
              value={String(schedule.length)}
              detail={schedule.length === 1 ? t.classPeriod : t.classPeriods}
              icon={CalendarDays}
            />
            <SummaryCard
              href="/student/wallet"
              title={t.walletBalance}
              value={data?.wallet_balance == null ? "—" : formatCurrency(data.wallet_balance)}
              detail={data?.wallet_balance == null ? t.noWallet : t.currentBalance}
              icon={Wallet}
            />
            <SummaryCard
              href="/student/results"
              title={t.classRank}
              value={data?.rank ? t.rankOf.replace("{rank}", String(data.rank.rank)).replace("{size}", String(data.rank.class_size)) : "—"}
              detail={data?.rank ? t.classAverage.replace("{avg}", String(data.rank.class_average)) : t.rankEmpty}
              icon={Award}
            />
            <SummaryCard
              href="/student/attendance"
              title={t.behaviorPoints}
              value={String(data?.behavior?.positive_points ?? 0)}
              detail={t.positivePoints.replace("{count}", String(data?.behavior?.positive_count ?? 0))}
              icon={ClipboardCheck}
            />
          </div>
        </section>,
        <div key="academic-records" className="grid gap-4 xl:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div>
                <CardTitle className="text-base">{t.recentResults}</CardTitle>
                <CardDescription>{t.latestResult}</CardDescription>
              </div>
              <Link href="/student/results" className="text-sm font-medium text-primary">{t.allResults}</Link>
            </CardHeader>
            <CardContent>
              {grades.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">{t.noExamResults}</p>
              ) : (
                <ul className="divide-y divide-border">
                  {grades.slice(0, 6).map((grade, index) => (
                    <li key={`${grade.subject}-${index}`} className="flex items-center justify-between gap-3 py-3">
                      <p className="truncate text-sm font-medium">{grade.subject}</p>
                      <div className="shrink-0 text-right">
                        <p className="font-mono text-sm font-semibold tabular-nums">
                          {grade.score} / {grade.max_score}
                        </p>
                        {grade.grade && <p className="text-xs text-muted-foreground">{t.gradeLabel.replace("{grade}", grade.grade)}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div>
                <CardTitle className="text-base">{t.upcomingAssignments}</CardTitle>
                <CardDescription>{t.upcomingSub}</CardDescription>
              </div>
              <Link href="/student/assignments" className="text-sm font-medium text-primary">{t.allAssignments}</Link>
            </CardHeader>
            <CardContent>
              {assignments.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">{t.noAssignments}</p>
              ) : (
                <ul className="divide-y divide-border">
                  {assignments.slice(0, 5).map((assignment, index) => (
                    <li key={`${assignment.title}-${index}`} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{assignment.title}</p>
                        <p className="text-xs text-muted-foreground">{assignment.subject || t.general}</p>
                      </div>
                      <span className="shrink-0 text-xs text-muted-foreground">{formatDueDate(assignment.due_date, t.noDueDate)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>,
        <TodayPeriodsCard
          key="schedule"
          periods={periods}
          summary={data?.period_summary}
          href="/student/timetable"
          showSection={false}
        />,
      ]

  return (
    <DashboardShell
      isLoading={isLoading}
      header={
        <PageHeader
          title={`${t.welcome}${data?.student_name ? `, ${data.student_name}` : ""}`}
          description={t.welcomeDesc}
        />
      }
      widgets={widgets}
    />
  )
}
