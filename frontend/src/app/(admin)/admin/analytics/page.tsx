"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { KPICard } from "@/components/ui/kpi-card"
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line, Legend,
} from "recharts"
import { Users, DollarSign, GraduationCap, Loader2, ScanLine } from "lucide-react"
import api from "@/services/api"
import { useDashboardOverview, useDashboardTrends } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"
import { pick, useLang } from "@/lib/i18n"

const COLORS = ["hsl(var(--primary))", "hsl(var(--chart-2, 210 80% 55%))", "hsl(var(--chart-3, 142 70% 50%))", "hsl(var(--chart-4, 30 90% 55%))"]

const COPY = {
  en: {
    title: "Analytics", subtitle: "Data-driven insights and performance metrics",
    totalStudents: "Total Students", teachers: "Teachers", staff: "Staff",
    revenue: "Revenue", attendanceToday: "Attendance Today",
    enrollmentByGrade: "Enrollment by Grade",
    enrollmentByGradeDesc: "Student distribution by grade level and gender",
    boys: "Boys", girls: "Girls", noEnrollment: "No enrollment data",
    staffDist: "Staff Distribution", staffDistDesc: "Staff composition by department type", noStaff: "No staff data",
    revenueTrend: "Revenue Trend", revenueTrendDesc: "Monthly revenue over the past 12 months", noRevenue: "No revenue data",
    enrollmentTrend: "Enrollment Trend", enrollmentTrendDesc: "New student enrollment over the past 12 months",
    attendanceTrend: "Attendance Trend", attendanceTrendDesc: "Monthly scan volume over the past 12 months",
    noAttendance: "No attendance data",
  },
  am: {
    title: "ትንታኔ", subtitle: "በመረጃ ላይ የተመሠረቱ ግንዛቤዎችና የአፈጻጸም መለኪያዎች",
    totalStudents: "ጠቅላላ ተማሪዎች", teachers: "መምህራን", staff: "ሰራተኞች",
    revenue: "ገቢ", attendanceToday: "የዛሬ መገኘት",
    enrollmentByGrade: "በክፍል ደረጃ ምዝገባ",
    enrollmentByGradeDesc: "የተማሪዎች ክፍፍል በክፍል ደረጃና በጾታ",
    boys: "ወንዶች", girls: "ሴቶች", noEnrollment: "የምዝገባ መረጃ የለም",
    staffDist: "የሰራተኞች ስርጭት", staffDistDesc: "የሰራተኞች ቅንብር በክፍል ዓይነት", noStaff: "የሰራተኞች መረጃ የለም",
    revenueTrend: "የገቢ አዝማሚያ", revenueTrendDesc: "ባለፉት 12 ወራት ወርሃዊ ገቢ", noRevenue: "የገቢ መረጃ የለም",
    enrollmentTrend: "የምዝገባ አዝማሚያ", enrollmentTrendDesc: "ባለፉት 12 ወራት አዲስ የተማሪ ምዝገባ",
    attendanceTrend: "የመገኘት አዝማሚያ", attendanceTrendDesc: "ባለፉት 12 ወራት ወርሃዊ የስካን መጠን",
    noAttendance: "የመገኘት መረጃ የለም",
  },
  om: {
    title: "Xiinxala", subtitle: "Hubannoo daataa irratti hundaa'e fi safartuu raawwii",
    totalStudents: "Barattoota Waliigalaa", teachers: "Barsiisota", staff: "Hojjettoota",
    revenue: "Galii", attendanceToday: "Argannaa Har'aa",
    enrollmentByGrade: "Galmee Kutaa Irratti",
    enrollmentByGradeDesc: "Raabsa barattootaa sadarkaa kutaa fi saalaan",
    boys: "Dhiirota", girls: "Dubartoota", noEnrollment: "Daataa galmee hin jiru",
    staffDist: "Raabsa Hojjettootaa", staffDistDesc: "Itti fufiinsa hojjettootaa gosa muummeen", noStaff: "Daataa hojjettootaa hin jiru",
    revenueTrend: "Adeemsa Galii", revenueTrendDesc: "Galii ji'aa ji'oota 12 darban keessatti", noRevenue: "Daataa galii hin jiru",
    enrollmentTrend: "Adeemsa Galmee", enrollmentTrendDesc: "Galmee barattoota haaraa ji'oota 12 darban keessatti",
    attendanceTrend: "Adeemsa Argannaa", attendanceTrendDesc: "Baay'ina iskaanii ji'aa ji'oota 12 darban keessatti",
    noAttendance: "Daataa argannaa hin jiru",
  },
  ti: {
    title: "ትንተና", subtitle: "ብዳታ ዝተመርኮሱ ግንዛበታትን መለክያት ኣፈጻጽማን",
    totalStudents: "ጠቕላላ ተማሃሮ", teachers: "መምህራን", staff: "ሰራሕተኛታት",
    revenue: "እቶት", attendanceToday: "ምግኣዝ ሎሚ",
    enrollmentByGrade: "ምምዝጋብ ብደረጃ ክፍሊ",
    enrollmentByGradeDesc: "ስርጭት ተማሃሮ ብደረጃ ክፍሊን ብጾታን",
    boys: "ኣወዳት", girls: "ኣዋልድ", noEnrollment: "ዳታ ምምዝጋብ የለን",
    staffDist: "ስርጭት ሰራሕተኛታት", staffDistDesc: "ምድላው ሰራሕተኛታት ብዓይነት ክፍሊ", noStaff: "ዳታ ሰራሕተኛታት የለን",
    revenueTrend: "ኣዝማድ እቶት", revenueTrendDesc: "ወርሓዊ እቶት ኣብ ዝሓለፉ 12 ኣዋርሕ", noRevenue: "ዳታ እቶት የለን",
    enrollmentTrend: "ኣዝማድ ምምዝጋብ", enrollmentTrendDesc: "ሓድሽ ምምዝጋብ ተማሃሮ ኣብ ዝሓለፉ 12 ኣዋርሕ",
    attendanceTrend: "ኣዝማድ ምግኣዝ", attendanceTrendDesc: "ወርሓዊ መጠን ስካን ኣብ ዝሓለፉ 12 ኣዋርሕ",
    noAttendance: "ዳታ ምግኣዝ የለን",
  },
}

