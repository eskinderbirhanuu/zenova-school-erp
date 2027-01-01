import { useCallback, useState } from "react"
import { StyleSheet, Text, View } from "react-native"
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
import { PrimaryButton } from "../components/ui/button"
import { Icon, type IconName } from "../components/ui/icon"
import { TapPressable } from "../components/ui/pressable"
import { ProgressRing } from "../components/ui/progress-ring"
import { BottomSheet } from "../components/ui/bottom-sheet"
import { TabBar, type TabItem } from "../components/ui/tab-bar"
import { Hero } from "../components/ui/hero"
import { TextField } from "../components/ui/text-field"
import { useCachedResource } from "../hooks/useCachedResource"
import {
  fetchParentDashboard,
  fetchParentPaymentDashboard,
  fetchReceipts,
  makeParentPayment,
  type MakePaymentResult,
  type ParentChild,
  type ParentPaymentDashboard,
  type Receipt,
} from "../services/parent"
import PaymentSuccessScreen from "./PaymentSuccessScreen"
import ChatView from "../components/ChatView"
import ReportCardsView from "../components/ReportCardsView"
import { fetchBehaviorRecords, type BehaviorRecord } from "../services/spine"
import { useI18n } from "../i18n"
import { formatDisplayDate } from "../lib/ethiopian-date"
import type { SchoolTheme } from "../theme/colors"
import { radius as radiusTokens, space, type as typeScale } from "../theme/tokens"
import { SessionExpiredError } from "../services/api"
import { useTheme } from "../theme/theme"

interface ParentPortalProps {
  schoolUrl: string
  schoolName: string
  theme: SchoolTheme
  onBack: () => void
  onSessionExpired: () => void
  initialView?: PortalView
}

type PortalView = "dashboard" | "invoices" | "receipts" | "pay" | "behaviour" | "chat" | "reportCards"
type ParentTab = "dashboard" | "invoices" | "receipts" | "behaviour" | "chat" | "reportCards"

const DASHBOARD_CACHE = "zenova.cache.parent.dashboard"
const PAYMENTS_CACHE = "zenova.cache.parent.payments"
const RECEIPTS_CACHE = "zenova.cache.parent.receipts"
const BEHAVIOUR_CACHE = "zenova.cache.parent.behaviour"

export default function ParentPortal({ schoolUrl, schoolName, onBack, onSessionExpired, initialView }: ParentPortalProps) {
  const [view, setView] = useState<PortalView>(initialView ?? "dashboard")

  return (
    <ParentView
      schoolUrl={schoolUrl}
      schoolName={schoolName}
      view={view}
      setView={setView}
      onBack={onBack}
      onSessionExpired={onSessionExpired}
    />
  )
}

