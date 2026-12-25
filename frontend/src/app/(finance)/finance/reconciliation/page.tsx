"use client"

/**
 * Fee reconciliation — a read-only health check that invoices, payments and the
 * journal agree with each other. Drill-down lives in Ledger/Journal pages.
 */

import { useQuery } from "@tanstack/react-query"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { PageHeader } from "@/components/ui/page-header"
import { StatusBadge } from "@/components/ui/status-badge"
import { EmptyState } from "@/components/ui/empty-state"
import { Skeleton } from "@/components/ui/skeleton"
import { formatCurrency } from "@/lib/currency"
import api from "@/services/api"
import { CheckCircle2, XCircle, Scale, ArrowRight } from "lucide-react"
import Link from "next/link"

interface Reconciliation {
  billed: number
  allocated: number
  collected_total: number
  collected_with_invoice: number
  collected_without_invoice: number
  cash_booked: number
  journal: { total_debit: number; total_credit: number; balanced: boolean }
  invoice_status_counts: Record<string, number>
  unallocated: number
  issues: { code: string; detail: string; difference: number }[]
  is_reconciled: boolean
}

function Row({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <div>
        <p className="text-sm">{label}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <p className="font-mono text-sm font-semibold tabular-nums">{value}</p>
    </div>
  )
}

export default function ReconciliationPage() {
  const { data, isLoading, error } = useQuery<Reconciliation>({
    queryKey: ["finance", "reconciliation"],
    queryFn: async () => {
      const res = await api.get("/finance/reconciliation")
      return res.data
    },
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reconciliation"
        description="Do invoices, payments and the journal tell the same story? Read-only check — drill down in Ledger for details."
      />

      {isLoading && (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      )}

      {error && (
        <EmptyState
          variant="error"
          title="Could not load reconciliation"
          description="The reconciliation service returned an error. Try again, or check the System Health page."
        />
      )}

      {data && (
        <>
          <Card>
            <CardContent className="flex items-center gap-4 p-6">
              {data.is_reconciled ? (
                <>
                  <CheckCircle2 className="h-10 w-10 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <p className="text-lg font-semibold">Books are reconciled</p>
                    <p className="text-sm text-muted-foreground">
                      Invoice allocations, linked payments and journal cash all agree.
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <XCircle className="h-10 w-10 text-red-600 dark:text-red-400" />
                  <div>
                    <p className="text-lg font-semibold">{data.issues.length} mismatch{data.issues.length > 1 ? "es" : ""} found</p>
                    <p className="text-sm text-muted-foreground">
                      Details below — investigate before posting corrections.
                    </p>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Scale className="h-5 w-5" /> Billing</CardTitle>
                <CardDescription>Invoices issued to families</CardDescription>
              </CardHeader>
              <CardContent className="divide-y">
                <Row label="Billed (all invoices)" value={formatCurrency(data.billed)} />
                <Row label="Allocated (sum of paid_amount)" value={formatCurrency(data.allocated)} />
                <Row label="Outstanding" value={formatCurrency(data.unallocated)} />
                <div className="flex flex-wrap gap-1.5 pt-3">
                  {Object.entries(data.invoice_status_counts).map(([s, n]) => (
                    <span key={s} className="inline-flex items-center gap-1">
                      <StatusBadge status={s} />
                      <span className="text-xs text-muted-foreground tabular-nums">×{n}</span>
                    </span>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Payments</CardTitle>
                <CardDescription>Money actually received</CardDescription>
              </CardHeader>
              <CardContent className="divide-y">
                <Row label="Total collected" value={formatCurrency(data.collected_total)} />
                <Row label="Linked to an invoice" value={formatCurrency(data.collected_with_invoice)} />
                <Row label="Unlinked (wallets, misc.)" value={formatCurrency(data.collected_without_invoice)} />
                <Row label="Cash booked in journal" value={formatCurrency(data.cash_booked)} hint="Dr side of payment entries" />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Journal integrity</CardTitle>
                <CardDescription>Every entry must balance</CardDescription>
              </CardHeader>
              <CardContent className="divide-y">
                <Row label="Total debits" value={formatCurrency(data.journal.total_debit)} />
                <Row label="Total credits" value={formatCurrency(data.journal.total_credit)} />
                <div className="pt-3">
                  <StatusBadge status={data.journal.balanced ? "completed" : "error"} />
                  <span className="ml-2 text-xs text-muted-foreground">
                    {data.journal.balanced ? "Debits equal credits" : "Unbalanced entries detected"}
                  </span>
                </div>
                <div className="pt-3">
                  <Link href="/finance/journal" className="text-xs text-primary hover:underline inline-flex items-center gap-1">
                    Open journal <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </CardContent>
            </Card>
          </div>

          {data.issues.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Issues</CardTitle>
                <CardDescription>Each mismatch with its exact difference</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="space-y-3">
                  {data.issues.map((issue) => (
                    <li key={issue.code} className="rounded-lg border p-3">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-medium">{issue.detail}</p>
                        <span className="font-mono text-sm font-semibold text-red-700 dark:text-red-400 tabular-nums">
                          {formatCurrency(issue.difference)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground font-mono">{issue.code}</p>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  )
}
