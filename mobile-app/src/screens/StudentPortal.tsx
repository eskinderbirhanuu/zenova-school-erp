import { useCallback, useState } from "react"
import { StyleSheet, Text, View } from "react-native"
import QRCode from "react-native-qrcode-svg"
import PortalScreen, {
  DetailRow,
  EmptyNote,
  ErrorState,
  FreshnessBadge,
  LoadingState,
  PortalTabs,
  SectionCard,
  StatTile,
  type PortalTabOption,
} from "../components/PortalScreen"
import { Badge } from "../components/ui/badge"
import { ProgressRing } from "../components/ui/progress-ring"
import { Icon, type IconName } from "../components/ui/icon"
import { TapPressable } from "../components/ui/pressable"
import { BottomSheet } from "../components/ui/bottom-sheet"
import { TabBar, type TabItem } from "../components/ui/tab-bar"
import { Chip } from "../components/ui/chip"
import { useCachedResource } from "../hooks/useCachedResource"
import {
  fetchStudentDashboard,
  fetchAssignments,
  fetchExams,
  fetchStudentFinance,
  fetchStudentDocuments,
  fetchStudentIdCard,
  type StudentDashboard,
  type Assignment,
  type Exam,
  type StudentFinance,
  type StudentDocumentItem,
  type StudentIdCard,
} from "../services/student"
import { fetchBehaviorRecords, type BehaviorRecord } from "../services/spine"
import ReportCardsView from "../components/ReportCardsView"
import { useI18n } from "../i18n"
import { formatDisplayDate } from "../lib/ethiopian-date"
import type { SchoolTheme } from "../theme/colors"
import { radius as radiusTokens, space, type as typeScale } from "../theme/tokens"
import { useTheme } from "../theme/theme"

interface StudentPortalProps {
  schoolUrl: string
  theme: SchoolTheme
  onBack: () => void
  onSessionExpired: () => void
  initialView?: PortalView
}

type PortalView =
  | "dashboard"
  | "assignments"
  | "exams"
  | "finance"
  | "documents"
  | "idCard"
  | "behaviour"
  | "reportCards"

const DASHBOARD_CACHE = "zenova.cache.student.dashboard"
const ASSIGNMENTS_CACHE = "zenova.cache.student.assignments"
const EXAMS_CACHE = "zenova.cache.student.exams"
const FINANCE_CACHE = "zenova.cache.student.finance"
const DOCUMENTS_CACHE = "zenova.cache.student.documents"
const ID_CARD_CACHE = "zenova.cache.student.idCard"
const BEHAVIOUR_CACHE = "zenova.cache.student.behaviour"

