"use client"

import { useEffect, useState, useMemo } from "react"
import { KPICard } from "@/components/ui/kpi-card"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { StatusBadge } from "@/components/ui/status-badge"
import { SectionHeader } from "@/components/ui/section-header"
import { PageHeader } from "@/components/ui/page-header"
import { useClasses, useSections, useExams, useTimetable, useMyTimetable, useExamResults } from "@/hooks/queries"
import {
  BookOpen, LayoutGrid, CalendarCheck, Clock,
  BarChart3, ClipboardCheck, FileText,
} from "lucide-react"
import DashboardShell from "@/components/dashboard/dashboard-shell"
import { TodayPeriodsCard } from "@/components/dashboard/today-periods-card"
import { useTimetableToday } from "@/hooks/spine"
import { FadeInUp, StaggerContainer, StaggerItem } from "@/components/3d/micro-animations"
import { cn } from "@/lib/utils"
import BarChartCard from "@/components/dashboard/bar-chart-card"
import ChartsGrid from "@/components/dashboard/charts-grid"
import NowTeachingCard from "@/components/dashboard/now-teaching-card"
import TimelineCard from "@/components/dashboard/timeline-card"
import ClassAttendanceCard from "@/components/dashboard/class-attendance-card"
import UpcomingExamsCard from "@/components/dashboard/upcoming-exams-card"
import SchoolYearProgressCard from "@/components/dashboard/school-year-progress-card"
import MyRosterCard from "@/components/dashboard/my-roster-card"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Dashboard",
    description: "Your classes, schedule, and student progress at a glance.",
    classes: "Classes",
    sections: "Sections",
    upcomingExams: "Upcoming Exams",
    todaysSchedule: "Today's Schedule",
    weeklyOverview: "Weekly Overview",
    weeklyOverviewDesc: "Your class schedule distribution",
    classDistribution: "Class Distribution",
    classDistributionDesc: "Classes per day of the week",
    classesSeries: "Classes",
    ungradedSubmissions: "Ungraded Submissions",
    ungradedDesc: "{total} submissions pending across {classes} classes",
    allCaughtUp: "All caught up \u2014 nothing waiting to be graded.",
    submissionOne: "submission",
    submissionMany: "submissions",
    todaysTimeline: "Today's Timeline",
    todaysTimelineDesc: "Your class schedule for today",
    unnamedExam: "Unnamed exam",
    pending: "Pending",
    overdue: "Overdue",
    today: "Today",
    weekDays: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  },
  am: {
    title: "ዳሽቦርድ",
    description: "ክፍሎችዎን፣ የጊዜ ሰሌዳዎን እና የተማሪዎችን እድገት በአንድ እይታ ይመልከቱ።",
    classes: "ክፍሎች",
    sections: "ክፍልፍሎች",
    upcomingExams: "መጪ ፈተናዎች",
    todaysSchedule: "የዛሬ የጊዜ ሰሌዳ",
    weeklyOverview: "ሳምንታዊ አጠቃላይ እይታ",
    weeklyOverviewDesc: "የክፍል መርሐግብርዎ ስርጭት",
    classDistribution: "የክፍል ስርጭት",
    classDistributionDesc: "በሳምንቱ የእያንዳንዱ ቀን ክፍሎች",
    classesSeries: "ክፍሎች",
    ungradedSubmissions: "ያልተመዘገቡ ማቅረቦች",
    ungradedDesc: "{total} ማቅረቦች በ{classes} ክፍሎች ላይ በመጠባበቅ ላይ",
    allCaughtUp: "ሁሉም ተጠናቅቋል \u2014 ለመመዝገብ የቀረ ነገር የለም።",
    submissionOne: "ማቅረብ",
    submissionMany: "ማቅረቦች",
    todaysTimeline: "የዛሬ የጊዜ ቅደም ተከተል",
    todaysTimelineDesc: "የዛሬ የክፍል መርሐግብርዎ",
    unnamedExam: "ስም ያልተሰጠው ፈተና",
    pending: "በመጠባበቅ ላይ",
    overdue: "ጊዜው ያለፈ",
    today: "ዛሬ",
    weekDays: ["እሑድ", "ሰኞ", "ማክሰኞ", "ረቡዕ", "ሐሙስ", "ዓርብ", "ቅዳሜ"],
  },
  om: {
    title: "Daashboordii",
    description: "Kutaa keessan, sagantaa keessan, fi guddina barattootaa kallattiin argadhaa.",
    classes: "Kutaalee",
    sections: "Kutaa Xiqqaa",
    upcomingExams: "Qormaata Dhufaa",
    todaysSchedule: "Sagantaa Har'aa",
    weeklyOverview: "Ilaalcha Torbanii",
    weeklyOverviewDesc: "Raabsa sagantaa kutaa keessan",
    classDistribution: "Raabsa Kutaa",
    classDistributionDesc: "Kutaalee guyyaa torbanii tokkoon tokkoon",
    classesSeries: "Kutaalee",
    ungradedSubmissions: "Dhiyeessii Hin Qabxeeffamne",
    ungradedDesc: "Dhiyeessiin {total} kutaa {classes} keessatti eegaa jira",
    allCaughtUp: "Hundi xumurameera \u2014 qabxiidhaan deebi'uuf homi hin jiru.",
    submissionOne: "dhiyeessii",
    submissionMany: "dhiyeessiiwwan",
    todaysTimeline: "Yeroo Har'aa",
    todaysTimelineDesc: "Sagantaa kutaa keessan kan har'aa",
    unnamedExam: "Qormaata maqaa hin qabne",
    pending: "Eegaa",
    overdue: "Yeroon Darbee",
    today: "Har'a",
    weekDays: ["Dilbata", "Wiixata", "Qibxata", "Roobii", "Kamiisa", "Jimaata", "Sanbata"],
  },
  ti: {
    title: "ዳሽቦርድ",
    description: "ክፍልታትካ፣ መርሃቅካን ዕቤት ተማሃሮን ብሃደ እይታ።",
    classes: "ክፍልታት",
    sections: "ንኡሳን ክፍልታት",
    upcomingExams: "መጻእቲ ፈተናታት",
    todaysSchedule: "መርሃቅ ሎሚ",
    weeklyOverview: "ሰሙናዊ ሃፈሻዊ ትሕዝቶ",
    weeklyOverviewDesc: "ምንጭር መርሃቅ ክፍልታትካ",
    classDistribution: "ምንጭር ክፍልታት",
    classDistributionDesc: "ክፍልታት ብመዓልቲ ሰሙን",
    classesSeries: "ክፍልታት",
    ungradedSubmissions: "ዘይተመዝዜ ዝቀረቡ",
    ungradedDesc: "{total} ዝቀረቡ ኣብ {classes} ክፍልታት ኣብ ምጭባይ ኣለው",
    allCaughtUp: "ኩሉ ተወዲዑ — ንምመዝዝ ዝተረፈ የለን።",
    submissionOne: "ዝቀረበ",
    submissionMany: "ዝቀረቡ",
    todaysTimeline: "ቅደም ተክተል እዋን ሎሚ",
    todaysTimelineDesc: "መርሃቅ ክፍልታትካ ናይ ሎሚ",
    unnamedExam: "ዘይተሰየመ ፈተና",
    pending: "ኣብ ምጭባይ",
    overdue: "ጊዜኡ ዝሃለፈ",
    today: "ሎሚ",
    weekDays: ["እሁድ", "ሰኑይ", "ሰሉስ", "ረቡዕ", "ሓሙስ", "ዓርቢ", "ቀዳም"],
  },
}

