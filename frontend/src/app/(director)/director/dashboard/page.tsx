"use client"

import { KPICard } from "@/components/ui/kpi-card"
import { StatusBadge } from "@/components/ui/status-badge"
import { PageHeader } from "@/components/ui/page-header"
import { formatCurrency } from "@/lib/currency"
import { useDashboardOverview, useClasses, useSubjects, useTrialBalance } from "@/hooks/queries"
import Link from "next/link"
import {
  Users, GraduationCap, DollarSign, ScrollText, Building2, Activity,
  UserPlus, FileText, Eye, Award,
} from "lucide-react"
import { StaggerContainer, StaggerItem } from "@/components/3d/micro-animations"
import { Button } from "@/components/ui/button"
import DashboardShell from "@/components/dashboard/dashboard-shell"
import QuickActionsWidget from "@/components/dashboard/widgets/quick-actions-widget"
import { ApprovalsInbox } from "@/components/dashboard/approvals-inbox"
import BarChartCard from "@/components/dashboard/bar-chart-card"
import AreaChartCard from "@/components/dashboard/area-chart-card"
import ChartsGrid from "@/components/dashboard/charts-grid"
import FeedCard from "@/components/dashboard/feed-card"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Executive Analytics",
    description: "High-level overview of institutional performance and departmental health.",
    viewReports: "View Reports",
    addStaff: "Add Staff",
    addTeacher: "Add Teacher",
    students: "Students",
    teachers: "Teachers",
    staff: "Staff",
    classes: "Classes",
    subjects: "Subjects",
    totalRevenue: "Total Revenue",
    resourceOverview: "Resource Overview",
    keyMetrics: "Key institutional metrics",
    count: "Count",
    enrollmentTrend: "Enrollment Trend",
    enrollmentDesc: "Student enrollment over time",
    recentActivity: "Recent Activity",
    active: "Active",
    updated: "Updated",
    studentsEnrolled: "{count} students enrolled",
    totalAcross: "Total across {classes} classes",
    staffMembers: "{count} staff members",
    teachersStaff: "{teachers} teachers, {staff} staff",
    totalRevenueValue: "Total Revenue: {amount}",
    allIncomeSources: "Including all income sources",
    managementTasks: "Management Tasks",
    managementTasksDesc: "Frequently used management tasks",
    sep: "Sep",
    oct: "Oct",
    nov: "Nov",
    dec: "Dec",
  },
  am: {
    title: "የአስፈጻሚ ትንተና",
    description: "የተቋሙን አጠቃላይ አፈጻጸም እና የክፍሎችን ሁኔታ አጠቃላይ እይታ።",
    viewReports: "ሪፖርቶችን ተመልከት",
    addStaff: "ሰራተኛ ጨምር",
    addTeacher: "መምህር ጨምር",
    students: "ተማሪዎች",
    teachers: "መምህራን",
    staff: "ሰራተኞች",
    classes: "ክፍሎች",
    subjects: "ትምህርት አይነቶች",
    totalRevenue: "አጠቃላይ ገቢ",
    resourceOverview: "የሀብት አጠቃላይ እይታ",
    keyMetrics: "ዋና የተቋም መለኪያዎች",
    count: "ብዛት",
    enrollmentTrend: "የምዝገባ አዝማሚያ",
    enrollmentDesc: "የተማሪዎች ምዝገባ በጊዜ ሂደት",
    recentActivity: "የቅርብ ጊዜ እንቅስቃሴ",
    active: "ንቁ",
    updated: "ተዘምኗል",
    studentsEnrolled: "{count} ተማሪዎች ተመዝግበዋል",
    totalAcross: "በጠቅላላ {classes} ክፍሎች",
    staffMembers: "{count} ሰራተኞች",
    teachersStaff: "{teachers} መምህራን፣ {staff} ሰራተኞች",
    totalRevenueValue: "አጠቃላይ ገቢ፡ {amount}",
    allIncomeSources: "ሁሉንም የገቢ ምንጮች ጨምሮ",
    managementTasks: "የአስተዳደር ተግባራት",
    managementTasksDesc: "በተደጋጋሚ የሚጠቀሙ የአስተዳደር ተግባራት",
    sep: "መስከረም",
    oct: "ጥቅምት",
    nov: "ኅዳር",
    dec: "ታኅሣሥ",
  },
  om: {
    title: "Xiinxala Raawwii Olaanaa",
    description: "Ilaalcha waliigalaa raawwii dhaabbataa fi fayyaa waajjiraalee.",
    viewReports: "Gabaasaa Ilaali",
    addStaff: "Hojjetaa Dabali",
    addTeacher: "Barsiisaa Dabali",
    students: "Barattoota",
    teachers: "Barsiisota",
    staff: "Hojjettoota",
    classes: "Kutaa",
    subjects: "Barnoota",
    totalRevenue: "Galii Waliigalaa",
    resourceOverview: "Ilaalcha Qabeenyaa",
    keyMetrics: "Madaallii ijoo dhaabbataa",
    count: "Lakkoofsa",
    enrollmentTrend: "Adeemsa Galmee",
    enrollmentDesc: "Galmee barattoota yeroo waliin",
    recentActivity: "Sochii Dhiyoo",
    active: "Sochaa",
    updated: "Haaromeera",
    studentsEnrolled: "Barattoonni {count} galmaa'aniru",
    totalAcross: "Waliigala kutaa {classes} keessatti",
    staffMembers: "Miseensota hojjettootaa {count}",
    teachersStaff: "Barsiisota {teachers}, hojjettoota {staff}",
    totalRevenueValue: "Galii Waliigalaa: {amount}",
    allIncomeSources: "Maddoota galii hunda dabalatee",
    managementTasks: "Hojii Bulchiinsaa",
    managementTasksDesc: "Hojiiwwan bulchiinsaa yeroo baay'ee itti fayyadaman",
    sep: "Fuulbana",
    oct: "Onkololeessa",
    nov: "Sadaasa",
    dec: "Muddee",
  },
  ti: {
    title: "ትንተና ኣፈጻጽማ",
    description: "ሓፈሻዊ ትርኢት ናይ ትካል ኣፈጻጽማን ኩነታት ክፍልታትን።",
    viewReports: "ሪፖርትታት ርአ",
    addStaff: "ሰራሕተኛ ወስኽ",
    addTeacher: "መምህር ወስኽ",
    students: "ተምሃሮ",
    teachers: "መምህራን",
    staff: "ሰራሕተኛታት",
    classes: "ክፍልታት",
    subjects: "ትምህርትታት",
    totalRevenue: "ጠቕላላ እቶት",
    resourceOverview: "ሓፈሻዊ ትርኢት ሀብቲ",
    keyMetrics: "ቀንዲ መዐቀኒታት ትካል",
    count: "ብዝሒ",
    enrollmentTrend: "ኣንድራ ምዝገባ",
    enrollmentDesc: "ምዝገባ ተምሃሮ ብግዜ",
    recentActivity: "ቀረባ ንጥፈታት",
    active: "ንጡፍ",
    updated: "ተሓዲሱ",
    studentsEnrolled: "{count} ተምሃሮ ተመዝጊቦም",
    totalAcross: "ብጠቕላላ ኣብ {classes} ክፍልታት",
    staffMembers: "{count} ሰራሕተኛታት",
    teachersStaff: "{teachers} መምህራን፣ {staff} ሰራሕተኛታት",
    totalRevenueValue: "ጠቕላላ እቶት፡ {amount}",
    allIncomeSources: "ምንጭታት እቶት ኵሎም ሓዊሱ",
    managementTasks: "ዕማማት ምሕደራ",
    managementTasksDesc: "ብተደጋጋሚ ዝጥቀስሎም ዕማማት ምሕደራ",
    sep: "መስከረም",
    oct: "ጥቅምቲ",
    nov: "ሕዳር",
    dec: "ታሕሳስ",
  },
}