function ParentView({
  schoolUrl,
  schoolName,
  view,
  setView,
  onBack,
  onSessionExpired,
}: {
  schoolUrl: string
  schoolName: string
  view: PortalView
  setView: (v: PortalView) => void
  onBack: () => void
  onSessionExpired: () => void
}) {
  const { t, language } = useI18n()
  const ui = useTheme()
  const [moreOpen, setMoreOpen] = useState(false)

  const dash = useCachedResource(
    useCallback(() => fetchParentDashboard(schoolUrl), [schoolUrl]),
    DASHBOARD_CACHE,
  )
  const payments = useCachedResource(
    useCallback(() => fetchParentPaymentDashboard(schoolUrl), [schoolUrl]),
    PAYMENTS_CACHE,
  )
  const receipts = useCachedResource(
    useCallback(() => fetchReceipts(schoolUrl), [schoolUrl]),
    RECEIPTS_CACHE,
  )
  const behaviour = useCachedResource(
    useCallback(() => fetchBehaviorRecords(schoolUrl, 100), [schoolUrl]),
    BEHAVIOUR_CACHE,
  )

  if (dash.sessionExpired || payments.sessionExpired || receipts.sessionExpired || behaviour.sessionExpired) {
    onSessionExpired()
  }

  // The floating pill bar carries the four destinations the design shows; the
  // rest live behind "More" so nothing became unreachable.
  const barItems: TabItem[] = [
    { key: "dashboard", label: t("menuMyChildren"), icon: "home" },
    { key: "invoices", label: t("invoices"), icon: "wallet" },
    { key: "receipts", label: t("receipts"), icon: "id" },
    { key: "more", label: t("moreActions"), icon: "more" },
  ]
  const activeKey = view === "pay" ? "invoices" : view === "dashboard" || view === "invoices" || view === "receipts" ? view : "more"
  const moreDestinations: { value: PortalView; label: string }[] = [
    { value: "behaviour", label: t("behaviour") },
    { value: "chat", label: t("conversations") },
    { value: "reportCards", label: t("reportCards") },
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
          setView(key as ParentTab)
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

  if (view === "dashboard") {
    return (
      <PortalScreen title={t("menuMyChildren")} subtitle={schoolName} onBack={onBack} tabBar={tabBar}>
        {dash.loading && !dash.data ? <LoadingState /> : null}
        {dash.error && !dash.data ? <ErrorState message={dash.error} onRetry={dash.reload} /> : null}
        {dash.data ? (
          <>
            <FreshnessBadge freshness={dash.freshness} />
            {dash.data.children.length === 0 ? (
              <SectionCard>
                <EmptyNote>{t("noChildren")}</EmptyNote>
              </SectionCard>
            ) : (
              dash.data.children.map((child) => (
                <ChildCard
                  key={child.id}
                  child={child}
                  outstanding={payments.data?.children.find((c) => c.id === child.id)?.outstanding_balance ?? null}
                  onPay={() => setView("pay")}
                  onReceipts={() => setView("receipts")}
                  onHistory={() => setView("invoices")}
                />
              ))
            )}
          </>
        ) : null}
      </PortalScreen>
    )
  }

  if (view === "invoices") {
    return (
      <PortalScreen title={t("invoices")} subtitle={schoolName} onBack={() => setView("dashboard")} tabBar={tabBar}>
        <InvoicesView
          payments={payments.data}
          loading={payments.loading}
          error={payments.error}
          onRetry={payments.reload}
          freshness={payments.freshness}
          onPay={() => setView("pay")}
        />
      </PortalScreen>
    )
  }

  if (view === "behaviour") {
    return (
      <PortalScreen title={t("behaviour")} subtitle={schoolName} onBack={() => setView("dashboard")} tabBar={tabBar}>
        <ParentBehaviourView
          records={behaviour.data}
          loading={behaviour.loading}
          error={behaviour.error}
          onRetry={behaviour.reload}
          freshness={behaviour.freshness}
        />
      </PortalScreen>
    )
  }

  if (view === "reportCards") {
    return (
      <PortalScreen title={t("reportCards")} subtitle={schoolName} onBack={() => setView("dashboard")} tabBar={tabBar}>
        <ReportCardsView baseUrl={schoolUrl} />
      </PortalScreen>
    )
  }

  if (view === "chat") {
    return (
      <PortalScreen title={t("conversations")} subtitle={schoolName} onBack={() => setView("dashboard")} tabBar={tabBar}>
        <ChatView baseUrl={schoolUrl} />
      </PortalScreen>
    )
  }

  if (view === "pay") {
    return (
      <PortalScreen title={t("payNow")} subtitle={schoolName} onBack={() => setView("invoices")} tabBar={tabBar}>
        <PayFlow
          schoolUrl={schoolUrl}
          onDone={() => {
            payments.reload()
            receipts.reload()
            setView("invoices")
          }}
        />
      </PortalScreen>
    )
  }

  return (
    <PortalScreen title={t("receipts")} subtitle={schoolName} onBack={() => setView("dashboard")} tabBar={tabBar}>
      <ReceiptsView
        receipts={receipts.data}
        loading={receipts.loading}
        error={receipts.error}
        onRetry={receipts.reload}
        freshness={receipts.freshness}
      />
    </PortalScreen>
  )
}

function QuickAction({
  label,
  icon,
  onPress,
}: {
  label: string
  icon: IconName
  onPress: () => void
}) {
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

function ParentBehaviourView({
  records,
  loading,
  error,
  onRetry,
  freshness,
}: {
  records: { items: BehaviorRecord[] } | null
  loading: boolean
  error: string
  onRetry: () => void
  freshness: number | null
}) {
  const { t } = useI18n()
  const ui = useTheme()
  if (loading && !records) return <LoadingState />
  if (error && !records) return <ErrorState message={error} onRetry={onRetry} />
  if (!records) return null
  return (
    <>
      <FreshnessBadge freshness={freshness} />
      {records.items.length === 0 ? (
        <SectionCard>
          <EmptyNote>{t("behaviourEmpty")}</EmptyNote>
        </SectionCard>
      ) : (
        records.items.map((record) => (
          <SectionCard key={record.id} title={record.student_name}>
            <DetailRow label={t("behaviour")} value={`${record.category} · ${record.points}`} />
            {record.note ? <Text style={[styles.note, { color: ui.textMuted }]}>{record.note}</Text> : null}
          </SectionCard>
        ))
      )}
    </>
  )
}

function ChildCard({
  child,
  outstanding,
  onPay,
  onReceipts,
  onHistory,
}: {
  child: ParentChild
  outstanding: number | null
  onPay: () => void
  onReceipts: () => void
  onHistory: () => void
}) {
  const { t, language } = useI18n()
  const ui = useTheme()
  const average = child.grades.length
    ? Math.round(
        (child.grades.reduce((sum, g) => sum + (g.score ?? 0), 0) / child.grades.length) * 10,
      ) / 10
    : null
  return (
    <SectionCard>
      <Text style={[styles.childName, { color: ui.text }]}>{child.full_name}</Text>
      <Hero
        label={t("outstanding")}
        value={outstanding != null ? formatMoney(outstanding) : "—"}
        detail={`${child.class_name} • ${child.relationship}`}
        action={{ label: t("payNow"), icon: "wallet", onPress: onPay }}
      />
      <View style={styles.quickRow}>
        <QuickAction label={t("payNow")} icon="wallet" onPress={onPay} />
        <QuickAction label={t("receipts")} icon="id" onPress={onReceipts} />
        <QuickAction label={t("invoices")} icon="chart" onPress={onHistory} />
      </View>
      <View style={styles.statRow}>
        <ProgressRing
          percent={child.attendance_pct}
          label={`${child.attendance_pct}%`}
          caption={t("attendance")}
          accessibilityLabel={`${t("attendance")} ${child.attendance_pct}%`}
        />
        <View style={styles.statCol}>
          <StatTile label={t("average")} value={average != null ? `${average}` : "—"} />
          <StatTile label={t("gradesCount")} value={`${child.grades.length}`} />
        </View>
      </View>
      {child.grades.length > 0 ? (
        <View style={[styles.feesList, { borderTopColor: ui.divider }]}>
          {child.grades.slice(0, 3).map((grade, i) => (
            <DetailRow
              key={i}
              label={grade.subject}
              value={grade.grade ? `${grade.score ?? "—"} · ${grade.grade}` : `${grade.score ?? "—"}`}
            />
          ))}
        </View>
      ) : null}
      {child.fees.length > 0 ? (
        <View style={[styles.feesList, { borderTopColor: ui.divider }]}>
          {child.fees.slice(0, 3).map((fee, i) => (
            <DetailRow key={i} label={fee.label} value={formatMoney(Number(fee.amount))} />
          ))}
        </View>
      ) : (
        <EmptyNote>{t("noFees")}</EmptyNote>
      )}
    </SectionCard>
  )
}

function InvoicesView({
  payments,
  loading,
  error,
  onRetry,
  freshness,
  onPay,
}: {
  payments: ParentPaymentDashboard | null
  loading: boolean
  error: string
  onRetry: () => void
  freshness: number | null
  onPay: () => void
}) {
  const { t, language } = useI18n()
  const ui = useTheme()
  if (loading && !payments) return <LoadingState />
  if (error && !payments) return <ErrorState message={error} onRetry={onRetry} />
  if (!payments) return null
  return (
    <>
      <FreshnessBadge freshness={freshness} />
      <View style={styles.summaryRow}>
        <StatTile label={t("totalOutstanding")} value={formatMoney(payments.total_outstanding)} />
        <StatTile label={t("totalPaid")} value={formatMoney(payments.total_paid)} />
      </View>
      {payments.recent_invoices.length === 0 ? (
        <SectionCard>
          <EmptyNote>{t("noInvoices")}</EmptyNote>
        </SectionCard>
      ) : (
        payments.recent_invoices.map((inv) => (
          <SectionCard key={inv.id} title={inv.invoice_number}>
            <Text style={[styles.meta, { color: ui.textMuted }]}>{inv.student_name}</Text>
            <DetailRow label={t("balance")} value={formatMoney(inv.balance)} strong />
            <DetailRow label={t("status")} value={inv.status} />
            <PrimaryButton label={t("payNow")} onPress={onPay} style={styles.action} />
          </SectionCard>
        ))
      )}
    </>
  )
}

function ReceiptsView({
  receipts,
  loading,
  error,
  onRetry,
  freshness,
}: {
  receipts: Receipt[] | null
  loading: boolean
  error: string
  onRetry: () => void
  freshness: number | null
}) {
  const { t, language } = useI18n()
  const ui = useTheme()
  if (loading && !receipts) return <LoadingState />
  if (error && !receipts) return <ErrorState message={error} onRetry={onRetry} />
  if (!receipts) return null
  return (
    <>
      <FreshnessBadge freshness={freshness} />
      {receipts.length === 0 ? (
        <SectionCard>
          <EmptyNote>{t("noReceipts")}</EmptyNote>
        </SectionCard>
      ) : (
        receipts.map((r) => (
          <SectionCard key={r.id}>
            <DetailRow label={r.receipt_number} value={formatMoney(r.amount_paid)} strong />
            <DetailRow label={t("method")} value={r.payment_method} />
            <Text style={[styles.meta, { color: ui.textMuted }]}>{formatDisplayDate(r.payment_date, language)}</Text>
          </SectionCard>
        ))
      )}
    </>
  )
}

export function PayFlow({ schoolUrl, onDone }: { schoolUrl: string; theme?: SchoolTheme; onDone: () => void }) {
  const { t, language } = useI18n()
  const ui = useTheme()
  const [amount, setAmount] = useState("")
  const [invoiceId, setInvoiceId] = useState("")
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<MakePaymentResult | null>(null)
  const [error, setError] = useState("")

  const pay = useCallback(async () => {
    if (busy || !amount || !invoiceId) return
    setBusy(true)
    setError("")
    try {
      const paid = await makeParentPayment(schoolUrl, invoiceId, Number(amount))
      setResult(paid)
      setAmount("")
      setInvoiceId("")
    } catch (err) {
      if (err instanceof SessionExpiredError) {
        setError(t("sessionExpired"))
      } else {
        setError(err instanceof Error ? err.message : t("paymentFailed"))
      }
    } finally {
      setBusy(false)
    }
  }, [busy, amount, invoiceId, schoolUrl, t])

  if (result) return <PaymentSuccessScreen result={result} onDone={onDone} />

  return (
    <SectionCard>
      <TextField
        label={t("invoiceId")}
        value={invoiceId}
        onChangeText={setInvoiceId}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <TextField label={t("amount")} value={amount} onChangeText={setAmount} keyboardType="numeric" />
      {error ? (
        <Text role="alert" style={[styles.error, { color: ui.danger }]}>
          {error}
        </Text>
      ) : null}
      {amount ? (
        <View style={styles.dueRow}>
          <Text style={[styles.dueLabel, { color: ui.textMuted }]}>{t("totalOutstanding")}</Text>
          <Text style={[styles.figure, { color: ui.text }]} numberOfLines={1} adjustsFontSizeToFit>
            {formatMoney(Number(amount) || 0)}
          </Text>
        </View>
      ) : null}
      <PrimaryButton
        label={busy ? t("paying") : t("payNow")}
        accessibilityLabel={t("payNow")}
        onPress={pay}
        disabled={busy || !amount || !invoiceId}
        loading={busy}
        style={styles.action}
      />
    </SectionCard>
  )
}

function formatMoney(n: number): string {
  return `${n.toLocaleString()} ETB`
}

const styles = StyleSheet.create({
  moreRow: { paddingVertical: space.md },
  moreLabel: { ...typeScale.label },
  statCol: { flex: 1, gap: space.xs },
  quickRow: { flexDirection: "row", gap: space.sm, marginTop: space.md },
  quickAction: { flex: 1, alignItems: "center", gap: space.xs, paddingVertical: space.xs },
  quickIcon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  quickLabel: { ...typeScale.caption, textAlign: "center" },
  note: { ...typeScale.caption, marginTop: space.xs },
  action: { marginTop: space.md },
  childName: { ...typeScale.bodyStrong, fontWeight: "800" },
  meta: { ...typeScale.caption, marginTop: space.hair },
  statRow: { flexDirection: "row", gap: space.sm, marginTop: space.md },
  feesList: {
    marginTop: space.md,
    paddingTop: space.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  summaryRow: { flexDirection: "row", gap: space.sm, marginBottom: space.md },
  dueRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
    marginTop: space.md,
  },
  dueLabel: { ...typeScale.label },
  figure: { ...typeScale.figure },
  error: { ...typeScale.caption, marginTop: space.xs },
  // Keep the shared theme radius referenced so the imported token stays live.
  input: { borderRadius: radiusTokens.md },
})
