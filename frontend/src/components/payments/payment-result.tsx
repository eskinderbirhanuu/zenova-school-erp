"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import {
  ArrowLeft,
  BadgeCheck,
  Clock,
  Receipt,
  RefreshCw,
  SearchX,
  XCircle,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { InlineSpinner } from "@/components/ui/loading-state"
import { Skeleton } from "@/components/ui/skeleton"
import { StatusBadge } from "@/components/ui/status-badge"
import { formatCurrency } from "@/lib/currency"
import { pick, useLang } from "@/lib/i18n"
import { usePaymentSession } from "@/hooks/queries"

/**
 * Payment result — the screen a parent lands on when the gateway sends them
 * back to /parent/payment/success or /parent/payment/failed.
 *
 * Both routes render this component, and the *session status* decides what is
 * shown — never the URL. A parent who hits the success URL after a declined
 * payment, or the failed URL after a successful one, sees the truth, with a
 * line explaining that they were redirected somewhere unexpected.
 */

const COPY = {
  en: {
    backToPayments: "Back to payments",
    noSessionTitle: "No payment session provided",
    noSessionDesc: "This page is the return point from the payment provider. Open your payments to see their current status.",
    checking: "Checking your payment…",
    notFoundTitle: "We couldn't find that payment",
    notFoundDesc: "The session may have expired, or it belongs to a different account. Nothing was deducted by this page — check your payments for the latest status.",
    checkFailedTitle: "We couldn't check your payment",
    checkFailedMsg: "The server didn't answer. Your payment may still have gone through — check your payments before trying again.",
    paidHeading: "Payment successful",
    failedHeading: "Payment failed",
    awaitingHeading: "Confirming your payment",
    paidBody: "Your payment has been received. A receipt has been issued for this transaction.",
    failedBody: "The payment was not completed, so nothing has been charged to your account.",
    awaitingBody: "Your payment provider hasn't confirmed the transaction yet. This usually takes under a minute — you can safely leave this page, the receipt appears in your payments once it settles.",
    redirectedLead: "You were sent to the {page} page, but the payment provider reports this session as",
    redirectedTail: "— the details below are the recorded result.",
    successPage: "success",
    failurePage: "failure",
    paymentDetails: "Payment details",
    session: "Session",
    student: "Student",
    invoice: "Invoice",
    amountPaid: "Amount paid",
    amount: "Amount",
    method: "Method",
    receipt: "Receipt",
    started: "Started",
    checkAgain: "Check again",
    viewReceipt: "View receipt",
    retry: "Try again",
    waitingLabel: "Waiting for confirmation",
    awaitingSuffix: "waiting for the provider to confirm…",
    problemPrefix: "Problem with this payment? Contact",
    problemSuffix: "with the session reference above.",
  },
  am: {
    backToPayments: "ወደ ክፍያዎች ተመለስ",
    noSessionTitle: "የክፍያ ክፍለ ጊዜ አልተሰጠም",
    noSessionDesc: "ይህ ገጽ ከክፍያ አቅራቢው የሚመለሱበት ቦታ ነው። የአሁኑን ሁኔታ ለማየት ክፍያዎችዎን ይክፈቱ።",
    checking: "ክፍያዎን በመፈተሽ ላይ…",
    notFoundTitle: "ያንን ክፍያ ማግኘት አልቻልንም",
    notFoundDesc: "ክፍለ ጊዜው ጊዜው አልፎበት ሊሆን ይችላል፣ ወይም የተለየ መለያ ነው። በዚህ ገጽ ምንም አልተቀነሰም — የቅርብ ጊዜውን ሁኔታ ለማየት ክፍያዎችዎን ይመልከቱ።",
    checkFailedTitle: "ክፍያዎን መፈተሽ አልቻልንም",
    checkFailedMsg: "አገልጋዩ ምላሽ አልሰጠም። ክፍያዎ አሁንም ሊሳካ ይችላል — እንደገና ከመሞከርዎ በፊት ክፍያዎችዎን ይመልከቱ።",
    paidHeading: "ክፍያ ተሳክቷል",
    failedHeading: "ክፍያ አልተሳካም",
    awaitingHeading: "ክፍያዎን በማረጋገጥ ላይ",
    paidBody: "ክፍያዎ ተቀብሏል። ለዚህ ግብይት ደረሰኝ ተሰጥቷል።",
    failedBody: "ክፍያው አልተጠናቀቀም፣ ስለዚህ በመለያዎ ላይ ምንም አልተጠየቀም።",
    awaitingBody: "የክፍያ አቅራቢዎ ግብይቱን እስካሁን አላረጋገጠም። ይህ አብዛኛውን ጊዜ ከአንድ ደቂቃ በታች ይወስዳል — ከዚህ ገጽ በአስተማማኝ ሁኔታ መውጣት ይችላሉ፣ ክፍያው ከተረጋገጠ በኋላ ደረሰኙ በክፍያዎችዎ ውስጥ ይታያል።",
    redirectedLead: "ወደ {page} ገጽ ተላኩበት፣ ነገር ግን የክፍያ አቅራቢው ይህን ክፍለ ጊዜ እንደ",
    redirectedTail: "ሪፖርት ያደርጋል — ከታች ያሉት ዝርዝሮች የተመዘገበው ውጤት ናቸው።",
    successPage: "ስኬት",
    failurePage: "ውድቀት",
    paymentDetails: "የክፍያ ዝርዝሮች",
    session: "ክፍለ ጊዜ",
    student: "ተማሪ",
    invoice: "ደረሰኝ ጥያቄ",
    amountPaid: "የተከፈለ መጠን",
    amount: "መጠን",
    method: "ዘዴ",
    receipt: "ደረሰኝ",
    started: "የተጀመረው",
    checkAgain: "እንደገና ፈትሽ",
    viewReceipt: "ደረሰኝ ይመልከቱ",
    retry: "እንደገና ይሞክሩ",
    waitingLabel: "ማረጋገጫ በመጠበቅ ላይ",
    awaitingSuffix: "አቅራቢው እስኪያረጋግጥ በመጠበቅ ላይ…",
    problemPrefix: "በዚህ ክፍያ ላይ ችግር አለ? ከላይ ያለውን የክፍለ ጊዜ ማጣቀሻ በመጠቀም",
    problemSuffix: "ን ያግኙ።",
  },
  om: {
    backToPayments: "Gara kaffaltiitti deebi'i",
    noSessionTitle: "Seeshinii kaffaltii hin kennamne",
    noSessionDesc: "Fuulli kun iddoo deebii dhiyeessaa kaffaltiiti. Haala ammaa ilaaluuf kaffaltii kee bani.",
    checking: "Kaffaltii kee ilaalaa jira…",
    notFoundTitle: "Kaffaltii sana argachuu hin dandeenye",
    notFoundDesc: "Seeshiniin yeroo darbeera, yookaan akkaawuntii biraatiif ta'uu danda'a. Fuula kanaan homaa hin hir'ifne — haala haaraa ilaaluuf kaffaltii kee ilaali.",
    checkFailedTitle: "Kaffaltii kee ilaaluu hin dandeenye",
    checkFailedMsg: "Seerari deebii hin kennine. Kaffaltiin kee ammumaas raawwatameera ta'uu danda'a — irra deebi'ii yaaluu kee dura kaffaltii kee ilaali.",
    paidHeading: "Kaffaltiin milkaa'eera",
    failedHeading: "Kaffaltiin hin milkoofne",
    awaitingHeading: "Kaffaltii kee mirkaneessaa jira",
    paidBody: "Kaffaltiin kee fudhatameera. Daldalaa kanaaf nagaheen ba'eera.",
    failedBody: "Kaffaltiin hin xumuramne, kanaaf akkaawuntii kee irraa homaa hin fudhatamne.",
    awaitingBody: "Dhiyeessaan kaffaltii kee daldala kana ammaaf hin mirkaneessine. Yeroo baay'ee daqiiqaa tokkoo gadi fudhata — fuula kana nagaan dhiisuu dandeessa, nagaheen yeroo mirkanaa'u kaffaltii kee keessatti mul'ata.",
    redirectedLead: "Gara fuula {page}tti ergamtanii, garuu dhiyeessaan kaffaltii seeshinii kana akka",
    redirectedTail: "gabaasaa jira — bal'inni armaan gadii bu'aa galmaa'edha.",
    successPage: "milkaa'inaa",
    failurePage: "kufaannaa",
    paymentDetails: "Bal'ina kaffaltii",
    session: "Seeshinii",
    student: "Barataa",
    invoice: "Nagahee gaafannoo",
    amountPaid: "Kaffallamaa",
    amount: "Hamma",
    method: "Mala",
    receipt: "Nagahee",
    started: "Yeroo jalqabame",
    checkAgain: "Irra deebi'ii ilaali",
    viewReceipt: "Nagahee ilaali",
    retry: "Irra deebi'i yaali",
    waitingLabel: "Mirkaneessa eegaa jira",
    awaitingSuffix: "dhiyeessaan akka mirkaneessu eegaa jira…",
    problemPrefix: "Kaffaltii kana keessatti rakkoo qabdaa? Maqaa seeshinii armaan gadiitti fayyadamuun",
    problemSuffix: "quunnami.",
  },
  ti: {
    backToPayments: "ናብ ክፍለታት ተመለስ",
    noSessionTitle: "ዝተዋህበ ናይ ክፍለታ ክፍለ ግዜ የለን",
    noSessionDesc: "እዚ ገጽ ካብ ኣቕረቢ ክፍለታ ዝምለስሉ ቦታ እዩ። ናይ ሕጂ ኩነታት ንምርኣይ ክፍለታትካ ክፈት።",
    checking: "ክፍለታኻ ይፍትሽ ኣሎ…",
    notFoundTitle: "ነቲ ክፍለታ ክንረኽቦ ኣይከኣለን",
    notFoundDesc: "ክፍለ ግዜ ገይሱ ኣልፉ ክኸውን ይኽእል፣ ወይ ከኣ ናይ ካልእ ኣካውንት ክኸውን ይኽእል። በዚ ገጽ ምንም ኣይቀነሰን — እቲ ዝቐረበ ኩነታት ንምርኣይ ክፍለታትካ ተመልከት።",
    checkFailedTitle: "ክፍለታኻ ክንፍትሽ ኣይከኣለን",
    checkFailedMsg: "እቲ ሰርቨር መልሲ ኣይሃበን። ክፍለታኻ ክዕወት ይኽእል — እንደገና ቅድሚ ምፍታንካ ክፍለታትካ ተመልከት።",
    paidHeading: "ክፍለታ ተዓዊቱ",
    failedHeading: "ክፍለታ ኣይተዓወተን",
    awaitingHeading: "ክፍለታኻ ይረጋገጽ ኣሎ",
    paidBody: "ክፍለታኻ ተቐቢልካ ኣለኻ። ንዚህ ግብይት ቅብሊት ተውሂቡ።",
    failedBody: "ክፍለታይ ኣይተፈጸመን፣ ስለዚህ ኣብ ኣካውንትካ ምንም ኣይተኸፈለን።",
    awaitingBody: "ኣቕረቢ ክፍለታኻ ነዚ ግብይት ክሳብ ሕጂ ኣየረጋገጸን። እዚ መብዛሕትኡ ግዜ ትሕቲ ደቒቕ ይወስድ — ካብዚ ገጽ ብደሓን ክትወጽእ ትኽእል፣ ምስ ተረጋገጸ ቅብሊት ኣብ ክፍለታትካ ይርአ።",
    redirectedLead: "ናብ ገጽ {page} ተላኢኻ፣ ነገር ግን ኣቕረቢ ክፍለታ ነዚ ክፍለ ግዜ ከም",
    redirectedTail: "እዩ ዝገልጽ — ኣብ ታሕቲ ዘሎ ዝርዝር እቲ ዝተመዝገበ ውጽኢት እዩ።",
    successPage: "ዓወት",
    failurePage: "ውድቀት",
    paymentDetails: "ዝርዝር ክፍለታ",
    session: "ክፍለ ግዜ",
    student: "ተማሃራይ",
    invoice: "ደረሰኝ መጠየቂ",
    amountPaid: "ዝተኸፍለ መጠን",
    amount: "መጠን",
    method: "ኣገባብ",
    receipt: "ቅብሊት",
    started: "ዝተጀመረ",
    checkAgain: "እንደገና ፍተሽ",
    viewReceipt: "ቅብሊት ተመልከት",
    retry: "እንደገና ፈትን",
    waitingLabel: "ምርግጋጽ ይጽበ ኣሎ",
    awaitingSuffix: "ኣቕረቢ ክረጋግጽ ይጽበ ኣሎ…",
    problemPrefix: "በዚ ክፍለታ ጸገም ኣሎ? ነዚ ኣብ ላዕሊ ዘሎ መውክሲ ክፍለ ግዜ ጠቒምካ ተወከስ",
    problemSuffix: "።",
  },
}