interface TimetableSlot {
  time: string
  hour: number
  subject: string
  grade: string
  room: string
  /** Real day index (0=Sun) from the API's day_of_week, when present. */
  day?: number
}

interface UngradedItem {
  subject: string
  submissions: number
  dueDate: string
}

function computeClassDistribution(slots: TimetableSlot[], days: readonly string[]): { day: string; classes: number }[] {
  // Real weekly load — counts the teacher's actual timetable entries per
  // day_of_week (audit T3/C1 rule: nothing is synthesized). Days with no
  // entries show 0 and empty slots simply don't count.
  const today = new Date().getDay()
  const result: { day: string; classes: number }[] = []
  for (let i = 0; i < 5; i++) {
    const dayIndex = (today + i) % 7
    result.push({
      day: days[dayIndex],
      classes: slots.filter((s) => s.day === dayIndex).length,
    })
  }
  return result
}

function computeWeeklySlots(entries: any[]): TimetableSlot[] {
  return entries.map((e: any) => ({
    time: (e.start_time || "08:00").substring(0, 5),
    hour: parseInt((e.start_time || "08:00").split(":")[0]) + parseInt((e.start_time || "08:00").split(":")[1]) / 60,
    subject: e.subject_name || e.subject_id || "Class",
    grade: e.class_name || "",
    room: e.room || "",
    day: typeof e.day_of_week === "number" ? e.day_of_week : undefined,
  }))
}

type SlotStatus = "past" | "now" | "future"

