"use client"

import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Loader2 } from "lucide-react"
import { useDashboardOverview, useClasses, useAuditLogs } from "@/hooks/queries"
import { BarChart3, Users, GraduationCap, DollarSign, ClipboardList } from "lucide-react"
import { formatCurrency } from "@/lib/currency"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "Director Reports",
    academicTitle: "Academic Performance", academicDesc: "Student grades and exam results summary",
    studentsValue: "{count} students", acrossClasses: "Across {count} classes",
    staffTitle: "Staff Utilization", staffDesc: "Teacher and staff allocation overview",
    totalStaff: "{count} total staff", staffDetail: "{teachers} teachers, {staff} support staff",
    enrollmentTitle: "Enrollment Trends", enrollmentDesc: "Student enrollment numbers over time",
    enrolled: "{count} enrolled", activeClasses: "{count} active classes",
    financeTitle: "Financial Summary", financeDesc: "Revenue, fees, and payment status",
    transactions: "{count} financial transactions",
    auditTitle: "Audit Log", auditDesc: "Recent system activity and changes",
    events: "{count} events", auditDetail: "System audit trail",
    view: "View",
  },
  am: {
    heading: "የዳይሬክተር ሪፖርቶች",
    academicTitle: "የትምህርት አፈጻጸም", academicDesc: "የተማሪዎች ውጤትና የፈተና ውጤት ማጠቃለያ",
    studentsValue: "{count} ተማሪዎች", acrossClasses: "በ{count} ክፍሎች ውስጥ",
    staffTitle: "የሰራተኞች አጠቃቀም", staffDesc: "የመምህራንና የሰራተኞች ክፍፍል አጠቃላይ እይታ",
    totalStaff: "ጠቅላላ {count} ሰራተኞች", staffDetail: "{teachers} መምህራን፣ {staff} ደጋፊ ሰራተኞች",
    enrollmentTitle: "የምዝገባ አዝማሚያ", enrollmentDesc: "የተማሪዎች ምዝገባ ቁጥር በጊዜ ሂደት",
    enrolled: "{count} ተመዝግበዋል", activeClasses: "{count} ንቁ ክፍሎች",
    financeTitle: "የፋይናንስ ማጠቃለያ", financeDesc: "ገቢ፣ ክፍያዎች እና የክፍያ ሁኔታ",
    transactions: "{count} የፋይናንስ ግብይቶች",
    auditTitle: "የኦዲት መዝገብ", auditDesc: "የቅርብ ጊዜ የስርዓት እንቅስቃሴና ለውጦች",
    events: "{count} ክንውኖች", auditDetail: "የስርዓት ኦዲት መከታተያ",
    view: "ይመልከቱ",
  },
  om: {
    heading: "Gabaasawwan Daayrektaraa",
    academicTitle: "Raawwii Barnootaa", academicDesc: "Cuunfaa qabxii barataa fi bu'aa qormaataa",
    studentsValue: "barattoota {count}", acrossClasses: "Kutaa {count} keessatti",
    staffTitle: "Ittoo Hojjetaa", staffDesc: "Ilaalcha waliigalaa ramaddii barsiisaa fi hojjetaa",
    totalStaff: "waliigala hojjetaa {count}", staffDetail: "Barsiisota {teachers}, hojjetaa deeggarsaa {staff}",
    enrollmentTitle: "Dandeettii Galmee", enrollmentDesc: "Lakkoofsi galmee barataa yeroo irratti",
    enrolled: "{count} galmaa'anii", activeClasses: "Kutaawwan sochii {count}",
    financeTitle: "Cuunfaa Faayinaansii", financeDesc: "Galii, kaffaltii fi haala kaffaltii",
    transactions: "Hojiiwwan faayinaansii {count}",
    auditTitle: "Galmee Oditii", auditDesc: "Sochii fi jijjiirama sirnaa dhihoo",
    events: "ta'aawwan {count}", auditDetail: "Hordoffii oditii sirnaa",
    view: "Ilaali",
  },
  ti: {
    heading: "ጸብጻባት ዳይሬክተር",
    academicTitle: "ኣፈጻጽማ ትምህርቲ", academicDesc: "ማጠቃለያ ነጥብታት ተማሃሮን ውጽኢት ፈተናን",
    studentsValue: "{count} ተማሃሮ", acrossClasses: "ኣብ {count} ክፍልታት",
    staffTitle: "ኣጠቓቕማ ሰራሕተኛታት", staffDesc: "ኣጠቃላይ ትዕይንቲ ክፍፍል መምህራንን ሰራሕተኛታትን",
    totalStaff: "ጠቕላላ {count} ሰራሕተኛታት", staffDetail: "{teachers} መምህራን፣ {staff} ደገፍ ሰራሕተኛታት",
    enrollmentTitle: "ኣነሳስ ምዝገባ", enrollmentDesc: "ቁጽሪ ምዝገባ ተማሃሮ ብግዜ",
    enrolled: "{count} ተመዝገቡ", activeClasses: "{count} ንጡፋት ክፍልታት",
    financeTitle: "ማጠቃለያ ፋይናንስ", financeDesc: "ኣታዊ፣ ክፍሊትን ኩነታት ክፍሊትን",
    transactions: "{count} ፋይናንሳዊ ግብይታት",
    auditTitle: "መዝገብ ኦዲት", auditDesc: "ናይ ቀረባ እዋን እንቅስቓስን ለውጥታት ስርዓትን",
    events: "{count} ክንውንታት", auditDetail: "መከታተያ ኦዲት ስርዓት",
    view: "ርአ",
  },
}

