"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Users, Briefcase, Loader2 } from "lucide-react"
import { useStaff } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "HR Overview",
    totalEmployees: "Total Employees", teachingStaff: "Teaching Staff", nonTeaching: "Non-Teaching",
  },
  am: {
    heading: "የሰው ኃይል አጠቃላይ እይታ",
    totalEmployees: "ጠቅላላ ሰራተኞች", teachingStaff: "የትምህርት ሰራተኞች", nonTeaching: "የትምህርት ያልሆኑ",
  },
  om: {
    heading: "Ilaalcha Waliigalaa HR",
    totalEmployees: "Hojjettoota Waliigalaa", teachingStaff: "Hojjettoota Barsiisaa", nonTeaching: "Kan Barsiisaa Hin Taane",
  },
  ti: {
    heading: "ሓፈሻዊ ትርኢት HR",
    totalEmployees: "ጠቅላላ ሰራሕተኛታት", teachingStaff: "ሰራሕተኛታት ትምህርቲ", nonTeaching: "ዘይትምህርቲ",
  },
}

export default function DirectorHR() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: staff, isLoading } = useStaff()

  const staffList = staff || []

  const teachingStaff = staffList.filter((s: any) => s.role_name === "TEACHER" || s.employee_type === "teaching")
  const nonTeaching = staffList.filter((s: any) => s.role_name !== "TEACHER" && s.employee_type !== "teaching")

  if (isLoading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold">{t.heading}</h1>
        <div className="flex items-center justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">{t.heading}</h1>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium">{t.totalEmployees}</CardTitle><Users className="h-4 w-4 text-blue-600" /></CardHeader><CardContent><div className="text-2xl font-bold">{staffList.length}</div></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium">{t.teachingStaff}</CardTitle><Briefcase className="h-4 w-4 text-green-600" /></CardHeader><CardContent><div className="text-2xl font-bold">{teachingStaff.length}</div></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium">{t.nonTeaching}</CardTitle><Users className="h-4 w-4 text-purple-600" /></CardHeader><CardContent><div className="text-2xl font-bold">{nonTeaching.length}</div></CardContent></Card>
      </div>
    </div>
  )
}
