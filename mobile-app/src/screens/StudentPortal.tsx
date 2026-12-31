import { useCallback, useState } from "react"
import { Pressable, StyleSheet, Text, View } from "react-native"
import PortalScreen, { LoadingState, ErrorState, FreshnessBadge, SectionCard } from "../components/PortalScreen"
import TodayPeriodsCard, { NextPeriodBanner } from "../components/TodayPeriodsCard"
import { useCachedResource } from "../hooks/useCachedResource"
import {
  fetchStudentDashboard,
  fetchAssignments,
  fetchExams,
  fetchStudentFinance,
  fetchStudentDocuments,
  type StudentDashboard,
  type Assignment,
  type Exam,
  type StudentFinance,
  type StudentDocumentItem,
} from "../services/student"
import { useI18n } from "../i18n"
import { colors, type SchoolTheme } from "../theme/colors"

interface StudentPortalProps {
  schoolUrl: string
  theme: SchoolTheme
  onBack: () => void
  onSessionExpired: () => void
  initialView?: PortalView
}

type PortalView = "dashboard" | "assignments" | "exams" | "finance" | "documents"

const DASHBOARD_CACHE = "zenova.cache.student.dashboard"
const ASSIGNMENTS_CACHE = "zenova.cache.student.assignments"
const EXAMS_CACHE = "zenova.cache.student.exams"
const FINANCE_CACHE = "zenova.cache.student.finance"
const DOCUMENTS_CACHE = "zenova.cache.student.documents"

export default function StudentPortal({ schoolUrl, theme, onBack, onSessionExpired, initialView }: StudentPortalProps) {
  const { t } = useI18n()
  const [view, setView] = useState<PortalView>(initialView ?? "dashboard")

  const dash = useCachedResource(
    useCallback(() => fetchStudentDashboard(schoolUrl), [schoolUrl]),
    DASHBOARD_CACHE,
  )
  const assignments = useCachedResource(
    useCallback(() => fetchAssignments(schoolUrl), [schoolUrl]),
    ASSIGNMENTS_CACHE,
  )
  const exams = useCachedResource(
    useCallback(() => fetchExams(schoolUrl), [schoolUrl]),
    EXAMS_CACHE,
  )
  const finance = useCachedResource(
    useCallback(() => fetchStudentFinance(schoolUrl), [schoolUrl]),
    FINANCE_CACHE,
  )
  const documents = useCachedResource(
    useCallback(() => fetchStudentDocuments(schoolUrl), [schoolUrl]),
    DOCUMENTS_CACHE,
  )

  if (dash.sessionExpired || assignments.sessionExpired || exams.sessionExpired || finance.sessionExpired || documents.sessionExpired) {
    onSessionExpired()
  }

  const viewKey: Record<PortalView, string> = {
    dashboard: t("dashboard"),
    assignments: t("assignments"),
    exams: t("exams"),
    finance: t("finance"),
    documents: t("documents"),
  }
  const title = viewKey[view]

  return (
    <PortalScreen theme={theme} title={title} onBack={onBack}>
      <View style={styles.tabs}>
        <Tab active={view === "dashboard"} label={t("dashboard")} onPress={() => setView("dashboard")} />
        <Tab active={view === "assignments"} label={t("assignments")} onPress={() => setView("assignments")} />
        <Tab active={view === "exams"} label={t("exams")} onPress={() => setView("exams")} />
        <Tab active={view === "finance"} label={t("finance")} onPress={() => setView("finance")} />
        <Tab active={view === "documents"} label={t("documents")} onPress={() => setView("documents")} />
      </View>

      {view === "dashboard" ? (
        <DashboardView data={dash.data} loading={dash.loading} error={dash.error} onRetry={dash.reload} freshness={dash.freshness} />
      ) : view === "assignments" ? (
        <AssignmentsView data={assignments.data} loading={assignments.loading} error={assignments.error} onRetry={assignments.reload} freshness={assignments.freshness} />
      ) : view === "exams" ? (
        <ExamsView data={exams.data} loading={exams.loading} error={exams.error} onRetry={exams.reload} freshness={exams.freshness} />
      ) : view === "finance" ? (
        <FinanceView data={finance.data} loading={finance.loading} error={finance.error} onRetry={finance.reload} freshness={finance.freshness} />
      ) : (
        <DocumentsView data={documents.data} loading={documents.loading} error={documents.error} onRetry={documents.reload} freshness={documents.freshness} />
      )}
    </PortalScreen>
  )
}

