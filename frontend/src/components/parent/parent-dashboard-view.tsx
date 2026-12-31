"use client"

import { useState } from "react"
import Link from "next/link"
import {
  ArrowUpRight,
  Bell,
  BookOpen,
  CalendarCheck,
  CircleAlert,
  CreditCard,
  MessageSquare,
  Users,
} from "lucide-react"
import type { LucideIcon } from "lucide-react"
import { useParentDashboard } from "@/hooks/queries"
import { useTimetableToday } from "@/hooks/spine"
import { formatCurrency } from "@/lib/currency"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { PageHeader } from "@/components/ui/page-header"
import DashboardShell from "@/components/dashboard/dashboard-shell"
import { TodayPeriodsCard } from "@/components/dashboard/today-periods-card"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    selectChild: "Select a child",
    loadError: "Parent dashboard could not be loaded",
    checkConnection: "Check your connection and try again.",
    tryAgain: "Try again",
    noChildren: "No children are linked to this account",
    noChildrenHint: "Ask your school administrator to verify your parent profile and student links.",
    selectedStudent: "Selected student",
    viewProfile: "View student profile",
    atGlance: "At a glance",
    attendance: "Attendance",
    attendanceDetail: "{present} present of {total} recorded days",
    noAttendance: "No attendance records yet",
    examResults: "Exam results",
    recordedResults: "Recorded results",
    outstandingFees: "Outstanding fees",
    invoicesOnRecord: "{count} invoices on record",
    noInvoices: "No invoices on record",
    teacherComm: "Teacher communication",
    openMessages: "Open messages",
    viewConversations: "View your school conversations",
    recentGrades: "Recent grades",
    resultsFor: "Results recorded for {name}",
    allResults: "All results",
    noExamResults: "No exam results are available yet.",
    gradeLabel: "Grade {grade}",
    feesInvoices: "Fees and invoices",
    feesDesc: "Amounts and status from the school ledger",
    walletHistory: "Wallet and payment history",
    noInvoicesStudent: "No invoices are available for this student.",
    dueOn: "Due {date}",
    noDueDate: "No due date",
    stayConnected: "Stay connected",
    schoolNotifications: "School notifications",
    messagesWithTeachers: "Messages with teachers",
    welcome: "Welcome",
    welcomeUser: "Welcome, {name}",
    headerDesc: "A clear view of your linked students' school progress.",
  },
  am: {
    selectChild: "ልጅ ይምረጡ",
    loadError: "የወላጅ ዳሽቦርድ መጫን አልተቻለም",
    checkConnection: "ግንኙነትዎን ያረጋግጡና እንደገና ይሞክሩ።",
    tryAgain: "እንደገና ይሞክሩ",
    noChildren: "ወደዚህ መለያ የተገናኙ ልጆች የሉም",
    noChildrenHint: "የወላጅ መገለጫዎንና የተማሪ ትስስሮችዎን እንዲያረጋግጥ የትምህርት ቤት አስተዳዳሪዎን ይጠይቁ።",
    selectedStudent: "የተመረጠ ተማሪ",
    viewProfile: "የተማሪ መገለጫ ይመልከቱ",
    atGlance: "በጨረፍታ",
    attendance: "መገኘት",
    attendanceDetail: "ከ{total} ከተመዘገቡ ቀናት {present} ተገኝቷል",
    noAttendance: "እስካሁን የመገኘት መዝገብ የለም",
    examResults: "የፈተና ውጤቶች",
    recordedResults: "የተመዘገቡ ውጤቶች",
    outstandingFees: "ያልተከፈሉ ክፍያዎች",
    invoicesOnRecord: "{count} ደረሰኝ ጥያቄዎች በመዝገብ ላይ",
    noInvoices: "በመዝገብ ላይ ደረሰኝ ጥያቄ የለም",
    teacherComm: "ከመምህራን ጋር ግንኙነት",
    openMessages: "መልእክቶችን ክፈት",
    viewConversations: "የትምህርት ቤት ውይይቶችዎን ይመልከቱ",
    recentGrades: "የቅርብ ጊዜ ውጤቶች",
    resultsFor: "ለ{name} የተመዘገቡ ውጤቶች",
    allResults: "ሁሉም ውጤቶች",
    noExamResults: "እስካሁን የፈተና ውጤት የለም።",
    gradeLabel: "ውጤት {grade}",
    feesInvoices: "ክፍያዎች እና ደረሰኝ ጥያቄዎች",
    feesDesc: "ከትምህርት ቤቱ ሂሳብ መዝገብ የተገኙ መጠኖችና ሁኔታ",
    walletHistory: "ቦርሳ እና የክፍያ ታሪክ",
    noInvoicesStudent: "ለዚህ ተማሪ ደረሰኝ ጥያቄ የለም።",
    dueOn: "የሚጠበቅበት {date}",
    noDueDate: "የመጨረሻ ቀን የለም",
    stayConnected: "ተገናኝተው ይቆዩ",
    schoolNotifications: "የትምህርት ቤት ማሳወቂያዎች",
    messagesWithTeachers: "ከመምህራን ጋር መልእክቶች",
    welcome: "እንኳን ደህና መጡ",
    welcomeUser: "እንኳን ደህና መጡ፣ {name}",
    headerDesc: "የተገናኙ ተማሪዎችዎን የትምህርት እድገት በግልጽ ይመልከቱ።",
  },
  om: {
    selectChild: "Ijoollee filadhu",
    loadError: "Daashboordiin maatii hin fe'amne",
    checkConnection: "Quunnamtii kee mirkaneessii irra deebi'ii yaali.",
    tryAgain: "Irra deebi'ii yaali",
    noChildren: "Ijoolleen herrega kanaatti hidhaman hin jiran",
    noChildrenHint: "Odeeffannoo maatii fi hidhannaa barattootaa mirkaneessuuf bulchaa mana barumsaa keessan gaafadhaa.",
    selectedStudent: "Barataa filatame",
    viewProfile: "Eenyummeessa barataa ilaali",
    atGlance: "Ilaalcha gabaabaa",
    attendance: "Argannaa",
    attendanceDetail: "Guyyoota galmaa'an {total} keessaa {present} argameera",
    noAttendance: "Ammaaf galmee argannaa hin jiru",
    examResults: "Bu'aa qormaataa",
    recordedResults: "Bu'aa galmaa'an",
    outstandingFees: "Kaffaltii eegame",
    invoicesOnRecord: "Gaafannoon nagahee {count} galmee irra jira",
    noInvoices: "Gaafannoon nagahee galmee irra hin jiru",
    teacherComm: "Quunnamtii barsiisota waliin",
    openMessages: "Ergaawwan bani",
    viewConversations: "Mariyannoo mana barumsaa keessan ilaalaa",
    recentGrades: "Qabxiiwwan dhihoo",
    resultsFor: "Bu'aa {name} galmaa'an",
    allResults: "Bu'aa hunda",
    noExamResults: "Ammaaf bu'aan qormaataa hin jiru.",
    gradeLabel: "Qabxii {grade}",
    feesInvoices: "Kaffaltii fi gaafannoo nagahee",
    feesDesc: "Hamma fi haala galmee herrega mana barumsaa irraa",
    walletHistory: "Boorsaa fi seenaa kaffaltii",
    noInvoicesStudent: "Barataa kanaaf gaafannoon nagahee hin jiru.",
    dueOn: "Guyyaa xumuraa {date}",
    noDueDate: "Guyyaan xumuraa hin jiru",
    stayConnected: "Quunnamtii keessan itti fufaa",
    schoolNotifications: "Hubachiisawwan mana barumsaa",
    messagesWithTeachers: "Ergaawwan barsiisota waliin",
    welcome: "Baga nagaan dhuftan",
    welcomeUser: "Baga nagaan dhuftan, {name}",
    headerDesc: "Adeemsa barnootaa barattoota keessan hidhaman ifatti ilaalaa.",
  },
  ti: {
    selectChild: "ቆልዓ ምረጽ",
    loadError: "ዳሽቦርድ ወላዲ ክጽዓን ኣይከኣለን",
    checkConnection: "ግንኙነትካ ኣረጋግጽን እንደገና ፈትን።",
    tryAgain: "እንደገና ፈትን",
    noChildren: "ምስዚ ሕሳብ ዝተኣሳሰሩ ቆልዑ የለዉን",
    noChildrenHint: "ናይ ወላዲ ፕሮፋይልካን ናይ ተማሃሮ ምትእስሳርካን ንኸረጋግጽ ናይ ቤት ትምህርቲ ኣስተዳዳሪኻ ሕተት።",
    selectedStudent: "ዝተመርጸ ተማሃራይ",
    viewProfile: "ፕሮፋይል ተማሃራይ ተዕዘብ",
    atGlance: "ብሓጺር እይታ",
    attendance: "ቅርቦት",
    attendanceDetail: "{present} ቅርበት ካብ {total} ዝተመዝገቡ መዓልታት",
    noAttendance: "ክሳብ ሕጂ ናይ ቅርቦት መዝገብ የለን",
    examResults: "ውጽኢት ፈተናታት",
    recordedResults: "ዝተመዝገቡ ውጽኢታት",
    outstandingFees: "ዘይተኸፍሉ ክፍሊታት",
    invoicesOnRecord: "{count} ደረሰኝታት ኣብ መዝገብ ኣለዉ",
    noInvoices: "ኣብ መዝገብ ደረሰኝ የለን",
    teacherComm: "ምስ መምህራን ርክብ",
    openMessages: "መልእኽቲ ክፈት",
    viewConversations: "ናይ ቤት ትምህርትኻ ዝርርብ ተዕዘብ",
    recentGrades: "ቀረባ ውጽኢታት",
    resultsFor: "ን{name} ዝተመዝገቡ ውጽኢታት",
    allResults: "ኩሎም ውጽኢታት",
    noExamResults: "ክሳብ ሕጂ ውጽኢት ፈተና የለን።",
    gradeLabel: "ነጥቢ {grade}",
    feesInvoices: "ክፍሊታትን ደረሰኝታትን",
    feesDesc: "ካብ መዝገብ ሕሳብ ቤት ትምህርቲ ዝተረኽበ መጠንን ኩነታትን",
    walletHistory: "ዋሌትን ታሪኽ ክፍሊትን",
    noInvoicesStudent: "ንዚ ተማሃራይ ደረሰኝ የለን።",
    dueOn: "ዝግበኣ {date}",
    noDueDate: "መዓልቲ ምዝዛም የለን",
    stayConnected: "ተሓባበርካ ቀጽል",
    schoolNotifications: "ምልክታት ቤት ትምህርቲ",
    messagesWithTeachers: "ምስ መምህራን መልእኽትታት",
    welcome: "እንቋዕ ደሓን መጻእኩም",
    welcomeUser: "እንቋዕ ደሓን መጻእኩም፣ {name}",
    headerDesc: "ናይ ዝተኣሳሰሩ ተማሃሮኻ ናይ ትምህርቲ ምዕባለ ብንጹር ተዕዘብ።",
  },
}