export default function TeacherDashboard() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [classes, setClasses] = useState<number | string>("—")
  const [sections, setSections] = useState<number | string>("—")
  const [exams, setExams] = useState<number | string>("—")
  const [schedule, setSchedule] = useState<number | string>("—")
  const [timetableSlots, setTimetableSlots] = useState<TimetableSlot[]>([])
  const [ungradedItems, setUngradedItems] = useState<UngradedItem[]>([])
  const [classDist, setClassDist] = useState<{ day: string; classes: number }[]>([])
  const [initialized, setInitialized] = useState(false)

  const { data: classesData, isLoading: loadingClasses } = useClasses()
  const todayPeriods = useTimetableToday()
  // §10.32: the bare /sections and /timetable calls 422'd (both require
  // scoping params). Sections now lists school-wide; the schedule KPI counts
  // the teacher's OWN timetable instead of an unscoped global one.
  const { data: sectionsData, isLoading: loadingSections } = useSections({ limit: 200 })
  const { data: examsData, isLoading: loadingExams } = useExams()
  const { data: myTimetableData, isLoading: loadingMyTimetable } = useMyTimetable()
  const { data: examResultsData, isLoading: loadingExamResults } = useExamResults({ limit: 50 })

  const loading = loadingClasses || loadingSections || loadingExams || loadingMyTimetable || loadingExamResults

  useEffect(() => {
    if (loading || initialized) return
    // §10.32/T3: state is recomputed from live data on every load — no
    // localStorage caching (a shared school computer must never surface
    // another teacher's schedule), no fabricated mock entries.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setClasses(classesData?.length ?? "—")
    setSections(sectionsData?.length ?? "—")
    setExams(examsData?.length ?? "—")
    setSchedule(myTimetableData?.length ?? "—")

    const slots = computeWeeklySlots(myTimetableData || [])
    setTimetableSlots(slots)
    setClassDist(computeClassDistribution(slots, t.weekDays))

    const results = examResultsData || []
    // §10.32: honest ungraded workload — group real ungraded results by
    // exam. No fabricated submission counts, no default mock entries.
    const ungraded = results.filter((r: any) => !r.grade)
    const byExam = new Map<string, number>()
    for (const r of ungraded) {
      const key = r.exam_name || r.exam_id || "Unnamed exam"
      byExam.set(key, (byExam.get(key) || 0) + 1)
    }
    const ug: UngradedItem[] = [...byExam.entries()].map(([subject, submissions]) => ({
      subject,
      submissions,
      dueDate: "Pending",
    }))
    setUngradedItems(ug)
    setInitialized(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, initialized, classesData, sectionsData, examsData, myTimetableData, examResultsData])

  const activeTimetable = timetableSlots

  function getSlotStatus(hour: number): SlotStatus {
    const now = new Date()
    const currentHour = now.getHours() + now.getMinutes() / 60
    const nextSlot = activeTimetable.find((s: any) => s.hour > currentHour)
    const currentSlot = activeTimetable.find((s, idx) => {
      const next = activeTimetable[idx + 1]
      const endHour = next ? next.hour : s.hour + 1
      return currentHour >= s.hour && currentHour < endHour
    })
    if (currentSlot && currentSlot.hour === hour) return "now"
    if (nextSlot && hour === nextSlot.hour) return "future"
    if (hour < currentHour) return "past"
    return "future"
  }

  function getCurrentClass() {
    const now = new Date()
    const currentHour = now.getHours() + now.getMinutes() / 60
    const currentSlot = activeTimetable.find((s, idx) => {
      const next = activeTimetable[idx + 1]
      const endHour = next ? next.hour : s.hour + 1
      return currentHour >= s.hour && currentHour < endHour
    })
    if (currentSlot) return { ...currentSlot, status: "now" as const }
    const nextSlot = activeTimetable.find((s: any) => s.hour > currentHour)
    if (nextSlot) return { ...nextSlot, status: "next" as const }
    return null
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const currentClass = useMemo(() => getCurrentClass(), [activeTimetable])
  const nextClass = useMemo(() => {
    const cc = getCurrentClass()
    if (!cc) return null
    if (cc.status === "next") return { subject: cc.subject, grade: cc.grade, section: "", room: cc.room, time: cc.time }
    const nextSlot = activeTimetable.find((s: any) => s.hour > cc.hour)
    if (!nextSlot) return null
    return { subject: nextSlot.subject, grade: nextSlot.grade, section: "", room: nextSlot.room, time: nextSlot.time }
  }, [activeTimetable])
  const timelineEvents = useMemo(() =>
    activeTimetable.map((slot) => {
      const st = getSlotStatus(slot.hour)
      return { time: slot.time, subject: slot.subject, room: slot.room, status: st === "now" ? "live" as const : st === "past" ? "done" as const : "upcoming" as const }
    }), [activeTimetable])
  // §10.32: state is recomputed from live data on every load — no stale
  // localStorage fallback that could resurface fabricated mock entries.
  const totalUngraded = ungradedItems.reduce((s, u) => s + u.submissions, 0)
  const displayUngraded = ungradedItems
  const displayClassDist = classDist

  return (
    <DashboardShell
      isLoading={loading}
      header={
        <FadeInUp>
          <PageHeader
            title={t.title}
            description={t.description}
          />
        </FadeInUp>
      }
      widgets={[
        <div key="overview" className="grid gap-6 xl:grid-cols-[1.1fr_1.9fr]">
          <NowTeachingCard
            currentClass={currentClass?.status === "now" ? { subject: currentClass.subject, grade: currentClass.grade, section: "", room: currentClass.room, time: currentClass.time } : null}
            nextClass={nextClass}
          />
          <StaggerContainer>
            <div className="grid gap-4 min-[500px]:grid-cols-2 2xl:grid-cols-4">
              <StaggerItem><KPICard title={t.classes} value={classes} icon={BookOpen} sparklineData={[3, 4, 3, 5, 4, 6, 5]} /></StaggerItem>
              <StaggerItem><KPICard title={t.sections} value={sections} icon={LayoutGrid} sparklineData={[2, 2, 3, 3, 4, 3, 4]} /></StaggerItem>
              <StaggerItem><KPICard title={t.upcomingExams} value={exams} icon={CalendarCheck} accentColor="bg-amber-500" sparklineData={[1, 2, 2, 3, 3, 5, 4]} /></StaggerItem>
              <StaggerItem><KPICard title={t.todaysSchedule} value={schedule} icon={Clock} sparklineData={[4, 4, 5, 4, 4, 4, 4]} /></StaggerItem>
            </div>
          </StaggerContainer>
        </div>,
        <TodayPeriodsCard
          key="periods"
          periods={todayPeriods.data?.periods ?? []}
          summary={todayPeriods.data?.summary}
          isLoading={todayPeriods.isLoading}
          href="/teacher/timetable"
        />,
        <ChartsGrid key="daily" className="grid gap-6 md:grid-cols-2 xl:grid-cols-2">
          <ClassAttendanceCard delay={0.22} />
          <UpcomingExamsCard delay={0.26} />
        </ChartsGrid>,
        <FadeInUp delay={0.2} key="weekly-section"><SectionHeader title={t.weeklyOverview} description={t.weeklyOverviewDesc} /></FadeInUp>,
        <ChartsGrid key="weekly" className="grid gap-6 lg:grid-cols-2 xl:grid-cols-[1.2fr_1.8fr]">
          <BarChartCard title={t.classDistribution} description={t.classDistributionDesc} data={displayClassDist} xKey="day" dataKey="classes" name={t.classesSeries} delay={0.3} icon={BarChart3} />
          <FadeInUp delay={0.4} className="h-full">
            <Card shadow="default" className="h-full">
              <CardHeader><CardTitle className="flex items-center gap-2 text-base"><FileText className="h-4 w-4 text-primary" /> {t.ungradedSubmissions}</CardTitle><CardDescription>{t.ungradedDesc.replace("{total}", String(totalUngraded)).replace("{classes}", String(displayUngraded.length))}</CardDescription></CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {displayUngraded.length === 0 && (
                    <p className="text-sm text-muted-foreground">{t.allCaughtUp}</p>
                  )}
                  {displayUngraded.map((item, i) => (
                    <div key={i} className={cn("flex items-center gap-3 rounded-xl border p-3 transition-colors", item.dueDate === "Overdue" ? "border-destructive/30 bg-destructive-subtle/50" : "border-border/50")}>
                      <div className={cn("flex items-center justify-center h-10 w-10 rounded-xl shrink-0", item.dueDate === "Overdue" ? "bg-destructive/10 text-destructive" : item.dueDate === "Today" ? "bg-warning/10 text-warning" : "bg-info/10 text-info")}>
                        <ClipboardCheck className="h-5 w-5" />
                      </div>
                      <div className="flex-1 min-w-0"><p className="text-sm font-medium truncate">{item.subject === "Unnamed exam" ? t.unnamedExam : item.subject}</p><p className="text-xs text-muted-foreground">{item.submissions} {item.submissions !== 1 ? t.submissionMany : t.submissionOne}</p></div>
                      <StatusBadge status={item.dueDate === "Pending" ? t.pending : item.dueDate === "Overdue" ? t.overdue : item.dueDate === "Today" ? t.today : item.dueDate} variant={item.dueDate === "Overdue" ? "destructive" : item.dueDate === "Today" ? "warning" : "info"} />
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </FadeInUp>
        </ChartsGrid>,
        <TimelineCard title={t.todaysTimeline} description={t.todaysTimelineDesc} events={timelineEvents} key="timeline" />,
        <ChartsGrid key="context" className="grid gap-6 lg:grid-cols-2">
          <SchoolYearProgressCard delay={0.6} />
          <MyRosterCard delay={0.65} />
        </ChartsGrid>,
      ]}
    />
  )
}
