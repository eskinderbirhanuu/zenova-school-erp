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
        Back to payments
      </Link>
    </Button>
  )

  // No ?session= in the URL at all — nothing to look up.
  if (!sessionId) {
    return (
      <Shell>
        <EmptyState
          icon={<SearchX className="h-5 w-5" aria-hidden />}
          title="No payment session provided"
          description="This page is the return point from the payment provider. Open your payments to see their current status."
          action={{ label: "Back to payments", onClick: () => { window.location.href = "/parent/payments" } }}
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
          Checking your payment…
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
            title="We couldn't find that payment"
            description="The session may have expired, or it belongs to a different account. Nothing was deducted by this page — check your payments for the latest status."
            action={{ label: "Back to payments", onClick: () => { window.location.href = "/parent/payments" } }}
          />
        </Shell>
      )
    }
    return (
      <Shell>
        <ErrorState
          kind="generic"
          title="We couldn't check your payment"
          message="The server didn't answer. Your payment may still have gone through — check your payments before trying again."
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
    outcome === "paid" ? "Payment successful" : outcome === "failed" ? "Payment failed" : "Confirming your payment"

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
            {outcome === "paid" &&
              "Your payment has been received. A receipt has been issued for this transaction."}
            {outcome === "failed" &&
              (session.error_message ||
                "The payment was not completed, so nothing has been charged to your account.")}
            {outcome === "awaiting" &&
              "Your payment provider hasn't confirmed the transaction yet. This usually takes under a minute — you can safely leave this page, the receipt appears in your payments once it settles."}
          </p>
        </div>

        {redirectedOddly && (
          <p className="mx-auto max-w-md rounded-md border border-border bg-muted px-3 py-2 text-caption text-muted-foreground">
            You were sent to the {expect === "success" ? "success" : "failure"} page, but the payment provider
            reports this session as <span className="font-medium">{session.status}</span> — the details below are
            the recorded result.
          </p>
        )}

        <Card className="text-left">
          <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
            <CardTitle className="text-body">Payment details</CardTitle>
            <StatusBadge status={session.status || "unknown"} />
          </CardHeader>
          <CardContent>
            <dl className="space-y-3">
              {session.session_id && (
                <DetailRow label="Session">
                  <span className="font-mono text-micro" title={session.session_id}>
                    {session.session_id}
                  </span>
                </DetailRow>
              )}
              {session.student_name && <DetailRow label="Student">{session.student_name}</DetailRow>}
              {session.invoice_number && <DetailRow label="Invoice">{session.invoice_number}</DetailRow>}
              <DetailRow label={outcome === "paid" ? "Amount paid" : "Amount"}>
                <span className="text-body font-semibold">{amount}</span>
              </DetailRow>
              {session.payment_method && (
                <DetailRow label="Method">
                  <span className="capitalize">{session.payment_method}</span>
                </DetailRow>
              )}
              {session.receipt_number && (
                <DetailRow label="Receipt">
                  <span className="font-mono text-micro">{session.receipt_number}</span>
                </DetailRow>
              )}
              {formatWhen(session.created_at) && (
                <DetailRow label="Started">{formatWhen(session.created_at)}</DetailRow>
              )}
            </dl>
          </CardContent>
        </Card>

        <div className="flex flex-col justify-center gap-3 sm:flex-row">
          {outcome === "awaiting" && (
            <Button onClick={() => refetch()} loading={isFetching}>
              <RefreshCw aria-hidden />
              Check again
            </Button>
          )}
          {outcome === "paid" && session.receipt_id && (
            <Button asChild>
              <Link href="/parent/receipts">
                <Receipt aria-hidden />
                View receipt
              </Link>
            </Button>
          )}
          {outcome === "failed" && (
            <Button asChild>
              <Link href="/parent/payments">
                <RefreshCw aria-hidden />
                Try again
              </Link>
            </Button>
          )}
          {backToPayments}
        </div>

        {outcome === "awaiting" && (
          <p className="text-caption text-muted-foreground">
            <InlineSpinner label="Waiting for confirmation" /> waiting for the provider to confirm…
          </p>
        )}

        <p className="text-caption text-muted-foreground">
          Problem with this payment? Contact{" "}
          <a className="text-primary underline underline-offset-4" href="mailto:support@zenova.app">
            support@zenova.app
          </a>{" "}
          with the session reference above.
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