function amount(value: string | number | undefined): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function ChildSelector({
  linkedChildren,
  selectedId,
  onSelect,
}: {
  linkedChildren: Array<{
    id: string
    full_name: string
    student_id: string
  }>
  selectedId: string
  onSelect: (id: string) => void
}) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  if (linkedChildren.length < 2) return null

  return (
    <div className="flex gap-2 overflow-x-auto pb-2" aria-label={t.selectChild}>
      {linkedChildren.map((child) => (
        <button
          key={child.id}
          type="button"
          aria-pressed={selectedId === child.id}
          onClick={() => onSelect(child.id)}
          className={`shrink-0 rounded-lg border px-4 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
            selectedId === child.id
              ? "border-primary bg-primary/10 text-foreground"
              : "border-border bg-card text-muted-foreground hover:bg-accent"
          }`}
        >
          <span className="block text-sm font-medium">{child.full_name}</span>
          <span className="block text-xs">{child.student_id}</span>
        </button>
      ))}
    </div>
  )
}

function DashboardLinkCard({
  href,
  label,
  value,
  detail,
  icon: Icon,
}: {
  href: string
  label: string
  value: string
  detail: string
  icon: LucideIcon
}) {
  return (
    <Link href={href} className="group block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Card className="h-full transition-colors group-hover:border-primary/40 group-hover:bg-accent/40">
        <CardContent className="flex h-full items-start justify-between gap-3 p-5">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
            <p className="mt-2 truncate text-2xl font-semibold tabular-nums">{value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
          </div>
          <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        </CardContent>
      </Card>
    </Link>
  )
}

export function ParentDashboardView() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [selectedChildId, setSelectedChildId] = useState("")
  const { data, isLoading, isError, error, refetch } = useParentDashboard()
  const todayPeriods = useTimetableToday()
  const children = data?.children ?? []
  const selectedChild = children.find((child) => child.id === selectedChildId) || children[0]
  const attendanceRecorded = Boolean(selectedChild && selectedChild.attendance_total > 0)
  const attendancePercent = attendanceRecorded
    ? Math.round((selectedChild.attendance_present / selectedChild.attendance_total) * 100)
    : null
  const balance = selectedChild?.fees.reduce(
    (total, fee) => total + Math.max(amount(fee.amount) - amount(fee.paid), 0),
    0,
  ) ?? 0

  const widgets = isError
    ? [
        <Card key="error" role="alert" className="border-destructive/30">
          <CardContent className="flex flex-col items-start gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <CircleAlert className="mt-0.5 h-5 w-5 text-destructive" />
              <div>
                <p className="font-medium">{t.loadError}</p>
                <p className="text-sm text-muted-foreground">
                  {error instanceof Error ? error.message : t.checkConnection}
                </p>
              </div>
            </div>
            <Button variant="outline" onClick={() => void refetch()}>{t.tryAgain}</Button>
          </CardContent>
        </Card>,
      ]
    : !selectedChild
      ? [
          <Card key="empty">
            <CardContent className="flex flex-col items-center gap-3 px-6 py-12 text-center">
              <Users className="h-8 w-8 text-muted-foreground" />
              <h2 className="text-lg font-semibold">{t.noChildren}</h2>
              <p className="max-w-md text-sm text-muted-foreground">
                {t.noChildrenHint}
              </p>
            </CardContent>
          </Card>,
        ]
      : [
          <ChildSelector
            key="children"
            linkedChildren={children}
            selectedId={selectedChild.id}
            onSelect={setSelectedChildId}
          />,
          <Card key="profile" className="overflow-hidden border-border/70">
            <CardContent className="grid gap-5 p-5 sm:grid-cols-[1fr_auto] sm:items-center sm:p-7">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{t.selectedStudent}</p>
                <h2 className="mt-2 truncate text-2xl font-semibold tracking-tight">{selectedChild.full_name}</h2>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                  <span className="font-mono">{selectedChild.student_id}</span>
                  {selectedChild.class_name && <span>{selectedChild.class_name}</span>}
                  {selectedChild.relationship && <span>{selectedChild.relationship}</span>}
                </div>
              </div>
              <Link href="/parent/children" className="inline-flex items-center gap-2 text-sm font-medium text-primary">
                {t.viewProfile} <ArrowUpRight className="h-4 w-4" />
              </Link>
            </CardContent>
          </Card>,
          <section key="overview" aria-labelledby="parent-overview-heading" className="space-y-3">
            <h2 id="parent-overview-heading" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              {t.atGlance}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <DashboardLinkCard
                href="/parent/attendance"
                label={t.attendance}
                value={attendancePercent === null ? "—" : `${attendancePercent}%`}
                detail={attendanceRecorded
                  ? t.attendanceDetail
                      .replace("{present}", String(selectedChild.attendance_present))
                      .replace("{total}", String(selectedChild.attendance_total))
                  : t.noAttendance}
                icon={CalendarCheck}
              />
              <DashboardLinkCard
                href="/parent/results"
                label={t.examResults}
                value={String(selectedChild.grades.length)}
                detail={t.recordedResults}
                icon={BookOpen}
              />
              <DashboardLinkCard
                href="/parent/wallet"
                label={t.outstandingFees}
                value={selectedChild.fees.length ? formatCurrency(balance) : "—"}
                detail={selectedChild.fees.length ? t.invoicesOnRecord.replace("{count}", String(selectedChild.fees.length)) : t.noInvoices}
                icon={CreditCard}
              />
              <DashboardLinkCard
                href="/parent/messages"
                label={t.teacherComm}
                value={t.openMessages}
                detail={t.viewConversations}
                icon={MessageSquare}
              />
            </div>
          </section>,
          <TodayPeriodsCard
            key="periods"
            periods={todayPeriods.data?.periods ?? []}
            summary={todayPeriods.data?.summary}
            isLoading={todayPeriods.isLoading}
            href="/parent/attendance"
          />,
          <div key="records" className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-3">
                <div>
                  <CardTitle className="text-base">{t.recentGrades}</CardTitle>
                  <CardDescription>{t.resultsFor.replace("{name}", selectedChild.full_name)}</CardDescription>
                </div>
                <Link href="/parent/results" className="text-sm font-medium text-primary">{t.allResults}</Link>
              </CardHeader>
              <CardContent>
                {selectedChild.grades.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">{t.noExamResults}</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {selectedChild.grades.slice(0, 5).map((grade, index) => (
                      <li key={`${grade.exam}-${grade.subject}-${index}`} className="flex items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{grade.subject}</p>
                          <p className="truncate text-xs text-muted-foreground">{grade.exam}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="font-mono text-sm font-semibold tabular-nums">
                            {grade.score} / {grade.max_score}
                          </p>
                          {grade.grade && <p className="text-xs text-muted-foreground">{t.gradeLabel.replace("{grade}", String(grade.grade))}</p>}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-3">
                <div>
                  <CardTitle className="text-base">{t.feesInvoices}</CardTitle>
                  <CardDescription>{t.feesDesc}</CardDescription>
                </div>
                <Link href="/parent/wallet" className="text-sm font-medium text-primary">{t.walletHistory}</Link>
              </CardHeader>
              <CardContent>
                {selectedChild.fees.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">{t.noInvoicesStudent}</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {selectedChild.fees.slice(0, 5).map((fee, index) => (
                      <li key={`${fee.label}-${index}`} className="flex items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{fee.label}</p>
                          <p className="text-xs text-muted-foreground">
                            {fee.due ? t.dueOn.replace("{date}", new Date(fee.due).toLocaleDateString()) : t.noDueDate}
                          </p>
                        </div>
                        <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                          fee.status.toLowerCase() === "paid"
                            ? "bg-success/10 text-success"
                            : fee.status.toLowerCase() === "overdue"
                              ? "bg-destructive/10 text-destructive"
                              : "bg-warning/10 text-warning"
                        }`}>
                          {fee.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>,
          <section key="school-links" aria-labelledby="school-links-heading" className="space-y-3">
            <h2 id="school-links-heading" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              {t.stayConnected}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <Link href="/parent/notifications" className="flex items-center justify-between rounded-xl border border-border bg-card p-4 text-sm font-medium transition-colors hover:bg-accent">
                <span className="flex items-center gap-3"><Bell className="h-4 w-4 text-primary" /> {t.schoolNotifications}</span>
                <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
              </Link>
              <Link href="/parent/messages" className="flex items-center justify-between rounded-xl border border-border bg-card p-4 text-sm font-medium transition-colors hover:bg-accent">
                <span className="flex items-center gap-3"><MessageSquare className="h-4 w-4 text-primary" /> {t.messagesWithTeachers}</span>
                <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
              </Link>
            </div>
          </section>,
        ]

  return (
    <DashboardShell
      isLoading={isLoading}
      header={
        <PageHeader
          title={data?.parent.full_name ? t.welcomeUser.replace("{name}", data.parent.full_name) : t.welcome}
          description={t.headerDesc}
        />
      }
      widgets={widgets}
    />
  )
}