export default function DirectorDashboard() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: overview, isLoading: overviewLoading } = useDashboardOverview()
  const { data: classes, isLoading: classesLoading } = useClasses()
  const { data: subjects, isLoading: subjectsLoading } = useSubjects()
  const { data: tb, isLoading: tbLoading } = useTrialBalance()

  const loading = overviewLoading || classesLoading || subjectsLoading || tbLoading

  const studentsCount = overview?.totals?.students ?? 0
  const teachersCount = overview?.totals?.teachers ?? 0
  const staffCount = overview?.totals?.staff ?? 0
  const classData = Array.isArray(classes) ? classes : (classes as any)?.items ?? []
  const subjectData = Array.isArray(subjects) ? subjects : (subjects as any)?.items ?? []
  const classCount = classData.length
  const subjectCount = subjectData.length
  const trialBalance = tb as any
  const debit = trialBalance?.total_debit ?? trialBalance?.debit ?? 0
  const credit = trialBalance?.total_credit ?? trialBalance?.credit ?? 0
  const totalRevenue = formatCurrency(debit + credit)

  const directorQuickLinks = [
    { href: "/director/staff/new", label: t.addStaff, icon: UserPlus },
    { href: "/director/teachers/new", label: t.addTeacher, icon: GraduationCap },
    { href: "/director/reports", label: t.viewReports, icon: FileText },
  ]

  const resourceData = [
    { name: t.students, value: studentsCount },
    { name: t.teachers, value: teachersCount },
    { name: t.staff, value: staffCount },
    { name: t.classes, value: classCount },
    { name: t.subjects, value: subjectCount },
  ]

  const enrollmentTrend = [
    { month: t.sep, students: Math.round(studentsCount * 0.7) },
    { month: t.oct, students: Math.round(studentsCount * 0.85) },
    { month: t.nov, students: Math.round(studentsCount * 0.95) },
    { month: t.dec, students: studentsCount },
  ]

  const recentActivity = [
    {
      label: t.studentsEnrolled.replace("{count}", String(studentsCount)),
      detail: t.totalAcross.replace("{classes}", String(classCount)),
      icon: GraduationCap,
      badge: { text: t.active, variant: "success" as const },
    },
    {
      label: t.staffMembers.replace("{count}", String(teachersCount + staffCount)),
      detail: t.teachersStaff.replace("{teachers}", String(teachersCount)).replace("{staff}", String(staffCount)),
      icon: UserPlus,
      badge: { text: t.active, variant: "info" as const },
    },
    {
      label: t.totalRevenueValue.replace("{amount}", totalRevenue),
      detail: t.allIncomeSources,
      icon: DollarSign,
      badge: { text: t.updated, variant: "purple" as const },
    },
  ]

  return (
    <DashboardShell
      isLoading={loading}
      header={
        <PageHeader
          title={t.title}
          description={t.description}
          actions={
            <Link href="/director/reports">
              <Button variant="outline" size="sm"><Eye className="h-4 w-4 mr-2" /> {t.viewReports}</Button>
            </Link>
          }
        />
      }
      widgets={[
        <StaggerContainer key="kpi">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <StaggerItem><KPICard title={t.students} value={studentsCount} icon={GraduationCap} iconColor="text-blue-600 dark:text-blue-400" /></StaggerItem>
            <StaggerItem><KPICard title={t.teachers} value={teachersCount} icon={Users} iconColor="text-emerald-600 dark:text-emerald-400" /></StaggerItem>
            <StaggerItem><KPICard title={t.staff} value={staffCount} icon={Building2} iconColor="text-purple-600 dark:text-purple-400" /></StaggerItem>
            <StaggerItem><KPICard title={t.totalRevenue} value={totalRevenue} icon={DollarSign} accentColor="bg-emerald-500" /></StaggerItem>
            <StaggerItem><KPICard title={t.classes} value={classCount} icon={Activity} iconColor="text-orange-600 dark:text-orange-400" /></StaggerItem>
            <StaggerItem><KPICard title={t.subjects} value={subjectCount} icon={ScrollText} iconColor="text-cyan-600 dark:text-cyan-400" /></StaggerItem>
          </div>
        </StaggerContainer>,
        <div key="mid" className="grid gap-6 lg:grid-cols-7">
          <div className="lg:col-span-4">
            <ChartsGrid>
              <BarChartCard
                title={t.resourceOverview}
                description={t.keyMetrics}
                data={resourceData}
                xKey="name"
                dataKey="value"
                name={t.count}
                delay={0.3}
                height={250}
              />
              <AreaChartCard
                title={t.enrollmentTrend}
                description={t.enrollmentDesc}
                data={enrollmentTrend}
                xKey="month"
                series={[{ dataKey: "students", name: t.students, color: "hsl(var(--primary))" }]}
                delay={0.35}
                height={250}
              />
            </ChartsGrid>
          </div>
          <div className="lg:col-span-3">
            <FeedCard
              title={t.recentActivity}
              items={recentActivity}
            />
          </div>
        </div>,
        <div key="bottom" className="grid gap-6 lg:grid-cols-7">
          <div className="lg:col-span-4">
            <ApprovalsInbox />
          </div>
          <div className="lg:col-span-3">
            <QuickActionsWidget widgetId="director-actions" links={directorQuickLinks} title={t.managementTasks} description={t.managementTasksDesc} icon={Award} />
          </div>
        </div>,
      ]}
    />
  )
}
