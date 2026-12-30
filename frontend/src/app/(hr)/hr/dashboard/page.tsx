"use client"

import { KPICard } from "@/components/ui/kpi-card"
import { SectionHeader } from "@/components/ui/section-header"
import { PageHeader } from "@/components/ui/page-header"
import { useStaff, useContracts, useAttendance } from "@/hooks/queries"
import { Users, FileText, ClipboardCheck, DollarSign, BarChart3, UserPlus, Calendar, Award, Clock } from "lucide-react"

import DashboardShell from "@/components/dashboard/dashboard-shell"
import { FadeInUp, StaggerContainer, StaggerItem } from "@/components/3d/micro-animations"
import BarChartCard from "@/components/dashboard/bar-chart-card"
import FeedCard from "@/components/dashboard/feed-card"
import QuickActionsWidget from "@/components/dashboard/widgets/quick-actions-widget"
import ChartsGrid from "@/components/dashboard/charts-grid"
import type { Staff, Contract, Attendance } from "@/types/api"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    dataScope: "Most recent 200 records per source",
    unassigned: "Unassigned",
    title: "People Hub",
    description: "Workforce management, contracts, and attendance overview. {scope}.",
    employees: "Employees", activeContracts: "Active Contracts",
    todaysAttendance: "Today's Attendance",
    presentOfRecorded: "{present} present of {recorded} recorded",
    payrollStatus: "Payroll Status",
    activeCount: "{count} active",
    workforceAnalytics: "Workforce Analytics",
    workforceAnalyticsDesc: "Headcount and attendance from real records",
    headcountByDept: "Headcount by Department",
    headcountByDeptDesc: "Staff distribution across departments ({scope})",
    staff: "Staff",
    recentActivity: "Recent HR Activity",
    recentActivityDesc: "Latest hires and contract events",
    noActivity: "No staff or contract activity yet",
    attendanceOverview: "Attendance Overview",
    noAttendanceFor: "No attendance recorded for {date}",
    attendanceByStatus: "Today's attendance by status ({date})",
    records: "Records",
    quickActions: "Quick Actions",
    quickActionsDesc: "Common HR tasks",
    addEmployee: "Add Employee",
    markAttendance: "Mark Attendance",
    processPayroll: "Process Payroll",
    newStaff: "New staff onboarded",
    success: "Success",
    contractRegistered: "Contract registered",
    contractRenewed: "Contract renewed",
    active: "Active",
  },
  am: {
    dataScope: "ከእያንዳንዱ ምንጭ የቅርብ 200 መዝገቦች",
    unassigned: "ያልተመደበ",
    title: "የሰው ኃይል ማዕከል",
    description: "የሰው ኃይል አስተዳደር፣ ውሎች እና የመገኘት አጠቃላይ እይታ። {scope}።",
    employees: "ሰራተኞች", activeContracts: "ንቁ ውሎች",
    todaysAttendance: "የዛሬ መገኘት",
    presentOfRecorded: "ከ{recorded} ከተመዘገቡት {present} ተገኝተዋል",
    payrollStatus: "የደመወዝ ክፍያ ሁኔታ",
    activeCount: "{count} ንቁ",
    workforceAnalytics: "የሰው ኃይል ትንተና",
    workforceAnalyticsDesc: "የሰራተኞች ቁጥር እና መገኘት ከእውነተኛ መዝገቦች",
    headcountByDept: "የሰራተኞች ቁጥር በክፍል",
    headcountByDeptDesc: "የሰራተኞች ስርጭት በክፍሎች ({scope})",
    staff: "ሰራተኞች",
    recentActivity: "የቅርብ ጊዜ የሰው ኃይል እንቅስቃሴ",
    recentActivityDesc: "የቅርብ ጊዜ ቅጥሮች እና የውል ክስተቶች",
    noActivity: "እስካሁን የሰራተኛ ወይም የውል እንቅስቃሴ የለም",
    attendanceOverview: "የመገኘት አጠቃላይ እይታ",
    noAttendanceFor: "ለ{date} የተመዘገበ መገኘት የለም",
    attendanceByStatus: "የዛሬ መገኘት በሁኔታ ({date})",
    records: "መዝገቦች",
    quickActions: "ፈጣን ተግባራት",
    quickActionsDesc: "የተለመዱ የሰው ኃይል ተግባራት",
    addEmployee: "ሰራተኛ ጨምር",
    markAttendance: "መገኘት መዝግብ",
    processPayroll: "የደመወዝ ክፍያ አስኬድ",
    newStaff: "አዲስ ሰራተኛ ተቀላቅሏል",
    success: "ተሳክቷል",
    contractRegistered: "ውል ተመዝግቧል",
    contractRenewed: "ውል ታድሷል",
    active: "ንቁ",
  },
  om: {
    dataScope: "Madda tokkoon tokkoon isaa irraa galmeewwan 200 dhiyoo",
    unassigned: "Kan hin ramadamne",
    title: "Giddu-gala Hojjettootaa",
    description: "Bulchiinsa hojjettootaa, waliigaltee fi argannaa waliigalaa. {scope}.",
    employees: "Hojjettoota", activeContracts: "Waliigaltee Socho'aa",
    todaysAttendance: "Argannaa Har'aa",
    presentOfRecorded: "Kan galmeeffame {recorded} keessaa {present} argamaniiru",
    payrollStatus: "Haala Kaffaltii Mindaa",
    activeCount: "{count} socho'aa",
    workforceAnalytics: "Xiinxala Hojjettootaa",
    workforceAnalyticsDesc: "Lakkoofsa hojjettootaa fi argannaa galmee dhugaa irraa",
    headcountByDept: "Lakkoofsa Hojjettootaa Damee Isaanitiin",
    headcountByDeptDesc: "Raa'insi hojjettootaa dameewwan keessatti ({scope})",
    staff: "Hojjettoota",
    recentActivity: "Sochii Hojjettootaa Dhiyoo",
    recentActivityDesc: "Hojjettoonni haaraan fi taateewwan waliigaltee dhiyoo",
    noActivity: "Ammaaf sochii hojjettaa yookaan waliigaltee hin jiru",
    attendanceOverview: "Ilaalcha Argannaa",
    noAttendanceFor: "Guyyaa {date} argannaan galmeeffame hin jiru",
    attendanceByStatus: "Argannaa har'aa haala isaatiin ({date})",
    records: "Galmeewwan",
    quickActions: "Gochaawwan Ariifataa",
    quickActionsDesc: "Hojiiwwan HR baratamaa",
    addEmployee: "Hojjetaa Idhi",
    markAttendance: "Argannaa Galmeessi",
    processPayroll: "Kaffaltii Mindaa Raawwadhu",
    newStaff: "Hojjetaan haaraan seenameera",
    success: "Milkoofeera",
    contractRegistered: "Waliigalteen galmeeffameera",
    contractRenewed: "Waliigalteen haaromfameera",
    active: "Socho'aa",
  },
  ti: {
    dataScope: "ካብ ነፍሲ ወከፍ ምንጪ እተን ዝቀረባ 200 መዝገባት",
    unassigned: "ዘይተመደበ",
    title: "ማዕከል ሰባት",
    description: "ኣመሓዳሪ ሃይል ሰባት፣ ውልቲ ከምንኡውን ሃፈሻዊ ትሕዝቶ ቅርቦ። {scope}.",
    employees: "ሰራሕተኛታት", activeContracts: "ንጡፋታት ውልቲ",
    todaysAttendance: "ቅርቦ ሎሚ",
    presentOfRecorded: "{present} ዝተራእዩ ካብ {recorded} ዝተመዝገቡ",
    payrollStatus: "ኩነታት ክፍሊት ደመወዝ",
    activeCount: "{count} ንጡፍ",
    workforceAnalytics: "ትንተና ሃይል ሰባት",
    workforceAnalyticsDesc: "ቁጽሪ ሰራሕተኛታትን ቅርቦን ካብ ናይ ሃቂ መዝገባት",
    headcountByDept: "ቁጽሪ ሰራሕተኛታት ብክፍሊ",
    headcountByDeptDesc: "ምንጭር ሰራሕተኛታት ኣብ ክፍውታት ({scope})",
    staff: "ሰራሕተኛታት",
    recentActivity: "ናይ ቀረባ እዋን ተግባራት ሰብኣዊ ሃይል",
    recentActivityDesc: "እተን ናይ መወዳእታ ርያመታትን ናይ ውል ፍጻመታትን",
    noActivity: "ክስእ ሕጂ ናይ ሰራሕተኛታት ወይ ናይ ውል ተግባር የለን",
    attendanceOverview: "ሃፈሻዊ ትሕዝቶ ቅርቦ",
    noAttendanceFor: "ን{date} ዝተመዝገበ ቅርቦ የለን",
    attendanceByStatus: "ቅርቦ ሎሚ ብኩነታት ({date})",
    records: "መዝገባት",
    quickActions: "ቅልጡፊታት ተግባራታት",
    quickActionsDesc: "ልሙዳት ተግባራርታት ሰብኣዊ ሃይል",
    addEmployee: "ወስዝ ሰራሕተኛዝ",
    markAttendance: "መዝግብ ቅርቦ",
    processPayroll: "ኣካይድ ክፍሊት ደመወዝ",
    newStaff: "ሃድር ሰራሕተኛዝ ተወስዝ",
    success: "ተዓዊቱ",
    contractRegistered: "ውል ተመዝግብዩ",
    contractRenewed: "ውል ተሃዲሱ",
    active: "ንጡፍ",
  },
}