interface ReportItem {
  title: string
  description: string
  icon: React.ComponentType<{ className?: string }>
  value: string | number
  detail: string
  onView: () => void
}

export default function DirectorReports() {
  const router = useRouter()
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: overview, isLoading: overviewLoading } = useDashboardOverview()
  const { data: classes, isLoading: classesLoading } = useClasses()
  const { data: auditData, isLoading: auditLoading } = useAuditLogs({ limit: 1 } as any)

  const loading = overviewLoading || classesLoading || auditLoading

  const data = overview || { totals: { students: 0, teachers: 0, staff: 0 }, finance: { revenue: 0 } }
  const classData = Array.isArray(classes) ? classes : (classes as any)?.items ?? []
  const classCount = classData.length
  const audits = Array.isArray(auditData) ? auditData.length : (auditData as any)?.total ?? 0
  const students = data.totals?.students ?? 0
  const teachers = data.totals?.teachers ?? 0
  const staff = data.totals?.staff ?? 0

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  const reports: ReportItem[] = [
    {
      title: t.academicTitle,
      description: t.academicDesc,
      icon: BarChart3,
      value: t.studentsValue.replace("{count}", String(students)),
      detail: t.acrossClasses.replace("{count}", String(classCount)),
      onView: () => router.push("/director/students"),
    },
    {
      title: t.staffTitle,
      description: t.staffDesc,
      icon: Users,
      value: t.totalStaff.replace("{count}", String(teachers + staff)),
      detail: t.staffDetail.replace("{teachers}", String(teachers)).replace("{staff}", String(staff)),
      onView: () => router.push("/director/teachers"),
    },
    {
      title: t.enrollmentTitle,
      description: t.enrollmentDesc,
      icon: GraduationCap,
      value: t.enrolled.replace("{count}", String(students)),
      detail: t.activeClasses.replace("{count}", String(classCount)),
      onView: () => router.push("/director/dashboard"),
    },
    {
      title: t.financeTitle,
      description: t.financeDesc,
      icon: DollarSign,
      value: formatCurrency(data.finance?.revenue ?? 0),
      detail: t.transactions.replace("{count}", String(audits)),
      onView: () => router.push("/director/finance"),
    },
    {
      title: t.auditTitle,
      description: t.auditDesc,
      icon: ClipboardList,
      value: t.events.replace("{count}", String(audits)),
      detail: t.auditDetail,
      onView: () => router.push("/director/audit"),
    },
  ]

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">{t.heading}</h1>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {reports.map((r, i) => {
          const Icon = r.icon
          return (
            <Card key={i}>
              <CardHeader className="flex flex-row items-start gap-4">
                <div className="rounded-lg bg-primary/10 p-2"><Icon className="h-5 w-5 text-primary" /></div>
                <div className="flex-1">
                  <CardTitle className="text-lg">{r.title}</CardTitle>
                  <CardDescription>{r.description}</CardDescription>
                  <p className="text-sm font-semibold mt-2">{r.value}</p>
                  <p className="text-xs text-muted-foreground">{r.detail}</p>
                </div>
              </CardHeader>
              <CardContent>
                <Button variant="outline" size="sm" onClick={r.onView}>
                  <BarChart3 className="h-4 w-4 mr-2" /> {t.view}
                </Button>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
