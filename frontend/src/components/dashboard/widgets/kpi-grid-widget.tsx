"use client"

import { KPICard } from "@/components/ui/kpi-card"
import { useDashboardOverview } from "@/hooks/queries"
import { StaggerContainer, StaggerItem } from "@/components/3d/micro-animations"
import { formatCurrency } from "@/lib/currency"
import { GraduationCap, Users, UserCog, DollarSign, GitBranch, Calendar } from "lucide-react"
import type { WidgetProps } from "../types"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    totalStudents: "Total Students", staff: "Staff", directors: "Directors",
    revenueMtd: "Revenue (MTD)", branches: "Branches", academicYear: "Academic Year",
  },
  am: {
    totalStudents: "ጠቅላላ ተማሪዎች", staff: "ሰራተኞች", directors: "ዳይሬክተሮች",
    revenueMtd: "ገቢ (የዚህ ወር)", branches: "ቅርንጫፎች", academicYear: "የትምህርት ዘመን",
  },
  om: {
    totalStudents: "Barattoota Waliigalaa", staff: "Hojjettoota", directors: "Daayrektaroota",
    revenueMtd: "Galii (Ji'a Kana)", branches: "Damee", academicYear: "Waggaa Barnootaa",
  },
  ti: {
    totalStudents: "ጠቕላላ ተማሃሮ", staff: "ሰራሕተኛታት", directors: "ዳይሬክተራት",
    revenueMtd: "ኣታዊ (ናይዚ ወርሒ)", branches: "ጨናፍር", academicYear: "ዓመት ትምህርቲ",
  },
}

export default function KpiGridWidget({ widgetId }: WidgetProps) {
  const { data: overview } = useDashboardOverview()
  const [lang] = useLang()
  const t = pick(COPY, lang)

  const d = overview
  const totals = d?.totals
  const stats = {
    students: totals ? String(totals.students) : "—",
    staff: totals ? String(totals.staff) : "—",
    directors: totals ? String(totals.teachers) : "—",
    revenue: totals ? formatCurrency(d!.finance.revenue || 0) : "—",
    branches: totals ? String(totals.branches) : "—",
    academicYear: d?.academic_year?.name || "—",
  }

  return (
    <StaggerContainer>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <StaggerItem><KPICard title={t.totalStudents} value={stats.students} icon={GraduationCap} /></StaggerItem>
        <StaggerItem><KPICard title={t.staff} value={stats.staff} icon={Users} /></StaggerItem>
        <StaggerItem><KPICard title={t.directors} value={stats.directors} icon={UserCog} /></StaggerItem>
        <StaggerItem><KPICard title={t.revenueMtd} value={stats.revenue} icon={DollarSign} accentColor="bg-emerald-500" /></StaggerItem>
        <StaggerItem><KPICard title={t.branches} value={stats.branches} icon={GitBranch} /></StaggerItem>
        <StaggerItem><KPICard title={t.academicYear} value={stats.academicYear} icon={Calendar} /></StaggerItem>
      </div>
    </StaggerContainer>
  )
}
