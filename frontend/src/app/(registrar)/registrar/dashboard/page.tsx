"use client"

import { KPICard } from "@/components/ui/kpi-card"
import { Button } from "@/components/ui/button"
import { SectionHeader } from "@/components/ui/section-header"
import { PageHeader } from "@/components/ui/page-header"
import {
  useStudents, useParents, useClasses, useSections,
  useDashboardOverview, useDashboardTrends,
} from "@/hooks/queries"
import Link from "next/link"
import {
  Users, UserPlus, BarChart3, CheckCircle,
} from "lucide-react"
import { pick, useLang, type Lang } from "@/lib/i18n"

import DashboardShell from "@/components/dashboard/dashboard-shell"
import { FadeInUp, StaggerContainer, StaggerItem } from "@/components/3d/micro-animations"
import BarChartCard from "@/components/dashboard/bar-chart-card"
import AreaChartCard from "@/components/dashboard/area-chart-card"
import FeedCard from "@/components/dashboard/feed-card"
import ChartsGrid from "@/components/dashboard/charts-grid"
import type { Student, Parent } from "@/types/api"

const COPY = {
  en: {
    changeRecorded: "Change recorded",
    ungraded: "Ungraded",
    justNow: "just now",
    inTable: "in {name}",
    logBadge: "Log",
    dataScope: "Most recent 200 student and parent records",
    dataScopeLower: "most recent 200 student and parent records",
    pageTitle: "Registrar Workflow",
    pageDescription: "Student records, enrollment, and academic structure.",
    registerStudent: "Register Student",
    students: "Students",
    parents: "Parents",
    academicYear: "Academic Year",
    classesSections: "Classes / Sections",
    enrollmentAnalytics: "Enrollment Analytics",
    enrollmentAnalyticsDesc: "Real enrollment and activity data from the school database",
    enrollmentTrend: "Enrollment Trend",
    enrollmentTrendDesc: "New students enrolled per month (last 12 months)",
    noEnrollmentData: "No enrollment data recorded yet",
    recentActivity: "Recent Activity",
    recentActivityDesc: "Latest recorded changes (audit log)",
    noActivity: "No activity recorded yet",
    recordsByGrade: "Records by Grade",
    recordsByGradeDesc: "Students grouped by their recorded grade",
    studentsByGrade: "Students by Grade",
    noStudentsRegister: "No students recorded yet — register one from the Register Student button.",
    studentsByGradeDesc: "Current students grouped by grade ({scope})",
    noStudents: "No students recorded yet",
  },
  am: {
    changeRecorded: "ለውጥ ተመዝግቧል",
    ungraded: "ክፍል ያልተመደበ",
    justNow: "አሁኑኑ",
    inTable: "በ{name} ውስጥ",
    logBadge: "ምዝገባ",
    dataScope: "የቅርብ ጊዜ 200 የተማሪና የወላጅ መዝገቦች",
    dataScopeLower: "የቅርብ ጊዜ 200 የተማሪና የወላጅ መዝገቦች",
    pageTitle: "የሬጅስትራር ሂደት",
    pageDescription: "የተማሪ መዝገቦች፣ ምዝገባ እና የትምህርት አወቃቀር።",
    registerStudent: "ተማሪ መዝግብ",
    students: "ተማሪዎች",
    parents: "ወላጆች",
    academicYear: "የትምህርት ዓመት",
    classesSections: "ክፍሎች / ክፍልፍሎች",
    enrollmentAnalytics: "የምዝገባ ትንተና",
    enrollmentAnalyticsDesc: "ከትምህርት ቤቱ ዳታቤዝ የተገኘ እውነተኛ የምዝገባና እንቅስቃሴ መረጃ",
    enrollmentTrend: "የምዝገባ አዝማሚያ",
    enrollmentTrendDesc: "በወር የተመዘገቡ አዲስ ተማሪዎች (ባለፉት 12 ወራት)",
    noEnrollmentData: "እስካሁን የምዝገባ መረጃ አልተመዘገበም",
    recentActivity: "የቅርብ እንቅስቃሴ",
    recentActivityDesc: "የቅርብ ጊዜ የተመዘገቡ ለውጦች (የክትትል ምዝገባ)",
    noActivity: "እስካሁን ምንም እንቅስቃሴ አልተመዘገበም",
    recordsByGrade: "በክፍል የተመዘገቡ መዝገቦች",
    recordsByGradeDesc: "በተመዘገበው ክፍል የተቧደኑ ተማሪዎች",
    studentsByGrade: "በክፍል የተቧደኑ ተማሪዎች",
    noStudentsRegister: "እስካሁን ተማሪ አልተመዘገበም — «ተማሪ መዝግብ» ቁልፍን ተጠቅመው ይመዝግቡ።",
    studentsByGradeDesc: "አሁን ያሉ ተማሪዎች በክፍል የተቧደኑ ({scope})",
    noStudents: "እስካሁን ተማሪ አልተመዘገበም",
  },
  om: {
    changeRecorded: "Jijjiiramni galmeeffameera",
    ungraded: "Sadarkaa hin qabne",
    justNow: "amma",
    inTable: "{name} keessatti",
    logBadge: "Galmee",
    dataScope: "Galmeewwan barattootaa fi maatii dhiyoo 200",
    dataScopeLower: "galmeewwan barattootaa fi maatii dhiyoo 200",
    pageTitle: "Adeemsa Galmeessaa",
    pageDescription: "Galmeewwan barattootaa, galmee, fi caasaa barnootaa.",
    registerStudent: "Barataa Galmeessi",
    students: "Barattoota",
    parents: "Maatii",
    academicYear: "Waggaa Barnootaa",
    classesSections: "Kutaa / Kutaa xiqqaa",
    enrollmentAnalytics: "Xiinxala Galmee",
    enrollmentAnalyticsDesc: "Odeeffannoo galmee fi sochii dhugaa kuusaa magaalaa mana barumsaa irraa",
    enrollmentTrend: "Adeemsa Galmee",
    enrollmentTrendDesc: "Barattoota haaraa ji'aan galmaa'an (ji'oota 12 darban)",
    noEnrollmentData: "Ammaaf odeeffannoon galmee hin galmeeffamne",
    recentActivity: "Sochii Dhiyoo",
    recentActivityDesc: "Jijjiiramoota dhiyoon galmeeffaman (galmee sakatta'aa)",
    noActivity: "Ammaaf sochiin hin galmeeffamne",
    recordsByGrade: "Galmeewwan Sadarkaan",
    recordsByGradeDesc: "Barattoota sadarkaa isaaniitiin ramadaman",
    studentsByGrade: "Barattoota Sadarkaan",
    noStudentsRegister: "Ammaaf barataan hin galmeeffamne — tuqannoo \"Barataa Galmeessi\" irraa galmeessi.",
    studentsByGradeDesc: "Barattoota ammaa sadarkaan ramadaman ({scope})",
    noStudents: "Ammaaf barattoonni hin galmeeffamne",
  },
  ti: {
    changeRecorded: "ቅያሬ ተመዝግብዩ",
    ungraded: "ዘይተመደለሉ ደረጃ",
    justNow: "ሕጂ",
    inTable: "ኣብ {name}",
    logBadge: "መዝገብ",
    dataScope: "እተን ናይ መወዳእታ 200 ናይ ተማሃሮን ወለድን መዝገባት",
    dataScopeLower: "እተን ናይ መወዳእታ 200 ናይ ተማሃሮን ወለድን መዝገባት",
    pageTitle: "ናይ ሬጅስትራር መስርሕ",
    pageDescription: "መዝገባት ተማሃሮ፣ ምዝገባን ኣወዃቀር ትምህርትን።",
    registerStudent: "መዝግብ ተማሃራይ",
    students: "ተማሃሮ",
    parents: "ወለዲ",
    academicYear: "ዓመተ ትምህርቲ",
    classesSections: "ክፍልታት / ንኡሳን ክፍልታት",
    enrollmentAnalytics: "ትንተና ምዝገባ",
    enrollmentAnalyticsDesc: "ናይ ሃቂ ምዝገባን ተግባርን ሓበሬታ ካብ ዳታቤዝ ቤት ትምህርቲ",
    enrollmentTrend: "ኣንፈት ምዝገባ",
    enrollmentTrendDesc: "ብወርሒ ዝተመዝገቡ ሃደስቲ ተማሃሮ (ዝሃለፉ 12 ኣዋርሕ)",
    noEnrollmentData: "ክስእ ሕጂ ናይ ምዝገባ ሃበሬታ ኣይተመዝገበን",
    recentActivity: "ናይ ቀረባ እዋን ተግባር",
    recentActivityDesc: "እቶም ናይ መወዳእታ ዝተመዝገቡ ቅያሬታት (መዝገብ ኦዲት)",
    noActivity: "ክስእ ሕጂ ተግባር ኣይተመዝገበን",
    recordsByGrade: "መዝገባት ብደረጃ",
    recordsByGradeDesc: "ተማሃሮ ብዝተመዝገበሎም ደረጃ ተኣኚክቦም",
    studentsByGrade: "ተማሃሮ ብደረጃ",
    noStudentsRegister: "ክስእ ሕጂ ተማሃራይ ኣይተመዝገበን — ካብ መጥወቂ «መዝግብ ተማሃራይ» መዝግብ።",
    studentsByGradeDesc: "እዋውም ዘለው ተማሃሮ ብደረጃ ተኣኚክቦም ({scope})",
    noStudents: "ክስእ ሕጂ ተማሃራይ ኣይተመዝገበን",
  },
}