function Tab({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.tab, active && styles.tabActive]}>
      <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
    </Pressable>
  )
}

function DashboardView({
  data,
  loading,
  error,
  onRetry,
  freshness,
}: {
  data: StudentDashboard | null
  loading: boolean
  error: string
  onRetry: () => void
  freshness: number | null
}) {
  const { t } = useI18n()
  if (loading && !data) return <LoadingState />
  if (error && !data) return <ErrorState message={error} onRetry={onRetry} />
  if (!data) return null
  return (
    <>
      <FreshnessBadge freshness={freshness} />
      <SectionCard>
        <Text style={styles.name}>{data.student_name}</Text>
        <Text style={styles.meta}>{data.student_id}</Text>
        <View style={styles.statRow}>
          <Stat label={t("attendance")} value={`${data.attendance_pct}%`} />
          <Stat label={t("presentDays")} value={`${data.present_days}`} />
          <Stat label={t("absentDays")} value={`${data.absent_days}`} />
        </View>
        <View style={styles.walletRow}>
          <Text style={styles.walletLabel}>{t("walletBalance")}</Text>
          <Text style={styles.walletValue}>{formatMoney(data.wallet_balance)}</Text>
        </View>
      </SectionCard>

      {/* የዛሬ 1–7 ክፍሎች — the same periods the parent and the teacher see */}
      <NextPeriodBanner
        currentPeriod={data.period_summary?.current_period ?? null}
        currentSubject={data.period_summary?.current_subject ?? null}
        nextPeriod={data.period_summary?.next_period ?? null}
        nextSubject={data.period_summary?.next_subject ?? null}
        nextStartTime={data.period_summary?.next_start_time ?? null}
      />
      <TodayPeriodsCard
        periods={data.today_schedule.map((s, i) => ({
          entry_id: `student-${i}`,
          period_number: s.period_number ?? null,
          start_time: s.time,
          end_time: s.end_time ?? null,
          subject: s.subject,
          subject_code: null,
          teacher_id: null,
          teacher_name: s.teacher_name ?? null,
          room: s.room,
          section_id: null,
          section_name: null,
          class_name: null,
          status: s.status ?? "upcoming",
        }))}
        title={t("todaysPeriods")}
        showTeacher
      />

      {/* የውጤት ካርድ — my own rank inside my class */}
      <SectionCard title={t("reportCard")}>
        {data.rank?.rank ? (
          <View style={styles.statRow}>
            <Stat label={t("rank")} value={`${data.rank.rank}`} />
            <Stat label={t("classSize")} value={`${data.rank.class_size}`} />
            <Stat label={t("average")} value={`${data.rank.average}`} />
          </View>
        ) : (
          <Text style={styles.empty}>{t("noResultsYet")}</Text>
        )}
        {data.homeroom_teacher ? (
          <View style={styles.rowBetween}>
            <Text style={styles.room}>{t("homeroomTeacher")}</Text>
            <Text style={styles.subject}>{data.homeroom_teacher}</Text>
          </View>
        ) : null}
      </SectionCard>

      {/* ባህል — positive behaviour points only */}
      {data.behavior && data.behavior.record_count > 0 ? (
        <SectionCard title={t("behaviorPoints")}>
          <View style={styles.statRow}>
            <Stat label={t("total")} value={`${data.behavior.total_points}`} />
            <Stat label={t("positive")} value={`${data.behavior.positive_count}`} />
            <Stat label={t("positive")} value={`${data.behavior.positive_points}`} />
          </View>
        </SectionCard>
      ) : null}

      <SectionCard title={t("subjectGrades")}>
        {data.subject_grades.length === 0 ? (
          <Text style={styles.empty}>{t("noGrades")}</Text>
        ) : (
          data.subject_grades.map((g, i) => (
            <View key={i} style={styles.rowBetween}>
              <Text style={styles.subject} numberOfLines={1}>{g.subject}</Text>
              <Text style={styles.gradeText}>
                {g.score}/{g.max_score} {g.grade ? `• ${g.grade}` : ""}
              </Text>
            </View>
          ))
        )}
      </SectionCard>

      <SectionCard title={t("upcomingAssignments")}>
        {data.upcoming_assignments.length === 0 ? (
          <Text style={styles.empty}>{t("noAssignments")}</Text>
        ) : (
          data.upcoming_assignments.map((a, i) => (
            <View key={i} style={styles.rowBetween}>
              <Text style={styles.subject} numberOfLines={1}>{a.title}</Text>
              <Text style={styles.room}>{a.due_date}</Text>
            </View>
          ))
        )}
      </SectionCard>
    </>
  )
}

