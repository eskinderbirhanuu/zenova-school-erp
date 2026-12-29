"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { KPICard } from "@/components/ui/kpi-card"
import { usePerformanceReviews } from "@/hooks/queries"
import { Award, Users, Clock, Star, Loader2 } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Performance",
    avgScore: "Avg Performance Score", reviewedKpi: "Employees Reviewed", pendingKpi: "Pending Reviews", achievers: "Outstanding Achievers",
    employeePerformance: "Employee Performance",
    staffId: "Staff ID", period: "Period", score: "Score", rating: "Rating", lastReview: "Last Review", status: "Status",
    excellent: "Excellent", good: "Good", average: "Average", poor: "Poor",
    reviewed: "Reviewed", pending: "Pending",
    noRecords: "No records found",
  },
  am: {
    title: "አፈጻጸም",
    avgScore: "አማካይ የአፈጻጸም ነጥብ", reviewedKpi: "የተገመገሙ ሰራተኞች", pendingKpi: "በመጠባበቅ ላይ ያሉ ግምገማዎች", achievers: "ተሻለ ውጤት ያላቸው",
    employeePerformance: "የሰራተኛ አፈጻጸም",
    staffId: "የሰራተኛ መለያ", period: "ጊዜ", score: "ነጥብ", rating: "ደረጃ", lastReview: "የመጨረሻ ግምገማ", status: "ሁኔታ",
    excellent: "በጣም ጥሩ", good: "ጥሩ", average: "መካከለኛ", poor: "ዝቅተኛ",
    reviewed: "ተገምግሟል", pending: "በመጠባበቅ ላይ",
    noRecords: "መዝገብ አልተገኘም",
  },
  om: {
    title: "Raawwii",
    avgScore: "Qabxii Raawwii Giddu-galeessaa", reviewedKpi: "Hojjettoota Gamaagalaman", pendingKpi: "Gamaaggamoota Eegaa Jiran", achievers: "Milkaa'ina Ol'aanaa Qaban",
    employeePerformance: "Raawwii Hojjettootaa",
    staffId: "Eenyummaa Hojjettaa", period: "Yeroo", score: "Qabxii", rating: "Sadarkaa", lastReview: "Gamaaggama Dhumaa", status: "Haala",
    excellent: "Baay'ee Gaarii", good: "Gaarii", average: "Giddu-galeessaa", poor: "Gad Aanaa",
    reviewed: "Gamaagalameera", pending: "Eegaa Jira",
    noRecords: "Galmeen hin argamne",
  },
  ti: {
    title: "ኣፈጻጽማ",
    avgScore: "ማእኸላይ ነጥቢ ኣፈጻጽማ", reviewedKpi: "ዝተገምገሙ ሰራሕተኛታት", pendingKpi: "ዝጽበዩ ዘለዉ ገምጋማት", achievers: "ብሉጻት ውጽኢት ዘለዎም",
    employeePerformance: "ኣፈጻጽማ ሰራሕተኛ",
    staffId: "መለለዪ ሰራሕተኛ", period: "እዋን", score: "ነጥቢ", rating: "ደረጃ", lastReview: "ናይ መወዳእታ ገምጋም", status: "ኩነታት",
    excellent: "ኣዝዩ ጽቡቕ", good: "ጽቡቕ", average: "ማእኸላይ", poor: "ትሑት",
    reviewed: "ተገምጊሙ", pending: "ይጽበ ኣሎ",
    noRecords: "መዝገብ ኣይተረኽበን",
  },
}

const ratingColor: Record<string, string> = {
  excellent: "bg-green-100 text-green-700",
  good: "bg-blue-100 text-blue-700",
  average: "bg-yellow-100 text-yellow-700",
  poor: "bg-red-100 text-red-700",
}

const ratingKey = (score: number | null): string => {
  if (score === null || score === undefined) return "—"
  if (score >= 90) return "excellent"
  if (score >= 80) return "good"
  if (score >= 70) return "average"
  return "poor"
}

export default function HrPerformancePage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: employees, isLoading } = usePerformanceReviews({ limit: 200 })

  const avgScore = employees?.length ? Math.round(employees.reduce((a: any, c: any) => a + (c.rating || 0), 0) / employees.length) : 0
  const reviewed = employees?.filter((e: any) => e.rating !== null && e.rating !== undefined).length || 0
  const pending = employees?.filter((e: any) => e.rating === null || e.rating === undefined).length || 0
  const achievers = employees?.filter((e: any) => e.rating !== null && e.rating >= 90).length || 0

  const ratingLabel = (score: number | null): string => {
    const key = ratingKey(score)
    if (key === "excellent") return t.excellent
    if (key === "good") return t.good
    if (key === "average") return t.average
    if (key === "poor") return t.poor
    return "—"
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">{t.title}</h1>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KPICard title={t.avgScore} value={isLoading ? "-" : `${avgScore}%`} icon={Award} iconColor="text-blue-600" />
        <KPICard title={t.reviewedKpi} value={isLoading ? "-" : reviewed} icon={Users} iconColor="text-green-600" />
        <KPICard title={t.pendingKpi} value={isLoading ? "-" : pending} icon={Clock} iconColor="text-yellow-600" />
        <KPICard title={t.achievers} value={isLoading ? "-" : achievers} icon={Star} iconColor="text-purple-600" />
      </div>

      <Card>
        <CardHeader><CardTitle>{t.employeePerformance}</CardTitle></CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="p-4 font-medium">{t.staffId}</th><th className="p-4 font-medium">{t.period}</th><th className="p-4 font-medium">{t.score}</th><th className="p-4 font-medium">{t.rating}</th><th className="p-4 font-medium">{t.lastReview}</th><th className="p-4 font-medium">{t.status}</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && <tr><td colSpan={6} className="p-8 text-center text-muted-foreground"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></td></tr>}
              {!isLoading && employees?.map((e: any) => (
                <tr key={e.id} className="border-b last:border-0 hover:bg-muted/50">
                  <td className="p-4 font-medium">{e.staff_profile_id ? e.staff_profile_id.substring(0, 8) + "..." : "—"}</td>
                  <td className="p-4 text-muted-foreground">{e.period || "—"}</td>
                  <td className="p-4">{e.rating !== null ? `${e.rating}%` : "—"}</td>
                  <td className="p-4"><span className={`rounded-full px-2 py-0.5 text-xs ${e.rating !== null ? (ratingColor[ratingKey(e.rating)] || "") : "bg-gray-100 text-gray-700"}`}>{e.rating !== null ? ratingLabel(e.rating) : "—"}</span></td>
                  <td className="p-4 text-muted-foreground">{e.created_at ? new Date(e.created_at).toLocaleDateString() : "—"}</td>
                  <td className="p-4"><span className={`rounded-full px-2 py-0.5 text-xs ${e.rating !== null ? "bg-green-100 text-green-700" : "bg-yellow-100 text-yellow-700"}`}>{e.rating !== null ? t.reviewed : t.pending}</span></td>
                </tr>
              ))}
              {!isLoading && (!employees || employees.length === 0) && <tr><td colSpan={6} className="p-8 text-center text-muted-foreground"><Award className="mx-auto h-8 w-8 mb-2 opacity-50" /><p>{t.noRecords}</p></td></tr>}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