export default function StudentPortal({ schoolUrl, onBack, onSessionExpired, initialView }: StudentPortalProps) {
  const { t, language } = useI18n()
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
  const idCard = useCachedResource(
    useCallback(() => fetchStudentIdCard(schoolUrl), [schoolUrl]),
    ID_CARD_CACHE,
  )
  const behaviour = useCachedResource(
    useCallback(() => fetchBehaviorRecords(schoolUrl, 100), [schoolUrl]),
    BEHAVIOUR_CACHE,
  )

  if (
    dash.sessionExpired ||
    assignments.sessionExpired ||
    exams.sessionExpired ||
    finance.sessionExpired ||
    documents.sessionExpired ||
    idCard.sessionExpired ||
    behaviour.sessionExpired
  ) {
    onSessionExpired()
  }

  const viewKey: Record<PortalView, string> = {
    dashboard: t("dashboard"),
    assignments: t("assignments"),
    exams: t("exams"),
    finance: t("finance"),
    documents: t("documents"),
    idCard: t("idCard"),
    behaviour: t("behaviour"),
    reportCards: t("reportCards"),
  }
  const ui = useTheme()
  const [moreOpen, setMoreOpen] = useState(false)

  const barItems: TabItem[] = [
    { key: "dashboard", label: t("dashboard"), icon: "home" },
    { key: "exams", label: t("exams"), icon: "chart" },
    { key: "idCard", label: t("idCard"), icon: "id" },
    { key: "more", label: t("moreActions"), icon: "more" },
  ]
  const primaryKeys: PortalView[] = ["dashboard", "exams", "idCard"]
  const activeKey = primaryKeys.includes(view) ? view : "more"
  const moreDestinations: { value: PortalView; label: string }[] = [
    { value: "assignments", label: t("assignments") },
    { value: "finance", label: t("finance") },
    { value: "documents", label: t("documents") },
    { value: "reportCards", label: t("reportCards") },
    { value: "behaviour", label: t("behaviour") },
  ]
  const tabBar = (
    <>
      <TabBar
        items={barItems}
        active={activeKey}
        onSelect={(key) => {
          if (key === "more") {
            setMoreOpen(true)
            return
          }
          setView(key as PortalView)
        }}
      />
      <BottomSheet
        visible={moreOpen}
        title={t("moreActions")}
        closeLabel={t("close")}
        onClose={() => setMoreOpen(false)}
      >
        {moreDestinations.map((destination) => (
          <TapPressable
            key={destination.value}
            label={destination.label}
            onPress={() => {
              setMoreOpen(false)
              setView(destination.value)
            }}
            style={styles.moreRow}
          >
            <Text style={[styles.moreLabel, { color: ui.text }]}>{destination.label}</Text>
          </TapPressable>
        ))}
      </BottomSheet>
    </>
  )

  return (
    <PortalScreen title={viewKey[view]} onBack={onBack} tabBar={tabBar}>

      {view === "dashboard" ? (
        <DashboardView
          data={dash.data}
          loading={dash.loading}
          error={dash.error}
          onRetry={dash.reload}
          freshness={dash.freshness}
          onOpen={setView}
        />
      ) : view === "assignments" ? (
        <AssignmentsView data={assignments.data} loading={assignments.loading} error={assignments.error} onRetry={assignments.reload} freshness={assignments.freshness} />
      ) : view === "exams" ? (
        <ExamsView data={exams.data} loading={exams.loading} error={exams.error} onRetry={exams.reload} freshness={exams.freshness} />
      ) : view === "finance" ? (
        <FinanceView data={finance.data} loading={finance.loading} error={finance.error} onRetry={finance.reload} freshness={finance.freshness} />
      ) : view === "documents" ? (
        <DocumentsView data={documents.data} loading={documents.loading} error={documents.error} onRetry={documents.reload} freshness={documents.freshness} />
      ) : view === "idCard" ? (
        <IdCardView data={idCard.data} loading={idCard.loading} error={idCard.error} onRetry={idCard.reload} freshness={idCard.freshness} />
      ) : view === "behaviour" ? (
        <BehaviourView data={behaviour.data} loading={behaviour.loading} error={behaviour.error} onRetry={behaviour.reload} freshness={behaviour.freshness} />
      ) : (
        <ReportCardsView baseUrl={schoolUrl} />
      )}
    </PortalScreen>
  )
}