function AssignmentsView({
  data,
  loading,
  error,
  onRetry,
  freshness,
}: {
  data: { total: number; data: Assignment[] } | null
  loading: boolean
  error: string
  onRetry: () => void
  freshness: number | null
}) {
  const { t } = useI18n()
  if (loading && !data) return <LoadingState />
  if (error && !data) return <ErrorState message={error} onRetry={onRetry} />
  if (!data) return null
  return (
    <>
      <FreshnessBadge freshness={freshness} />
      {data.data.length === 0 ? (
        <SectionCard>
          <Text style={styles.empty}>{t("noAssignments")}</Text>
        </SectionCard>
      ) : (
        data.data.map((a) => (
          <SectionCard key={a.id}>
            <Text style={styles.name}>{a.title}</Text>
            {a.subject ? <Text style={styles.meta}>{a.subject}</Text> : null}
            {a.due_date ? (
              <Text style={styles.meta}>
                {t("due")}: {a.due_date.slice(0, 10)}
              </Text>
            ) : null}
          </SectionCard>
        ))
      )}
    </>
  )
}

function ExamsView({
  data,
  loading,
  error,
  onRetry,
  freshness,
}: {
  data: Exam[] | null
  loading: boolean
  error: string
  onRetry: () => void
  freshness: number | null
}) {
  const { t } = useI18n()
  if (loading && !data) return <LoadingState />
  if (error && !data) return <ErrorState message={error} onRetry={onRetry} />
  if (!data) return null
  return (
    <>
      <FreshnessBadge freshness={freshness} />
      {data.length === 0 ? (
        <SectionCard>
          <Text style={styles.empty}>{t("noExams")}</Text>
        </SectionCard>
      ) : (
        data.map((e) => (
          <SectionCard key={e.id}>
            <Text style={styles.name}>{e.name}</Text>
            {e.exam_date ? (
              <Text style={styles.meta}>
                {t("date")}: {e.exam_date.slice(0, 10)}
              </Text>
            ) : null}
            {e.max_score ? (
              <Text style={styles.meta}>
                {t("maxScore")}: {e.max_score}
              </Text>
            ) : null}
          </SectionCard>
        ))
      )}
    </>
  )
}

function FinanceView({
  data,
  loading,
  error,
  onRetry,
  freshness,
}: {
  data: StudentFinance | null
  loading: boolean
  error: string
  onRetry: () => void
  freshness: number | null
}) {
  const { t } = useI18n()
  if (loading && !data) return <LoadingState />
  if (error && !data) return <ErrorState message={error} onRetry={onRetry} />
  if (!data) return null
  return (
    <>
      <FreshnessBadge freshness={freshness} />
      <SectionCard>
        <Text style={styles.name}>{data.student_name}</Text>
        <Text style={styles.meta}>{data.student_id}</Text>
        <View style={styles.walletRow}>
          <Text style={styles.walletLabel}>{t("walletBalance")}</Text>
          <Text style={styles.walletValue}>{formatMoney(data.wallet_balance)}</Text>
        </View>
        <View style={styles.statRow}>
          <Stat label={t("totalBilled")} value={formatMoney(data.total_billed)} />
          <Stat label={t("totalPaid")} value={formatMoney(data.total_paid)} />
          <Stat label={t("outstanding")} value={formatMoney(data.outstanding_balance)} />
        </View>
      </SectionCard>

      <SectionCard title={t("invoices")}>
        {data.invoices.length === 0 ? (
          <Text style={styles.empty}>{t("noInvoices")}</Text>
        ) : (
          data.invoices.map((inv) => (
            <View key={inv.id} style={styles.invoice}>
              <View style={styles.rowBetween}>
                <Text style={styles.subject} numberOfLines={1}>{inv.invoice_number}</Text>
                <Text style={[styles.statusText, inv.status === "paid" && styles.statusPaid]}>{inv.status}</Text>
              </View>
              {inv.lines.map((l, i) => (
                <View key={i} style={styles.rowBetween}>
                  <Text style={styles.meta} numberOfLines={1}>{l.description}</Text>
                  <Text style={styles.meta}>{formatMoney(l.amount)}</Text>
                </View>
              ))}
              <View style={styles.rowBetween}>
                <Text style={styles.meta}>{t("balance")}</Text>
                <Text style={styles.gradeText}>{formatMoney(inv.balance)}</Text>
              </View>
              {inv.due_date ? (
                <Text style={styles.meta}>
                  {t("due")}: {inv.due_date.slice(0, 10)}
                </Text>
              ) : null}
            </View>
          ))
        )}
      </SectionCard>

      <SectionCard title={t("paymentHistory")}>
        {data.payment_history.length === 0 ? (
          <Text style={styles.empty}>{t("noPayments")}</Text>
        ) : (
          data.payment_history.map((p) => (
            <View key={p.id} style={styles.rowBetween}>
              <Text style={styles.subject} numberOfLines={1}>
                {p.payment_number}
              </Text>
              <Text style={styles.meta}>
                {p.payment_date ? p.payment_date.slice(0, 10) : ""} {p.method}
              </Text>
              <Text style={styles.gradeText}>{formatMoney(p.amount)}</Text>
            </View>
          ))
        )}
      </SectionCard>
    </>
  )
}