export default function AdminAnalytics() {
  const [gradeDist, setGradeDist] = useState<any[]>([])
  const [staffDist, setStaffDist] = useState<any[]>([])
  const [attSummary, setAttSummary] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [lang] = useLang()
  const t = pick(COPY, lang)

  const { data: overview } = useDashboardOverview()
  const { data: trends } = useDashboardTrends(12)

  useEffect(() => {
    Promise.all([
      api.get("/analytics/grade-distribution"),
      api.get("/analytics/staff-distribution"),
      api.get("/analytics/attendance-summary"),
    ]).then(([g, s, a]) => {
      setGradeDist(g.data || [])
      setStaffDist(s.data || [])
      setAttSummary(a.data || null)
    }).finally(() => setLoading(false))
  }, [])

  if (loading) {
    return <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin" /></div>
  }

  const totals = (overview?.totals || {}) as any
  const finance = (overview?.finance || {}) as any
  const revTrend = trends?.revenue_trend || []
  const enrollTrend = trends?.enrollment_trend || []
  const attTrend = (trends as any)?.attendance_trend || []
  const todayAtt = attSummary?.today || 0

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="text-sm text-muted-foreground">{t.subtitle}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        <KPICard title={t.totalStudents} value={String(totals.students || 0)} icon={GraduationCap} iconColor="text-blue-600" />
        <KPICard title={t.teachers} value={String(totals.teachers || 0)} icon={Users} iconColor="text-green-600" />
        <KPICard title={t.staff} value={String(totals.staff || 0)} icon={Users} iconColor="text-emerald-600" />
        <KPICard title={t.revenue} value={formatCurrency(finance.revenue || 0)} icon={DollarSign} iconColor="text-yellow-600" />
        <KPICard title={t.attendanceToday} value={String(todayAtt)} icon={ScanLine} iconColor="text-purple-600" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t.enrollmentByGrade}</CardTitle>
            <CardDescription>{t.enrollmentByGradeDesc}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-72">
              {gradeDist.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={gradeDist}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                    <XAxis dataKey="grade" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="boys" name={t.boys} fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="girls" name={t.girls} fill="hsl(var(--chart-2, 210 80% 55%))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-full text-gray-400">{t.noEnrollment}</div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t.staffDist}</CardTitle>
            <CardDescription>{t.staffDistDesc}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-72 flex items-center justify-center">
              {staffDist.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={staffDist} cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={4} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                      {staffDist.map((_, i) => (
                        <Cell key={i} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="text-gray-400">{t.noStaff}</div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>{t.revenueTrend}</CardTitle>
            <CardDescription>{t.revenueTrendDesc}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-60">
              {revTrend.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={revTrend}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                    <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="revenue" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-full text-gray-400">{t.noRevenue}</div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t.enrollmentTrend}</CardTitle>
            <CardDescription>{t.enrollmentTrendDesc}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-60">
              {enrollTrend.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={enrollTrend}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                    <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="students" stroke="hsl(var(--chart-3, 142 70% 50%))" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-full text-gray-400">{t.noEnrollment}</div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t.attendanceTrend}</CardTitle>
            <CardDescription>{t.attendanceTrendDesc}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-60">
              {attTrend.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={attTrend}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                    <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="scans" stroke="hsl(var(--chart-4, 30 90% 55%))" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-full text-gray-400">{t.noAttendance}</div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