interface PaymentSessionView {
  session_id?: string
  status?: string
  amount?: number | string
  currency?: string
  payment_method?: string
  gateway?: string
  student_name?: string | null
  invoice_number?: string | null
  receipt_id?: string | null
  receipt_number?: string | null
  error_message?: string | null
  created_at?: string | null
}

type Outcome = "paid" | "failed" | "awaiting"

/** Only `completed` means paid. Everything terminal-but-not-paid is a failure. */
function outcomeFor(status?: string | null): Outcome {
  switch (String(status ?? "").toLowerCase()) {
    case "completed":
    case "success":
      return "paid"
    case "failed":
    case "cancelled":
    case "canceled":
    case "expired":
    case "refunded":
      return "failed"
    default:
      return "awaiting" // pending / processing — the webhook hasn't settled it yet
  }
}

function formatWhen(value?: string | null): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleString()
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className="text-right text-caption font-medium text-foreground">{children}</dd>
    </div>
  )
}

export function PaymentResult({ expect }: { expect: "success" | "failed" }) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const searchParams = useSearchParams()
  const sessionId = searchParams.get("session")
  const {
    data,
    isPending,
    isError,
    error,
    refetch,
    isFetching,
  } = usePaymentSession(sessionId || undefined)

  const session = data as PaymentSessionView | undefined
  const backToPayments = (
    <Button variant="outline" asChild>
      <Link href="/parent/payments">
        <ArrowLeft aria-hidden />
        {t.backToPayments}
      </Link>
    </Button>
  )

  // No ?session= in the URL at all — nothing to look up.
  if (!sessionId) {
    return (
      <Shell>
        <EmptyState
          icon={<SearchX className="h-5 w-5" aria-hidden />}
          title={t.noSessionTitle}
          description={t.noSessionDesc}
          action={{ label: t.backToPayments, onClick: () => { window.location.assign("/parent/payments") } }}
        />
      </Shell>
    )
  }

  // isPending (not isLoading) — while TanStack Query is between retries the
  // query is pending but not fetching, and that window must still read as
  // "loading", never as "the server didn't answer".
  if (isPending) {
    return (
      <Shell>
        <Card>
          <CardHeader className="space-y-2">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-3.5 w-64" />
          </CardHeader>
          <CardContent className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between gap-4">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-3.5 w-32" />
              </div>
            ))}
          </CardContent>
        </Card>
        <p className="text-center text-caption text-muted-foreground" role="status" aria-live="polite">
          {t.checking}
        </p>
      </Shell>
    )
  }

  if (isError || !session) {
    const status = (error as { response?: { status?: number } } | undefined)?.response?.status
    // 404 is a real answer ("that session isn't yours / doesn't exist"), not a
    // transport failure — so it must not be dressed up as a system error.
    if (status === 404) {
      return (
        <Shell>
          <EmptyState
            icon={<SearchX className="h-5 w-5" aria-hidden />}
            title={t.notFoundTitle}
            description={t.notFoundDesc}
            action={{ label: t.backToPayments, onClick: () => { window.location.assign("/parent/payments") } }}
          />
        </Shell>
      )
    }
    return (
      <Shell>
        <ErrorState
          kind="generic"
          title={t.checkFailedTitle}
          message={t.checkFailedMsg}
          onRetry={() => refetch()}
        />
      </Shell>
    )
  }

  const outcome = outcomeFor(session.status)
  const amount = formatCurrency(session.amount ?? 0, session.currency || "ETB")
  const redirectedOddly = outcome !== "awaiting" && (
    (expect === "success" && outcome === "failed") ||
    (expect === "failed" && outcome === "paid")
  )

  const heading =
    outcome === "paid" ? t.paidHeading : outcome === "failed" ? t.failedHeading : t.awaitingHeading

  const tone =
    outcome === "paid"
      ? { ring: "bg-success-subtle text-success", Icon: BadgeCheck, text: "text-success" }
      : outcome === "failed"
        ? { ring: "bg-destructive-subtle text-destructive", Icon: XCircle, text: "text-destructive" }
        : { ring: "bg-warning-subtle text-warning", Icon: Clock, text: "text-foreground" }

  return (
    <Shell>
      <div className="space-y-6 text-center">
        <div className="flex justify-center">
          <span className={`flex h-16 w-16 items-center justify-center rounded-full ${tone.ring}`}>
            <tone.Icon className="h-8 w-8" aria-hidden />
          </span>
        </div>

        {/* Announced when the status flips while the user waits (polling). */}
        <div role="status" aria-live="polite" className="space-y-2">
          <h1 className={`text-h2 font-semibold ${tone.text}`}>{heading}</h1>
          <p className="mx-auto max-w-md text-body text-muted-foreground">
            {outcome === "paid" && t.paidBody}
            {outcome === "failed" && (session.error_message || t.failedBody)}
            {outcome === "awaiting" && t.awaitingBody}
          </p>
        </div>

        {redirectedOddly && (
          <p className="mx-auto max-w-md rounded-md border border-border bg-muted px-3 py-2 text-caption text-muted-foreground">
            {t.redirectedLead.replace("{page}", expect === "success" ? t.successPage : t.failurePage)}{" "}
            <span className="font-medium">{session.status}</span>{" "}
            {t.redirectedTail}
          </p>
        )}

        <Card className="text-left">
          <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
            <CardTitle className="text-body">{t.paymentDetails}</CardTitle>
            <StatusBadge status={session.status || "unknown"} />
          </CardHeader>
          <CardContent>
            <dl className="space-y-3">
              {session.session_id && (
                <DetailRow label={t.session}>
                  <span className="font-mono text-micro" title={session.session_id}>
                    {session.session_id}
                  </span>
                </DetailRow>
              )}
              {session.student_name && <DetailRow label={t.student}>{session.student_name}</DetailRow>}
              {session.invoice_number && <DetailRow label={t.invoice}>{session.invoice_number}</DetailRow>}
              <DetailRow label={outcome === "paid" ? t.amountPaid : t.amount}>
                <span className="text-body font-semibold">{amount}</span>
              </DetailRow>
              {session.payment_method && (
                <DetailRow label={t.method}>
                  <span className="capitalize">{session.payment_method}</span>
                </DetailRow>
              )}
              {session.receipt_number && (
                <DetailRow label={t.receipt}>
                  <span className="font-mono text-micro">{session.receipt_number}</span>
                </DetailRow>
              )}
              {formatWhen(session.created_at) && (
                <DetailRow label={t.started}>{formatWhen(session.created_at)}</DetailRow>
              )}
            </dl>
          </CardContent>
        </Card>

        <div className="flex flex-col justify-center gap-3 sm:flex-row">
          {outcome === "awaiting" && (
            <Button onClick={() => refetch()} loading={isFetching}>
              <RefreshCw aria-hidden />
              {t.checkAgain}
            </Button>
          )}
          {outcome === "paid" && session.receipt_id && (
            <Button asChild>
              <Link href="/parent/receipts">
                <Receipt aria-hidden />
                {t.viewReceipt}
              </Link>
            </Button>
          )}
          {outcome === "failed" && (
            <Button asChild>
              <Link href="/parent/payments">
                <RefreshCw aria-hidden />
                {t.retry}
              </Link>
            </Button>
          )}
          {backToPayments}
        </div>

        {outcome === "awaiting" && (
          <p className="text-caption text-muted-foreground">
            <InlineSpinner label={t.waitingLabel} /> {t.awaitingSuffix}
          </p>
        )}

        <p className="text-caption text-muted-foreground">
          {t.problemPrefix}{" "}
          <a className="text-primary underline underline-offset-4" href="mailto:support@zenova.app">
            support@zenova.app
          </a>{" "}
          {t.problemSuffix}
        </p>
      </div>
    </Shell>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="container mx-auto max-w-2xl px-4 py-10">
      {children}
    </div>
  )
}

export default PaymentResult