function DocumentsView({
  data,
  loading,
  error,
  onRetry,
  freshness,
}: {
  data: StudentDocumentItem[] | null
  loading: boolean
  error: string
  onRetry: () => void
  freshness: number | null
}) {
  const { t } = useI18n()
  if (loading && !data) return <LoadingState />
  if (error && !data) return <ErrorState message={error} onRetry={onRetry} />
  if (!data) return null
  return (
    <>
      <FreshnessBadge freshness={freshness} />
      {data.length === 0 ? (
        <SectionCard>
          <Text style={styles.empty}>{t("noDocuments")}</Text>
        </SectionCard>
      ) : (
        data.map((d) => (
          <SectionCard key={d.id}>
            <Text style={styles.name}>{d.filename}</Text>
            {d.file_type ? <Text style={styles.meta}>{d.file_type}</Text> : null}
            {d.created_at ? <Text style={styles.meta}>{d.created_at.slice(0, 10)}</Text> : null}
          </SectionCard>
        ))
      )}
    </>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  )
}

function formatMoney(n: number): string {
  return `${n.toLocaleString()} ETB`
}

const styles = StyleSheet.create({
  tabs: {
    flexDirection: "row",
    backgroundColor: "rgba(255,255,255,0.16)",
    borderRadius: 12,
    padding: 4,
    marginBottom: 14,
  },
  tab: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: "center" },
  tabActive: { backgroundColor: "rgba(255,255,255,0.92)" },
  tabText: { fontSize: 13, fontWeight: "600", color: "rgba(255,255,255,0.9)" },
  tabTextActive: { color: colors.textPrimary },
  name: { fontSize: 16, fontWeight: "800", color: colors.textPrimary },
  meta: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  statRow: { flexDirection: "row", marginTop: 10, gap: 8 },
  stat: { flex: 1, backgroundColor: "#F3F4F6", borderRadius: 10, padding: 8, alignItems: "center" },
  statValue: { fontSize: 15, fontWeight: "800", color: colors.textPrimary },
  statLabel: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  walletRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 12,
    backgroundColor: "#F3F4F6",
    borderRadius: 10,
    padding: 10,
  },
  walletLabel: { fontSize: 13, color: colors.textSecondary },
  walletValue: { fontSize: 15, fontWeight: "800", color: colors.textPrimary },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 4 },
  time: { fontSize: 13, fontWeight: "700", color: colors.textSecondary, width: 48 },
  subject: { fontSize: 14, color: colors.textPrimary, flex: 1, marginHorizontal: 8 },
  room: { fontSize: 13, color: colors.textSecondary },
  gradeText: { fontSize: 13, fontWeight: "700", color: colors.textPrimary },
  empty: { fontSize: 13, color: colors.textSecondary, paddingVertical: 6 },
  invoice: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, paddingVertical: 8 },
  statusText: { fontSize: 12, fontWeight: "700", color: "#B45309", textTransform: "capitalize" },
  statusPaid: { color: "#047857" },
})