function DashboardView({
  data,
  loading,
  error,
  onRetry,
  freshness,
  onOpen,
}: {
  data: StudentDashboard | null
  loading: boolean
  error: string
  onRetry: () => void
  freshness: number | null
  onOpen: (view: PortalView) => void
}) {
  const { t, language } = useI18n()
  const ui = useTheme()
  if (loading && !data) return <LoadingState />
  if (error && !data) return <ErrorState message={error} onRetry={onRetry} />
  if (!data) return null
  return (
    <>
      <FreshnessBadge freshness={freshness} />
      <SectionCard>
        <Text style={[styles.name, { color: ui.text }]}>{data.student_name}</Text>
        <Text style={[styles.meta, { color: ui.textMuted }]}>{data.student_id}</Text>
        <View style={styles.statRow}>
          <ProgressRing
            percent={data.attendance_pct}
            label={`${data.attendance_pct}%`}
            caption={t("attendance")}
            accessibilityLabel={`${t("attendance")} ${data.attendance_pct}%`}
          />
          <View style={styles.statCol}>
            <StatTile label={t("presentDays")} value={`${data.present_days}`} />
            <StatTile label={t("absentDays")} value={`${data.absent_days}`} />
          </View>
        </View>
        <Chip label={`${t("walletBalance")} · ${formatMoney(data.wallet_balance)}`} />
      </SectionCard>

      <SectionCard>
        <View style={styles.quickRow}>
          <QuickAction label={t("idCard")} icon="id" onPress={() => onOpen("idCard")} />
          <QuickAction label={t("reportCards")} icon="book" onPress={() => onOpen("reportCards")} />
          <QuickAction label={t("exams")} icon="chart" onPress={() => onOpen("exams")} />
          <QuickAction label={t("finance")} icon="wallet" onPress={() => onOpen("finance")} />
        </View>
      </SectionCard>

      <SectionCard title={t("scheduleToday")}>
        {data.today_schedule.length === 0 ? (
          <EmptyNote>{t("noSchedule")}</EmptyNote>
        ) : (
          data.today_schedule.map((s, i) => (
            <View key={i} style={styles.scheduleRow}>
              <Text style={[styles.scheduleTime, { color: ui.textSubtle }]}>{s.time}</Text>
              <View
                style={[
                  styles.scheduleCard,
                  { backgroundColor: ui.surface, borderColor: ui.border, borderLeftColor: ui.accent },
                ]}
              >
                <Text style={[styles.subject, { color: ui.text }]} numberOfLines={1}>
                  {s.subject}
                </Text>
                <Text style={[styles.room, { color: ui.textMuted }]} numberOfLines={1}>
                  {s.room}
                </Text>
              </View>
            </View>
          ))
        )}
      </SectionCard>

      <SectionCard title={t("subjectGrades")}>
        {data.subject_grades.length === 0 ? (
          <EmptyNote>{t("noGrades")}</EmptyNote>
        ) : (
          data.subject_grades.map((g, i) => (
            <View key={i} style={styles.rowBetween}>
              <Text style={[styles.subject, { color: ui.text }]} numberOfLines={1}>
                {g.subject}
              </Text>
              <Text style={[styles.score, { color: ui.text }]}>
                {g.score}/{g.max_score} {g.grade ? `• ${g.grade}` : ""}
              </Text>
            </View>
          ))
        )}
      </SectionCard>

      <SectionCard title={t("upcomingAssignments")}>
        {data.upcoming_assignments.length === 0 ? (
          <EmptyNote>{t("noAssignments")}</EmptyNote>
        ) : (
          data.upcoming_assignments.map((a, i) => (
            <View key={i} style={styles.rowBetween}>
              <Text style={[styles.subject, { color: ui.text }]} numberOfLines={1}>
                {a.title}
              </Text>
              <Text style={[styles.room, { color: ui.textMuted }]}>{formatDisplayDate(a.due_date, language)}</Text>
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
  const { t, language } = useI18n()
  const ui = useTheme()
  if (loading && !data) return <LoadingState />
  if (error && !data) return <ErrorState message={error} onRetry={onRetry} />
  if (!data) return null
  return (
    <>
      <FreshnessBadge freshness={freshness} />
      {data.data.length === 0 ? (
        <SectionCard>
          <EmptyNote>{t("noAssignments")}</EmptyNote>
        </SectionCard>
      ) : (
        data.data.map((a) => (
          <SectionCard key={a.id}>
            <Text style={[styles.name, { color: ui.text }]}>{a.title}</Text>
            {a.subject ? <Text style={[styles.meta, { color: ui.textMuted }]}>{a.subject}</Text> : null}
            {a.due_date ? (
              <Text style={[styles.meta, { color: ui.textMuted }]}>
                {t("due")}: {formatDisplayDate(a.due_date, language)}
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
  const { t, language } = useI18n()
  const ui = useTheme()
  if (loading && !data) return <LoadingState />
  if (error && !data) return <ErrorState message={error} onRetry={onRetry} />
  if (!data) return null
  return (
    <>
      <FreshnessBadge freshness={freshness} />
      {data.length === 0 ? (
        <SectionCard>
          <EmptyNote>{t("noExams")}</EmptyNote>
        </SectionCard>
      ) : (
        data.map((e) => (
          <SectionCard key={e.id}>
            <Text style={[styles.name, { color: ui.text }]}>{e.name}</Text>
            {e.exam_date ? (
              <DetailRow label={t("date")} value={formatDisplayDate(e.exam_date, language)} />
            ) : null}
            {e.max_score ? <DetailRow label={t("maxScore")} value={String(e.max_score)} /> : null}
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
  const { t, language } = useI18n()
  const ui = useTheme()
  if (loading && !data) return <LoadingState />
  if (error && !data) return <ErrorState message={error} onRetry={onRetry} />
  if (!data) return null
  return (
    <>
      <FreshnessBadge freshness={freshness} />
      <SectionCard>
        <Text style={[styles.name, { color: ui.text }]}>{data.student_name}</Text>
        <Text style={[styles.meta, { color: ui.textMuted }]}>{data.student_id}</Text>
        <Chip label={`${t("walletBalance")} · ${formatMoney(data.wallet_balance)}`} />
        <View style={styles.statRow}>
          <StatTile label={t("totalBilled")} value={formatMoney(data.total_billed)} />
          <StatTile label={t("totalPaid")} value={formatMoney(data.total_paid)} />
          <StatTile label={t("outstanding")} value={formatMoney(data.outstanding_balance)} />
        </View>
      </SectionCard>

      <SectionCard title={t("invoices")}>
        {data.invoices.length === 0 ? (
          <EmptyNote>{t("noInvoices")}</EmptyNote>
        ) : (
          data.invoices.map((inv) => (
            <View key={inv.id} style={[styles.invoice, { borderBottomColor: ui.divider }]}>
              <View style={styles.invoiceHead}>
                <Text style={[styles.subject, { color: ui.text }]} numberOfLines={1}>
                  {inv.invoice_number}
                </Text>
                <Badge label={inv.status} tone={inv.status === "paid" ? "success" : "warning"} />
              </View>
              {inv.lines.map((l, i) => (
                <DetailRow key={i} label={l.description} value={formatMoney(l.amount)} />
              ))}
              <DetailRow label={t("balance")} value={formatMoney(inv.balance)} strong />
              {inv.due_date ? (
                <Text style={[styles.meta, { color: ui.textMuted }]}>
                  {t("due")}: {formatDisplayDate(inv.due_date, language)}
                </Text>
              ) : null}
            </View>
          ))
        )}
      </SectionCard>

      <SectionCard title={t("paymentHistory")}>
        {data.payment_history.length === 0 ? (
          <EmptyNote>{t("noPayments")}</EmptyNote>
        ) : (
          data.payment_history.map((p) => (
            <View key={p.id} style={styles.paymentRow}>
              <View style={styles.paymentText}>
                <Text style={[styles.subject, { color: ui.text }]} numberOfLines={1}>
                  {p.payment_number}
                </Text>
                <Text style={[styles.meta, { color: ui.textMuted }]}>
                  {p.payment_date ? formatDisplayDate(p.payment_date, language) : ""} {p.method}
                </Text>
              </View>
              <Text style={[styles.score, { color: ui.text }]}>{formatMoney(p.amount)}</Text>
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
  const { t, language } = useI18n()
  const ui = useTheme()
  if (loading && !data) return <LoadingState />
  if (error && !data) return <ErrorState message={error} onRetry={onRetry} />
  if (!data) return null
  return (
    <>
      <FreshnessBadge freshness={freshness} />
      {data.length === 0 ? (
        <SectionCard>
          <EmptyNote>{t("noDocuments")}</EmptyNote>
        </SectionCard>
      ) : (
        data.map((d) => (
          <SectionCard key={d.id}>
            <Text style={[styles.name, { color: ui.text }]}>{d.filename}</Text>
            {d.file_type ? <Text style={[styles.meta, { color: ui.textMuted }]}>{d.file_type}</Text> : null}
            {d.created_at ? <Text style={[styles.meta, { color: ui.textMuted }]}>{formatDisplayDate(d.created_at, language)}</Text> : null}
          </SectionCard>
        ))
      )}
    </>
  )
}

function QuickAction({ label, icon, onPress }: { label: string; icon: IconName; onPress: () => void }) {
  const ui = useTheme()
  return (
    <TapPressable label={label} onPress={onPress} style={styles.quickAction}>
      <View style={[styles.quickIcon, { backgroundColor: ui.accentSurface }]}>
        <Icon name={icon} size={20} color={ui.accent} />
      </View>
      <Text style={[styles.quickLabel, { color: ui.text }]} numberOfLines={1}>
        {label}
      </Text>
    </TapPressable>
  )
}

function IdCardView({
  data,
  loading,
  error,
  onRetry,
  freshness,
}: {
  data: StudentIdCard | null
  loading: boolean
  error: string
  onRetry: () => void
  freshness: number | null
}) {
  const { t } = useI18n()
  const ui = useTheme()
  if (loading && !data) return <LoadingState />
  if (error && !data) return <ErrorState message={error} onRetry={onRetry} />
  if (!data) return null
  const klass = [data.class_name, data.section_name].filter(Boolean).join(" · ")
  return (
    <>
      <FreshnessBadge freshness={freshness} />
      <SectionCard>
        <Text style={[styles.name, { color: ui.text }]}>{data.student_name}</Text>
        <Text style={[styles.meta, { color: ui.textMuted }]}>{data.student_id}</Text>
        {klass ? <Text style={[styles.meta, { color: ui.textMuted }]}>{klass}</Text> : null}
        {data.school_name ? <Text style={[styles.meta, { color: ui.textSubtle }]}>{data.school_name}</Text> : null}
        <View style={styles.qrWrap}>
          <QRCode value={data.qr_payload} size={200} backgroundColor={ui.surface} />
        </View>
        <Text style={[styles.meta, { color: ui.textMuted }]}>{t("scanToMark")}</Text>
      </SectionCard>
      <SectionCard title={t("positivePoints")}>
        <DetailRow label={t("behaviour")} value={`${data.behavior.positive_count}`} />
      </SectionCard>
    </>
  )
}

function BehaviourView({
  data,
  loading,
  error,
  onRetry,
  freshness,
}: {
  data: { items: BehaviorRecord[] } | null
  loading: boolean
  error: string
  onRetry: () => void
  freshness: number | null
}) {
  const { t } = useI18n()
  const ui = useTheme()
  if (loading && !data) return <LoadingState />
  if (error && !data) return <ErrorState message={error} onRetry={onRetry} />
  if (!data) return null
  return (
    <>
      <FreshnessBadge freshness={freshness} />
      {data.items.length === 0 ? (
        <SectionCard>
          <EmptyNote>{t("behaviourEmpty")}</EmptyNote>
        </SectionCard>
      ) : (
        data.items.map((record) => (
          <SectionCard key={record.id}>
            <View style={styles.rowBetween}>
              <Text style={[styles.subject, { color: ui.text }]} numberOfLines={1}>
                {record.category}
              </Text>
              <Text style={[styles.score, { color: ui.text }]}>{record.points}</Text>
            </View>
            {record.note ? <Text style={[styles.meta, { color: ui.textMuted }]}>{record.note}</Text> : null}
          </SectionCard>
        ))
      )}
    </>
  )
}

function formatMoney(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—"
  return `${n.toLocaleString()} ETB`
}

const styles = StyleSheet.create({
  moreRow: { paddingVertical: space.md },
  moreLabel: { ...typeScale.label },
  quickRow: { flexDirection: "row", gap: space.sm },
  quickAction: { flex: 1, alignItems: "center", gap: space.xs, paddingVertical: space.xs },
  quickIcon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  quickLabel: { ...typeScale.caption, textAlign: "center" },
  name: { ...typeScale.bodyStrong, fontWeight: "800" },
  meta: { ...typeScale.caption, marginTop: space.hair },
  statRow: { flexDirection: "row", alignItems: "center", gap: space.md, marginTop: space.md },
  statCol: { flex: 1, gap: space.xs },
  scheduleRow: { flexDirection: "row", alignItems: "stretch", gap: space.md, marginTop: space.sm },
  scheduleTime: { ...typeScale.caption, width: 52, paddingTop: space.xs },
  scheduleCard: {
    flex: 1,
    borderRadius: radiusTokens.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: 4,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    gap: space.hair,
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: space.xs,
    gap: space.sm,
  },
  time: { ...typeScale.label, width: 48 },
  subject: { ...typeScale.label, fontWeight: "400", flex: 1 },
  room: { ...typeScale.caption },
  score: { ...typeScale.label },
  invoice: {
    paddingVertical: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: space.hair,
  },
  invoiceHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
  },
  paymentRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
    paddingVertical: space.xs,
  },
  paymentText: { flex: 1 },
  qrWrap: {
    alignItems: "center",
    paddingVertical: space.md,
  },
})
