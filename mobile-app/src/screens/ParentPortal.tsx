import { useCallback, useMemo, useState } from "react"
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native"
import PortalScreen, { LoadingState, ErrorState, FreshnessBadge, SectionCard } from "../components/PortalScreen"
import TodayPeriodsCard, { NextPeriodBanner } from "../components/TodayPeriodsCard"
import { useCachedResource } from "../hooks/useCachedResource"
import {
  fetchParentDashboard,
  fetchParentPaymentDashboard,
  fetchReceipts,
  makeParentPayment,
  type ParentChild,
  type ParentDashboard,
  type ParentPaymentDashboard,
  type Receipt,
} from "../services/parent"
import { fetchChatMessages, fetchChatThreads, sendChatMessage, type ChatMessageItem } from "../services/chat"
import { useI18n } from "../i18n"
import { colors, type SchoolTheme } from "../theme/colors"
import { SessionExpiredError } from "../services/api"

interface ParentPortalProps {
  schoolUrl: string
  schoolName: string
  theme: SchoolTheme
  onBack: () => void
  onSessionExpired: () => void
  initialView?: PortalView
}

type PortalView = "dashboard" | "invoices" | "receipts" | "pay" | "chat"

const DASHBOARD_CACHE = "zenova.cache.parent.dashboard"
const PAYMENTS_CACHE = "zenova.cache.parent.payments"
const RECEIPTS_CACHE = "zenova.cache.parent.receipts"