function staffName(s: Staff): string {
  if (s.full_name) return s.full_name
  return [s.first_name, s.last_name].filter(Boolean).join(" ") || s.id
}

function staffDept(s: Staff, unassigned: string): string {
  return s.department || s.role_name || s.role || unassigned
}

function staffCreatedAt(s: Staff): string {
  return s.created_at ?? ""
}

function shortDay(iso?: string): string {
  if (!iso) return "—"
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-US", { month: "short", day: "numeric" })
}

function titleCase(s: string): string {
  const spaced = s.replace(/_/g, " ")
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

export default function HrDashboard() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: staff, isLoading: staffLoading } = useStaff({ limit: 200 } as any)
  const { data: contracts, isLoading: contractsLoading } = useContracts({ limit: 200 } as any)
  const today = new Date().toISOString().slice(0, 10)
  const { data: attendanceData, isLoading: attendanceLoading } = useAttendance({ date: today } as any)

  const loading = staffLoading || contractsLoading || attendanceLoading

  const staffList = (staff || []) as Staff[]
  const contractsList = (contracts || []) as Contract[]
  const attendanceRecords = (attendanceData || []) as Attendance[]

  const employees = staffList.length
  const activeContracts = contractsList.filter((c: Contract) => c.status === "active").length
  const attendance = attendanceRecords.length

  // ── Headcount by department: grouped from real staff records ──
  const headcountMap = new Map<string, number>()
  for (const s of staffList) {
    const d = staffDept(s, t.unassigned)
    headcountMap.set(d, (headcountMap.get(d) ?? 0) + 1)
  }
  const headcount = [...headcountMap.entries()]
    .map(([dept, count]) => ({ dept, count }))
    .sort((a, b) => b.count - a.count)

  // ── Recent HR activity: newest staff additions + latest contracts ──
  const hrFeed = [
    ...staffList
      .filter((s: Staff) => staffCreatedAt(s))
      .map((s: Staff) => ({
        ts: staffCreatedAt(s),
        label: t.newStaff,
        detail: `${staffName(s)} — ${staffDept(s, t.unassigned)}`,
        time: shortDay(staffCreatedAt(s)),
        badge: { text: t.success, variant: "success" as const },
      })),
    ...contractsList
      .map((c: Contract) => ({
        ts: c.start_date ?? "",
        label: c.end_date ? t.contractRegistered : t.contractRenewed,
        detail: `${titleCase(c.type)} contract — ${titleCase(c.status)}`,
        time: shortDay(c.start_date),
        badge: c.status === "active"
          ? { text: t.active, variant: "success" as const }
          : { text: titleCase(c.status), variant: "info" as const },
      })),
  ]
    .sort((a, b) => (Date.parse(b.ts) || 0) - (Date.parse(a.ts) || 0))
    .slice(0, 6)

  // ── Today's attendance by status: real records for the selected date ──
  const attendanceByStatus = (() => {
    const m = new Map<string, number>()
    for (const a of attendanceRecords) {
      const k = titleCase(a.status || "unknown")
      m.set(k, (m.get(k) ?? 0) + 1)
    }
    return [...m.entries()]
      .map(([status, count]) => ({ status, count }))
      .sort((a, b) => b.count - a.count)
  })()

  return (
    <DashboardShell
      isLoading={loading}
      header={
        <FadeInUp>
          <PageHeader
            title={t.title}
            description={t.description.replace("{scope}", t.dataScope)}
          />
        </FadeInUp>
      }
      widgets={[
        <StaggerContainer key="kpi">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StaggerItem><KPICard title={t.employees} value={employees} icon={Users} /></StaggerItem>
            <StaggerItem><KPICard title={t.activeContracts} value={activeContracts} icon={FileText} /></StaggerItem>
            <StaggerItem>
              <KPICard
                title={t.todaysAttendance}
                value={attendance}
                description={t.presentOfRecorded
                  .replace("{present}", String(attendanceRecords.filter((a: Attendance) => a.status === "present").length))
                  .replace("{recorded}", String(attendance))}
                icon={ClipboardCheck}
                iconColor="text-success"
              />
            </StaggerItem>
            <StaggerItem><KPICard title={t.payrollStatus} value={t.activeCount.replace("{count}", String(activeContracts))} icon={DollarSign} /></StaggerItem>
          </div>
        </StaggerContainer>,
        <FadeInUp delay={0.2} key="section"><SectionHeader title={t.workforceAnalytics} description={t.workforceAnalyticsDesc} /></FadeInUp>,
        <ChartsGrid key="charts">
          <BarChartCard
            title={t.headcountByDept}
            description={t.headcountByDeptDesc.replace("{scope}", t.dataScope.toLowerCase())}
            data={headcount}
            xKey="dept"
            dataKey="count"
            name={t.staff}
            delay={0.3}
            icon={BarChart3}
          />
          <FeedCard
            title={t.recentActivity}
            description={t.recentActivityDesc}
            items={hrFeed}
            icon={Clock}
            emptyMessage={t.noActivity}
            delay={0.4}
          />
        </ChartsGrid>,
        <ChartsGrid key="more">
          <BarChartCard
            title={t.attendanceOverview}
            description={attendanceByStatus.length === 0
              ? t.noAttendanceFor.replace("{date}", today)
              : t.attendanceByStatus.replace("{date}", today)}
            data={attendanceByStatus}
            xKey="status"
            dataKey="count"
            name={t.records}
            delay={0.3}
            icon={BarChart3}
          />
          <QuickActionsWidget
            widgetId="hr-quick-actions"
            title={t.quickActions}
            description={t.quickActionsDesc}
            icon={Award}
            links={[
              { href: "/hr/employees", label: t.addEmployee, icon: UserPlus },
              { href: "/hr/attendance", label: t.markAttendance, icon: Calendar },
              { href: "/hr/payroll", label: t.processPayroll, icon: DollarSign },
            ]}
          />
        </ChartsGrid>,
      ]}
    />
  )
}