/**
 * Registrar dashboard — every displayed figure comes from a real API response.
 * Honesty rules (same as the finance/HR dashboards):
 *  - the enrollment chart renders /dashboard/trends monthly counts, never
 *    synthesized month-by-month numbers;
 *  - "Recent Activity" renders the real audit log (overview.recent_activity)
 *    with an honest empty state;
 *  - "Students by Grade" is grouped from the student records themselves;
 *  - the admissions funnel is NOT faked — no admissions-pipeline data exists
 *    in the backend, so the card is omitted rather than filled with invented
 *    stage counts;
 *  - KPI trends/sparklines are omitted unless backed by real series.
 */

/** "student.create" / "STUDENT_CREATED" → "Student create" — kept verbatim otherwise. */
function humanizeAction(action: string | null | undefined, fallback: string): string {
  if (!action) return fallback
  const text = action.replace(/[._-]+/g, " ").replace(/\s+/g, " ").trim()
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** ISO timestamp → "just now" / "5 minutes ago" / "3 days ago" / locale date. */
function formatActivityTime(iso: string | null | undefined, lang: Lang, justNow: string): string {
  if (!iso) return ""
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return ""
  const diffMinutes = Math.round((Date.now() - then) / 60_000)
  if (diffMinutes < 1) return justNow
  const locale = lang === "en" ? "en" : lang
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" })
  if (diffMinutes < 60) return rtf.format(-diffMinutes, "minute")
  const diffHours = Math.round(diffMinutes / 60)
  if (diffHours < 24) return rtf.format(-diffHours, "hour")
  const diffDays = Math.round(diffHours / 24)
  if (diffDays < 30) return rtf.format(-diffDays, "day")
  return new Date(iso).toLocaleDateString()
}

function studentGrade(s: Student, ungraded: string): string {
  return s.grade_name || ungraded
}

export default function RegistrarDashboard() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: studentsData, isLoading: loadingStudents } = useStudents({ limit: 200 })
  const { data: parentsData, isLoading: loadingParents } = useParents({ limit: 200 })
  const { data: classes, isLoading: loadingClasses } = useClasses()
  const { data: sections, isLoading: loadingSections } = useSections()
  const { data: overview, isLoading: overviewLoading } = useDashboardOverview()
  const { data: trends, isLoading: trendsLoading } = useDashboardTrends(12)

  const loading =
    loadingStudents || loadingParents || loadingClasses || loadingSections || overviewLoading || trendsLoading

  const students = (studentsData || []) as Student[]
  const parents = (parentsData || []) as Parent[]
  const classArr = Array.isArray(classes) ? classes : ((classes as any)?.items ?? [])
  const sectionArr = Array.isArray(sections) ? sections : ((sections as any)?.items ?? [])

  const studentsCount = students.length
  const parentsCount = parents.length
  const classCount = classArr.length
  const sectionCount = sectionArr.length
  const academicYear = overview?.academic_year?.name ?? "—"

  // Students by grade: grouped from the real student records.
  const gradeMap = new Map<string, number>()
  for (const s of students) {
    const g = studentGrade(s, t.ungraded)
    gradeMap.set(g, (gradeMap.get(g) ?? 0) + 1)
  }
  const byGrade = [...gradeMap.entries()]
    .map(([grade, count]) => ({ grade, count }))
    .sort((a, b) => a.grade.localeCompare(b.grade, undefined, { numeric: true }))

  // Real monthly enrollment from /dashboard/trends.
  const enrollmentTrend = trends?.enrollment_trend ?? []

  // Real audit-log entries from overview.recent_activity.
  const recentActivity = (overview?.recent_activity ?? []).map((a) => ({
    label: humanizeAction(a.action, t.changeRecorded),
    detail: a.table_name ? t.inTable.replace("{name}", a.table_name) : undefined,
    time: formatActivityTime(a.created_at, lang, t.justNow) || undefined,
    badge: { text: t.logBadge, variant: "info" as const },
  }))

  return (
    <DashboardShell
      isLoading={loading}
      header={
        <FadeInUp>
          <PageHeader
            title={t.pageTitle}
            description={`${t.pageDescription} ${t.dataScope}.`}
            actions={
              <Link href="/registrar/students/new">
                <Button size="sm"><UserPlus className="h-4 w-4 mr-2" /> {t.registerStudent}</Button>
              </Link>
            }
          />
        </FadeInUp>
      }
      widgets={[
        <StaggerContainer key="kpi">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StaggerItem><KPICard title={t.students} value={studentsCount} icon={Users} /></StaggerItem>
            <StaggerItem><KPICard title={t.parents} value={parentsCount} icon={UserPlus} /></StaggerItem>
            <StaggerItem><KPICard title={t.academicYear} value={academicYear} icon={CheckCircle} /></StaggerItem>
            <StaggerItem><KPICard title={t.classesSections} value={`${classCount} / ${sectionCount}`} icon={BarChart3} /></StaggerItem>
          </div>
        </StaggerContainer>,
        <FadeInUp delay={0.2} key="enrollment-section">
          <SectionHeader title={t.enrollmentAnalytics} description={t.enrollmentAnalyticsDesc} />
        </FadeInUp>,
        <ChartsGrid key="enrollment">
          <AreaChartCard
            title={t.enrollmentTrend}
            description={t.enrollmentTrendDesc}
            data={enrollmentTrend}
            xKey="month"
            series={[{ dataKey: "students", name: t.students, color: "hsl(var(--primary))" }]}
            delay={0.3}
            emptyMessage={t.noEnrollmentData}
          />
          <FeedCard
            title={t.recentActivity}
            description={t.recentActivityDesc}
            items={recentActivity}
            icon={CheckCircle}
            delay={0.4}
            emptyMessage={t.noActivity}
          />
        </ChartsGrid>,
        <FadeInUp delay={0.5} key="grades-section">
          <SectionHeader title={t.recordsByGrade} description={t.recordsByGradeDesc} />
        </FadeInUp>,
        <ChartsGrid key="grades">
          <BarChartCard
            title={t.studentsByGrade}
            description={
              byGrade.length === 0
                ? t.noStudentsRegister
                : t.studentsByGradeDesc.replace("{scope}", t.dataScopeLower)
            }
            data={byGrade}
            xKey="grade"
            dataKey="count"
            name={t.students}
            delay={0.3}
            emptyMessage={t.noStudents}
          />
        </ChartsGrid>,
      ]}
    />
  )
}