export default function ParentPortal({ schoolUrl, schoolName, theme, onBack, onSessionExpired, initialView }: ParentPortalProps) {
  const [view, setView] = useState<PortalView>(initialView ?? "dashboard")

  return (
    <ParentView
      schoolUrl={schoolUrl}
      schoolName={schoolName}
      theme={theme}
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
  theme,
  view,
  setView,
  onBack,
  onSessionExpired,
}: {
  schoolUrl: string
  schoolName: string
  theme: SchoolTheme
  view: PortalView
  setView: (v: PortalView) => void
  onBack: () => void
  onSessionExpired: () => void
}) {
  const { t } = useI18n()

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

  if (dash.sessionExpired || payments.sessionExpired || receipts.sessionExpired) {
    onSessionExpired()
  }

  if (view === "chat") {
    return (
      <ChatView
        schoolUrl={schoolUrl}
        schoolName={schoolName}
        theme={theme}
        onBack={() => setView("dashboard")}
        onSessionExpired={onSessionExpired}
      />
    )
  }

  if (view === "dashboard") {
    return (
      <PortalScreen theme={theme} title={t("parentHome")} subtitle={schoolName} onBack={onBack}>
        <View style={styles.tabs}>
          <Tab active label={t("parentHome")} onPress={() => setView("dashboard")} />
          <Tab label={t("invoices")} onPress={() => setView("invoices")} />
          <Tab label={t("receipts")} onPress={() => setView("receipts")} />
        </View>
        {dash.loading && !dash.data ? <LoadingState /> : null}
        {dash.error && !dash.data ? <ErrorState message={dash.error} onRetry={dash.reload} /> : null}
        {dash.data ? (
          <ParentHome
            data={dash.data}
            payments={payments.data}
            freshness={dash.freshness}
            onPay={() => setView("pay")}
            onOpenChat={() => setView("chat")}
          />
        ) : null}
      </PortalScreen>
    )
  }

  if (view === "invoices") {
    return (
      <PortalScreen theme={theme} title={t("invoices")} subtitle={schoolName} onBack={() => setView("dashboard")}>
        <View style={styles.tabs}>
          <Tab label={t("parentHome")} onPress={() => setView("dashboard")} />
          <Tab active label={t("invoices")} onPress={() => setView("invoices")} />
          <Tab label={t("receipts")} onPress={() => setView("receipts")} />
        </View>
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

  if (view === "pay") {
    return (
      <PortalScreen theme={theme} title={t("payNow")} subtitle={schoolName} onBack={() => setView("invoices")}>
        <PayFlow
          schoolUrl={schoolUrl}
          theme={theme}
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
    <PortalScreen theme={theme} title={t("receipts")} subtitle={schoolName} onBack={() => setView("dashboard")}>
      <View style={styles.tabs}>
        <Tab label={t("parentHome")} onPress={() => setView("dashboard")} />
        <Tab label={t("invoices")} onPress={() => setView("invoices")} />
        <Tab active label={t("receipts")} onPress={() => setView("receipts")} />
      </View>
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

/**
 * የወላጅ መነሻ — the parent home screen.
 *
 * Order of the cards follows the parent's real questions:
 *   1. ልጄ አሁን ምን እየተማር ነው?   → today's periods 1..7
 *   2. ልጄ ገብቷል?              → attendance + behaviour
 *   3. ውጤቱ እንዴት ነው?        → rank / report card
 *   4. ስሌታ ማለት ካለበት?        → ATM balance + unpaid debt
 *   5. መምህሩ ምን ሲል?          → notes + chat
 */
function ParentHome({
  data,
  payments,
  freshness,
  onPay,
  onOpenChat,
}: {
  data: ParentDashboard
  payments: ParentPaymentDashboard | null
  freshness: number | null
  onPay: () => void
  onOpenChat: () => void
}) {
  const { t } = useI18n()
  const [activeChildId, setActiveChildId] = useState<string | null>(data.children[0]?.id ?? null)

  const activeChild = useMemo(
    () => data.children.find((c) => c.id === activeChildId) ?? data.children[0] ?? null,
    [data.children, activeChildId],
  )

  if (data.children.length === 0) {
    return (
      <>
        <FreshnessBadge freshness={freshness} />
        <SectionCard>
          <Text style={styles.empty}>{t("noChildren")}</Text>
        </SectionCard>
      </>
    )
  }

  const outstanding = payments?.children.find((c) => c.id === activeChild?.id)?.outstanding_balance ?? null
  const summary = activeChild?.period_summary
  const notes = data.notes ?? []
  const threads = data.threads ?? []
  const calendar = data.calendar ?? []

  return (
    <>
      <FreshnessBadge freshness={freshness} />

      {/* child switcher */}
      {data.children.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.switcher}>
          {data.children.map((child) => (
            <Pressable
              key={child.id}
              onPress={() => setActiveChildId(child.id)}
              style={[styles.switchChip, child.id === activeChild?.id && styles.switchChipActive]}
            >
              <Text style={[styles.switchText, child.id === activeChild?.id && styles.switchTextActive]}>
                {child.full_name}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      {activeChild ? (
        <>
          {/* identity + teacher */}
          <SectionCard>
            <Text style={styles.childName}>{activeChild.full_name}</Text>
            <Text style={styles.childMeta}>
              {activeChild.class_name}
              {activeChild.homeroom_teacher ? ` • ${t("homeroomTeacher")}: ${activeChild.homeroom_teacher}` : ""}
            </Text>
            <View style={styles.statRow}>
              <Stat label={t("attendance")} value={`${activeChild.attendance_pct}%`} />
              <Stat
                label={t("rank")}
                value={activeChild.rank?.rank ? `${activeChild.rank.rank}/${activeChild.rank.class_size}` : "—"}
              />
              <Stat
                label={t("walletBalance")}
                value={formatMoney(activeChild.wallet_balance ?? 0)}
              />
            </View>
          </SectionCard>

          {/* የዛሬ 1–7 ክፍሎች */}
          <NextPeriodBanner
            currentPeriod={summary?.current_period ?? null}
            currentSubject={summary?.current_subject ?? null}
            nextPeriod={summary?.next_period ?? null}
            nextSubject={summary?.next_subject ?? null}
            nextStartTime={summary?.next_start_time ?? null}
          />
          <TodayPeriodsCard periods={activeChild.today_periods ?? []} title={t("todaysPeriods")} />

          {/* የውጤት ካርድ */}
          <SectionCard title={t("reportCard")}>
            {activeChild.rank?.rank ? (
              <View style={styles.statRow}>
                <Stat label={t("rank")} value={`${activeChild.rank.rank}`} />
                <Stat label={t("classSize")} value={`${activeChild.rank.class_size}`} />
                <Stat label={t("average")} value={`${activeChild.rank.average}`} />
              </View>
            ) : (
              <Text style={styles.empty}>{t("noResultsYet")}</Text>
            )}
          </SectionCard>

          {/* ባህል + ገንዘብ */}
          <SectionCard title={t("behaviorAndFees")}>
            <View style={styles.feeRow}>
              <Text style={styles.feeLabel}>{t("behaviorPoints")}</Text>
              <Text style={styles.feeAmount}>{activeChild.behavior?.total_points ?? 0}</Text>
            </View>
            <View style={styles.feeRow}>
              <Text style={styles.feeLabel}>{t("outstanding")}</Text>
              <Text style={styles.feeAmount}>
                {outstanding != null ? formatMoney(outstanding) : "—"}
              </Text>
            </View>
            <View style={styles.feeRow}>
              <Text style={styles.feeLabel}>{t("walletBalance")}</Text>
              <Text style={styles.feeAmount}>{formatMoney(activeChild.wallet_balance ?? 0)}</Text>
            </View>
            <Pressable onPress={onPay} style={({ pressed }) => [styles.payButton, pressed && styles.dim]}>
              <Text style={styles.payButtonText}>{t("payNow")}</Text>
            </Pressable>
          </SectionCard>

          {/* የቤተመጻሕፍት ዕድል */}
          {(activeChild.library?.items?.length ?? 0) > 0 ? (
            <SectionCard title={t("borrowedBooks")}>
              {activeChild.library?.items?.slice(0, 4).map((book) => (
                <View key={book.id} style={styles.feeRow}>
                  <Text style={styles.feeLabel} numberOfLines={1}>
                    {book.title}
                  </Text>
                  <Text style={styles.feeAmount}>
                    {book.status === "returned" ? t("returned") : book.due_date}
                  </Text>
                </View>
              ))}
              {activeChild.library && activeChild.library.total_fine > 0 ? (
                <View style={styles.feeRow}>
                  <Text style={styles.feeLabel}>{t("libraryFine")}</Text>
                  <Text style={styles.feeAmount}>{formatMoney(activeChild.library.total_fine)}</Text>
                </View>
              ) : null}
            </SectionCard>
          ) : null}

          {/* የመምህር ሰላም */}
          {notes.length > 0 ? (
            <SectionCard title={t("teacherNotes")}>
              {notes.slice(0, 4).map((note) => (
                <View key={note.id} style={styles.noteRow}>
                  <Text style={styles.noteBody}>{note.body}</Text>
                  <Text style={styles.childMeta}>{note.created_at?.slice(0, 10)}</Text>
                </View>
              ))}
            </SectionCard>
          ) : null}

          {/* መልዕክቶች ከመምህር */}
          <SectionCard title={t("messages")}>
            {threads.length === 0 ? (
              <Text style={styles.empty}>{t("noMessages")}</Text>
            ) : (
              threads.slice(0, 4).map((thread) => (
                <Pressable key={thread.id} onPress={onOpenChat} style={styles.threadRow}>
                  <Text style={styles.threadSubject} numberOfLines={1}>
                    {thread.subject || t("messages")}
                  </Text>
                  <Text style={styles.childMeta} numberOfLines={1}>
                    {thread.last_message_preview ?? t("noMessages")}
                  </Text>
                </Pressable>
              ))
            )}
            <Pressable onPress={onOpenChat} style={({ pressed }) => [styles.payButton, pressed && styles.dim]}>
              <Text style={styles.payButtonText}>{t("openChat")}</Text>
            </Pressable>
          </SectionCard>

          {/* የትምህርት ቤት የቀን መቁጠሪያ */}
          {calendar.length > 0 ? (
            <SectionCard title={t("schoolCalendar")}>
              {calendar.slice(0, 4).map((event) => (
                <View key={event.id} style={styles.feeRow}>
                  <Text style={styles.feeLabel} numberOfLines={1}>
                    {event.title}
                  </Text>
                  <Text style={styles.childMeta}>{event.event_date?.slice(0, 10)}</Text>
                </View>
              ))}
            </SectionCard>
          ) : null}
        </>
      ) : null}
    </>
  )
}

/** የመልዕክት ገጽ — the conversation list + the active thread. */
function ChatView({
  schoolUrl,
  schoolName,
  theme,
  onBack,
  onSessionExpired,
}: {
  schoolUrl: string
  schoolName: string
  theme: SchoolTheme
  onBack: () => void
  onSessionExpired: () => void
}) {
  const { t } = useI18n()
  const [threadId, setThreadId] = useState<string | null>(null)
  const [text, setText] = useState("")
  const [sending, setSending] = useState(false)

  const threads = useCachedResource(
    useCallback(() => fetchChatThreads(schoolUrl), [schoolUrl]),
    "zenova.cache.parent.threads",
  )
  const messages = useCachedResource<ChatMessageItem[]>(
    useCallback(
      () => (threadId ? fetchChatMessages(schoolUrl, threadId) : Promise.resolve<ChatMessageItem[]>([])),
      [schoolUrl, threadId],
    ),
    `zenova.cache.parent.messages.${threadId ?? "none"}`,
  )

  if (threads.sessionExpired || messages.sessionExpired) onSessionExpired()

  const send = useCallback(async () => {
    if (!threadId || !text.trim() || sending) return
    setSending(true)
    try {
      await sendChatMessage(schoolUrl, threadId, text.trim())
      setText("")
      messages.reload()
    } catch (err) {
      if (err instanceof SessionExpiredError) onSessionExpired()
    } finally {
      setSending(false)
    }
  }, [threadId, text, sending, schoolUrl, messages, onSessionExpired])

  return (
    <PortalScreen theme={theme} title={t("messages")} subtitle={schoolName} onBack={onBack}>
      {threads.loading && !threads.data ? <LoadingState /> : null}
      {threads.error && !threads.data ? <ErrorState message={threads.error} onRetry={threads.reload} /> : null}
      {threads.data && threads.data.length === 0 ? (
        <SectionCard>
          <Text style={styles.empty}>{t("noMessages")}</Text>
        </SectionCard>
      ) : null}

      {threads.data?.map((thread) => (
        <Pressable
          key={thread.id}
          onPress={() => setThreadId(thread.id)}
          style={[styles.threadCard, thread.id === threadId && styles.threadCardActive]}
        >
          <Text style={styles.threadSubject} numberOfLines={1}>
            {thread.subject || t("messages")}
          </Text>
          <Text style={styles.childMeta} numberOfLines={1}>
            {thread.last_message_preview ?? t("noMessages")}
          </Text>
        </Pressable>
      ))}

      {threadId ? (
        <SectionCard title={t("messages")}>
          {messages.data && messages.data.length > 0 ? (
            messages.data.map((message: ChatMessageItem) => (
              <View key={message.id} style={styles.messageRow}>
                <Text style={styles.messageBody}>{message.body}</Text>
                <Text style={styles.childMeta}>
                  {message.sender_role ?? ""} • {message.created_at?.slice(0, 16).replace("T", " ")}
                </Text>
              </View>
            ))
          ) : (
            <Text style={styles.empty}>{t("noMessages")}</Text>
          )}
          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              value={text}
              onChangeText={setText}
              placeholder={t("writeMessage")}
              placeholderTextColor={colors.textSecondary}
            />
          </View>
          <Pressable
            onPress={send}
            disabled={sending || !text.trim()}
            style={({ pressed }) => [
              styles.payButton,
              { backgroundColor: theme.primary },
              (sending || !text.trim() || pressed) && styles.dim,
            ]}
          >
            <Text style={styles.payButtonText}>{t("send")}</Text>
          </Pressable>
        </SectionCard>
      ) : null}
    </PortalScreen>
  )
}

function Tab({ active, label, onPress }: { active?: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.tab, active && styles.tabActive]}>
      <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
    </Pressable>
  )
}

function ChildCard({
  child,
  outstanding,
  onPay,
}: {
  child: ParentChild
  outstanding: number | null
  onPay: () => void
}) {
  const { t } = useI18n()
  return (
    <SectionCard>
      <Text style={styles.childName}>{child.full_name}</Text>
      <Text style={styles.childMeta}>
        {child.class_name} • {child.relationship}
      </Text>
      <View style={styles.statRow}>
        <Stat label={t("attendance")} value={`${child.attendance_pct}%`} />
        <Stat label={t("gradesCount")} value={`${child.grades.length}`} />
        <Stat
          label={t("outstanding")}
          value={outstanding != null ? formatMoney(outstanding) : "—"}
        />
      </View>
      {child.fees.length > 0 ? (
        <View style={styles.feesList}>
          {child.fees.slice(0, 3).map((fee, i) => (
            <View key={i} style={styles.feeRow}>
              <Text style={styles.feeLabel} numberOfLines={1}>
                {fee.label}
              </Text>
              <Text style={styles.feeAmount}>{formatMoney(Number(fee.amount))}</Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.empty}>{t("noFees")}</Text>
      )}
      <Pressable onPress={onPay} style={({ pressed }) => [styles.payButton, pressed && styles.dim]}>
        <Text style={styles.payButtonText}>{t("payNow")}</Text>
      </Pressable>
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
  const { t } = useI18n()
  if (loading && !payments) return <LoadingState />
  if (error && !payments) return <ErrorState message={error} onRetry={onRetry} />
  if (!payments) return null
  return (
    <>
      <FreshnessBadge freshness={freshness} />
      <View style={styles.summaryRow}>
        <SummaryBox label={t("totalOutstanding")} value={formatMoney(payments.total_outstanding)} />
        <SummaryBox label={t("totalPaid")} value={formatMoney(payments.total_paid)} />
      </View>
      {payments.recent_invoices.length === 0 ? (
        <SectionCard>
          <Text style={styles.empty}>{t("noInvoices")}</Text>
        </SectionCard>
      ) : (
        payments.recent_invoices.map((inv) => (
          <SectionCard key={inv.id} title={inv.invoice_number}>
            <Text style={styles.childMeta}>{inv.student_name}</Text>
            <View style={styles.feeRow}>
              <Text style={styles.feeLabel}>{t("balance")}</Text>
              <Text style={styles.feeAmount}>{formatMoney(inv.balance)}</Text>
            </View>
            <View style={styles.feeRow}>
              <Text style={styles.feeLabel}>{t("status")}</Text>
              <Text style={styles.statusText}>{inv.status}</Text>
            </View>
            <Pressable onPress={onPay} style={({ pressed }) => [styles.payButton, pressed && styles.dim]}>
              <Text style={styles.payButtonText}>{t("payNow")}</Text>
            </Pressable>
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
  const { t } = useI18n()
  if (loading && !receipts) return <LoadingState />
  if (error && !receipts) return <ErrorState message={error} onRetry={onRetry} />
  if (!receipts) return null
  return (
    <>
      <FreshnessBadge freshness={freshness} />
      {receipts.length === 0 ? (
        <SectionCard>
          <Text style={styles.empty}>{t("noReceipts")}</Text>
        </SectionCard>
      ) : (
        receipts.map((r) => (
          <SectionCard key={r.id}>
            <View style={styles.feeRow}>
              <Text style={styles.feeLabel}>{r.receipt_number}</Text>
              <Text style={styles.feeAmount}>{formatMoney(r.amount_paid)}</Text>
            </View>
            <View style={styles.feeRow}>
              <Text style={styles.feeLabel}>{t("method")}</Text>
              <Text style={styles.childMeta}>{r.payment_method}</Text>
            </View>
            <Text style={styles.childMeta}>{r.payment_date?.slice(0, 10)}</Text>
          </SectionCard>
        ))
      )}
    </>
  )
}

export function PayFlow({ schoolUrl, theme, onDone }: { schoolUrl: string; theme: SchoolTheme; onDone: () => void }) {
  const { t } = useI18n()
  const [amount, setAmount] = useState("")
  const [invoiceId, setInvoiceId] = useState("")
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")

  const pay = useCallback(async () => {
    if (busy || !amount || !invoiceId) return
    setBusy(true)
    setError("")
    setMessage("")
    try {
      await makeParentPayment(schoolUrl, invoiceId, Number(amount))
      setMessage(t("paymentSuccess"))
      setAmount("")
      setInvoiceId("")
      setTimeout(onDone, 1500)
    } catch (err) {
      if (err instanceof SessionExpiredError) {
        setError(t("sessionExpired"))
      } else {
        setError(err instanceof Error ? err.message : t("paymentFailed"))
      }
    } finally {
      setBusy(false)
    }
  }, [busy, amount, invoiceId, schoolUrl, onDone, t])

  return (
    <SectionCard title={t("payNow")}>
      <TextInputField label={t("invoiceId")} value={invoiceId} onChangeText={setInvoiceId} />
      <TextInputField label={t("amount")} value={amount} onChangeText={setAmount} keyboardType="numeric" />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {message ? <Text style={styles.success}>{message}</Text> : null}
      <Pressable
        onPress={pay}
        disabled={busy || !amount || !invoiceId}
        style={({ pressed }) => [styles.payButton, { backgroundColor: theme.primary }, (busy || !amount || !invoiceId || pressed) && styles.dim]}
      >
        <Text style={styles.payButtonText}>{busy ? t("paying") : t("payNow")}</Text>
      </Pressable>
    </SectionCard>
  )
}

function TextInputField({
  label,
  value,
  onChangeText,
  keyboardType,
}: {
  label: string
  value: string
  onChangeText: (v: string) => void
  keyboardType?: "numeric"
}) {
  return (
    <View style={styles.inputRow}>
      <Text style={styles.inputLabel}>{label}</Text>
      <TextInputStyled value={value} onChangeText={onChangeText} keyboardType={keyboardType} />
    </View>
  )
}

function TextInputStyled({
  value,
  onChangeText,
  keyboardType,
}: {
  value: string
  onChangeText: (v: string) => void
  keyboardType?: "numeric"
}) {
  return (
    <TextInput
      style={styles.input}
      value={value}
      onChangeText={onChangeText}
      keyboardType={keyboardType ?? "default"}
      placeholderTextColor={colors.textSecondary}
      autoCapitalize="none"
      autoCorrect={false}
    />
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

function SummaryBox({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.summaryBox}>
      <Text style={styles.summaryValue}>{value}</Text>
      <Text style={styles.summaryLabel}>{label}</Text>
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
  switcher: { marginBottom: 12 },
  switchChip: {
    backgroundColor: "rgba(255,255,255,0.18)",
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    marginRight: 8,
  },
  switchChipActive: { backgroundColor: "rgba(255,255,255,0.95)" },
  switchText: { fontSize: 13, fontWeight: "700", color: "#fff" },
  switchTextActive: { color: colors.textPrimary },
  childName: { fontSize: 16, fontWeight: "800", color: colors.textPrimary },
  childMeta: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  statRow: { flexDirection: "row", marginTop: 10, gap: 8 },
  stat: { flex: 1, backgroundColor: "#F3F4F6", borderRadius: 10, padding: 8, alignItems: "center" },
  statValue: { fontSize: 15, fontWeight: "800", color: colors.textPrimary },
  statLabel: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  feesList: { marginTop: 10, gap: 6 },
  feeRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginVertical: 2 },
  feeLabel: { fontSize: 13, color: colors.textPrimary, flex: 1 },
  feeAmount: { fontSize: 13, fontWeight: "700", color: colors.textPrimary },
  noteRow: { marginBottom: 8 },
  noteBody: { fontSize: 13, color: colors.textPrimary },
  threadRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  threadCard: {
    backgroundColor: "rgba(255,255,255,0.96)",
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  threadCardActive: { backgroundColor: "rgba(255,255,255,1)", borderWidth: 1, borderColor: colors.primary },
  threadSubject: { fontSize: 14, fontWeight: "700", color: colors.textPrimary },
  messageRow: { marginBottom: 10 },
  messageBody: { fontSize: 14, color: colors.textPrimary },
  empty: { fontSize: 13, color: colors.textSecondary, paddingVertical: 6 },
  payButton: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: "center",
    marginTop: 12,
  },
  payButtonText: { color: "#fff", fontSize: 14, fontWeight: "700" },
  dim: { opacity: 0.6 },
  summaryRow: { flexDirection: "row", gap: 10, marginBottom: 12 },
  summaryBox: { flex: 1, backgroundColor: "rgba(255,255,255,0.96)", borderRadius: 14, padding: 14 },
  summaryValue: { fontSize: 18, fontWeight: "800", color: colors.textPrimary },
  summaryLabel: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  statusText: { fontSize: 13, fontWeight: "700", color: colors.warning, textTransform: "capitalize" },
  inputRow: { marginBottom: 10 },
  inputLabel: { fontSize: 12, fontWeight: "600", color: colors.textSecondary, marginBottom: 4 },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    color: colors.textPrimary,
  },
  error: { color: colors.error, fontSize: 13, marginTop: 6 },
  success: { color: colors.success, fontSize: 13, marginTop: 6, fontWeight: "700" },
})
