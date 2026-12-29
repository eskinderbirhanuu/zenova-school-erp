"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { KPICard } from "@/components/ui/kpi-card"
import { useRecruitment } from "@/hooks/queries"
import { Briefcase, Users, Calendar, FileCheck, Loader2 } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "Recruitment",
    openPositions: "Open Positions",
    totalApplicants: "Total Applicants",
    interviews: "Interviews Scheduled",
    offers: "Offers Extended",
    position: "Position",
    department: "Department",
    applicants: "Applicants",
    status: "Status",
    postedDate: "Posted Date",
    noRecords: "No records found",
    stOpen: "Open",
    stInterviewing: "Interviewing",
    stClosed: "Closed",
  },
  am: {
    heading: "ቅጥር",
    openPositions: "ክፍት የሥራ ቦታዎች",
    totalApplicants: "ጠቅላላ አመልካቾች",
    interviews: "የተያዙ ቃለ መጠይቆች",
    offers: "የቀረቡ ቅናሾች",
    position: "የሥራ ቦታ",
    department: "ክፍል",
    applicants: "አመልካቾች",
    status: "ሁኔታ",
    postedDate: "የተለጠፈበት ቀን",
    noRecords: "ምዝገባ አልተገኘም",
    stOpen: "ክፍት",
    stInterviewing: "በቃለ መጠይቅ ላይ",
    stClosed: "ተዘግቷል",
  },
  om: {
    heading: "Qacaru",
    openPositions: "Iddoowwan Hojii Banaa",
    totalApplicants: "Iyyattoota Waliigalaa",
    interviews: "Gaaffii Afaanii Yaalame",
    offers: "Dhiyeessii Darbee",
    position: "Iddoo Hojii",
    department: "Muummii",
    applicants: "Iyyattoota",
    status: "Haala",
    postedDate: "Guyyaa Maxxanfame",
    noRecords: "Galmeen hin argamne",
    stOpen: "Banaa",
    stInterviewing: "Gaaffii Afaanii Irra Jira",
    stClosed: "Cufame",
  },
  ti: {
    heading: "ምቅጻል",
    openPositions: "ክፉታት ቦታታት ስራሕ",
    totalApplicants: "ጠቕላላ ኣመልካችቲ",
    interviews: "ዝተመደቡ ቃለ-መሕትትታት",
    offers: "ዝቀረቡ ኣቕርቦታት",
    position: "ቦታ ስራሕ",
    department: "ክፍሊ",
    applicants: "ኣመልካችቲ",
    status: "ኩነታት",
    postedDate: "ዝተላገበሉ ዕለት",
    noRecords: "መዝገብ ኣይተረኽበን",
    stOpen: "ክፉት",
    stInterviewing: "ኣብ ቃለ-መሕትት",
    stClosed: "ተዓጽዩ",
  },
}

const statusColor: Record<string, string> = {
  Open: "bg-green-100 text-green-700",
  Interviewing: "bg-blue-100 text-blue-700",
  Closed: "bg-gray-100 text-gray-700",
}

export default function HrRecruitmentPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: positions, isLoading } = useRecruitment({ limit: 200 })

  const openPositions = positions?.filter((p: any) => p.status === "Open").length || 0
  const totalApplicants = positions?.reduce((a: any, c: any) => a + (c.applicants_count || 0), 0) || 0
  const interviews = positions?.filter((p: any) => p.status === "Interviewing").length || 0
  const offers = positions?.filter((p: any) => p.status === "Closed").length || 0

  const statusLabel = (s: string) => s === "Open" ? t.stOpen : s === "Interviewing" ? t.stInterviewing : s === "Closed" ? t.stClosed : s

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">{t.heading}</h1>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KPICard title={t.openPositions} value={isLoading ? "-" : openPositions} icon={Briefcase} iconColor="text-blue-600" />
        <KPICard title={t.totalApplicants} value={isLoading ? "-" : totalApplicants} icon={Users} iconColor="text-green-600" />
        <KPICard title={t.interviews} value={isLoading ? "-" : interviews} icon={Calendar} iconColor="text-yellow-600" />
        <KPICard title={t.offers} value={isLoading ? "-" : offers} icon={FileCheck} iconColor="text-purple-600" />
      </div>

      <Card>
        <CardHeader><CardTitle>{t.openPositions}</CardTitle></CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="p-4 font-medium">{t.position}</th><th className="p-4 font-medium">{t.department}</th><th className="p-4 font-medium">{t.applicants}</th><th className="p-4 font-medium">{t.status}</th><th className="p-4 font-medium">{t.postedDate}</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && <tr><td colSpan={5} className="p-8 text-center text-muted-foreground"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></td></tr>}
              {!isLoading && positions?.map((p: any) => (
                <tr key={p.id} className="border-b last:border-0 hover:bg-muted/50">
                  <td className="p-4 font-medium">{p.position}</td>
                  <td className="p-4 text-muted-foreground">{p.department || "—"}</td>
                  <td className="p-4">{p.applicants_count || 0}</td>
                  <td className="p-4"><span className={`rounded-full px-2 py-0.5 text-xs ${statusColor[p.status] || ""}`}>{statusLabel(p.status)}</span></td>
                  <td className="p-4 text-muted-foreground">{p.posted_date ? new Date(p.posted_date).toLocaleDateString() : "—"}</td>
                </tr>
              ))}
              {!isLoading && (!positions || positions.length === 0) && <tr><td colSpan={5} className="p-8 text-center text-muted-foreground"><Briefcase className="mx-auto h-8 w-8 mb-2 opacity-50" /><p>{t.noRecords}</p></td></tr>}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
