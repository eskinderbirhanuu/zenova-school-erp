"use client"

import { useMemo } from "react"
import {
  useStudents, useJournalEntries, useTrialBalance,
  useAttendance, useContracts, useInventoryItems,
  useBooks, useCafeteriaOrders,
} from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"
import { Users, DollarSign, GraduationCap, BookOpen, TrendingUp, Activity, ShoppingCart, UserCheck } from "lucide-react"

import DashboardShell from "@/components/dashboard/dashboard-shell"
import { PageHeader } from "@/components/ui/page-header"
import { KPICard } from "@/components/ui/kpi-card"
import ChartsGrid from "@/components/dashboard/charts-grid"
import BarChartCard from "@/components/dashboard/bar-chart-card"
import AreaChartCard from "@/components/dashboard/area-chart-card"
import { FadeInUp, StaggerContainer, StaggerItem } from "@/components/3d/micro-animations"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    dashboard: "Dashboard",
    students: "Students",
    revenue: "Revenue",
    teachers: "Teachers",
    attendance: "Attendance",
    inventory: "Inventory",
    books: "Books",
    orders: "Orders",
    financialTrend: "Financial Trend",
    financialTrendDesc: "Monthly debits and credits",
    debits: "Debits",
    credits: "Credits",
    moduleDistribution: "Module Distribution",
    moduleDistributionDesc: "Entity counts across modules",
  },
  am: {
    dashboard: "ዳሽቦርድ",
    students: "ተማሪዎች",
    revenue: "ገቢ",
    teachers: "መምህራን",
    attendance: "መገኘት",
    inventory: "ንብረት ክምችት",
    books: "መጽሐፍት",
    orders: "ትዕዛዞች",
    financialTrend: "የፋይናንስ አዝማሚያ",
    financialTrendDesc: "ወርሃዊ ዴቢቶች እና ክሬዲቶች",
    debits: "ዴቢቶች",
    credits: "ክሬዲቶች",
    moduleDistribution: "የሞጁሎች ስርጭት",
    moduleDistributionDesc: "በሞጁሎች ውስጥ የመረጃ ብዛት",
  },
  om: {
    dashboard: "Daashboordii",
    students: "Barattoota",
    revenue: "Galii",
    teachers: "Barsiisota",
    attendance: "Argannaa",
    inventory: "Kuusaa qabeenyaa",
    books: "Kitaabilee",
    orders: "Ajajoota",
    financialTrend: "Adeemsa Faayinaansii",
    financialTrendDesc: "Deebii fi ergaa ji'aan",
    debits: "Deebii",
    credits: "Kireedii",
    moduleDistribution: "Ramsa Moduulotaa",
    moduleDistributionDesc: "Baay'ina qabeenyaa moduulota keessatti",
  },
  ti: {
    dashboard: "ዳሽቦርድ",
    students: "ተማሃሮ",
    revenue: "ኣታዊ",
    teachers: "መምህራን",
    attendance: "ቅርቦ",
    inventory: "ክምብት ንብረት",
    books: "መጻሕፍቲ",
    orders: "ትእዛዛታት",
    financialTrend: "ኣንፈት ፋይናንስ",
    financialTrendDesc: "ወርሓዊ ዴቢታትን ክሬዲታትን",
    debits: "ዴቢታት",
    credits: "ክሬዲታት",
    moduleDistribution: "ምንጭር ሞጁላት",
    moduleDistributionDesc: "ቁጽሪ ኣካላት ኣብ ሞጁላት",
  },
}

export default function DashboardPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: students } = useStudents()
  const { data: trialBalance } = useTrialBalance()
  const { data: journalEntries } = useJournalEntries({ limit: 100 })
  const { data: attendance } = useAttendance()
  const { data: inventoryItems } = useInventoryItems()
  const { data: books } = useBooks()
  const { data: cafeteriaOrders } = useCafeteriaOrders()
  const { data: contracts } = useContracts()

  const stats = useMemo(() => ({
    students: students?.length || 0,
    revenue: (trialBalance as any)?.total_debit || 0,
    teachers: (contracts || []).filter((c: any) => c.employee_type === "teacher").length,
    attendance: attendance?.length || 0,
    inventory: inventoryItems?.length || 0,
    books: books?.length || 0,
    orders: cafeteriaOrders?.length || 0,
  }), [students, trialBalance, contracts, attendance, inventoryItems, books, cafeteriaOrders])

  const journalData = useMemo(() => {
    const grouped: Record<string, any> = {}
    ;(journalEntries || []).forEach((je: any) => {
      const m = (je.entry_date || "").substring(0, 7)
      if (!grouped[m]) grouped[m] = { month: m, debits: 0, credits: 0 }
      grouped[m].debits += Number(je.total_debit) || 0
      grouped[m].credits += Number(je.total_credit) || 0
    })
    return Object.values(grouped).slice(-6)
  }, [journalEntries])

  const moduleData = useMemo(() => [
    { name: t.students, value: Math.max(stats.students, 1) },
    { name: t.teachers, value: Math.max(stats.teachers, 1) },
    { name: t.inventory, value: Math.max(stats.inventory, 1) },
    { name: t.books, value: Math.max(stats.books, 1) },
    { name: t.orders, value: Math.max(stats.orders, 1) },
  ], [stats, t])

  return (
    <DashboardShell
      header={
        <FadeInUp>
          <PageHeader
            title={t.dashboard}
            description={new Date().toLocaleDateString(lang === "am" ? "am-ET" : lang === "om" ? "om-ET" : lang === "ti" ? "ti-ET" : "en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
          />
        </FadeInUp>
      }
      widgets={[
        <StaggerContainer key="kpi">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StaggerItem><KPICard title={t.students} value={stats.students} icon={Users} /></StaggerItem>
            <StaggerItem><KPICard title={t.revenue} value={formatCurrency(stats.revenue)} icon={DollarSign} /></StaggerItem>
            <StaggerItem><KPICard title={t.teachers} value={stats.teachers} icon={GraduationCap} /></StaggerItem>
            <StaggerItem><KPICard title={t.attendance} value={stats.attendance} icon={UserCheck} /></StaggerItem>
            <StaggerItem><KPICard title={t.inventory} value={stats.inventory} icon={ShoppingCart} /></StaggerItem>
            <StaggerItem><KPICard title={t.books} value={stats.books} icon={BookOpen} /></StaggerItem>
            <StaggerItem><KPICard title={t.orders} value={stats.orders} icon={Activity} /></StaggerItem>
          </div>
        </StaggerContainer>,
        <ChartsGrid key="charts">
          <AreaChartCard
            title={t.financialTrend}
            description={t.financialTrendDesc}
            data={journalData}
            xKey="month"
            series={[
              { dataKey: "debits", name: t.debits, color: "hsl(var(--chart-1))" },
              { dataKey: "credits", name: t.credits, color: "hsl(var(--chart-2))" },
            ]}
            icon={TrendingUp}
            height={300}
          />
          <BarChartCard
            title={t.moduleDistribution}
            description={t.moduleDistributionDesc}
            data={moduleData}
            xKey="name"
            dataKey="value"
            icon={Activity}
            height={300}
          />
        </ChartsGrid>,
      ]}
    />
  )
}
