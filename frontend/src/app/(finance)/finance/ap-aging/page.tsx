"use client"

import { useRouter } from "next/navigation"
import { useMemo } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Badge } from "@/components/ui/badge"
import { useApAging } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"

/**
 * Accounts-payable aging — who the school owes, and for how long.
 *
 * Every received (or partially received) purchase order is an open payable
 * until finance settles it with the supplier; the backend ages each
 * supplier's received value from the goods-receipt date into 0-30 / 31-60 /
 * 61-90 / 90+ buckets. Partial POs contribute only the value of the lines
 * actually received.
 */
export default function ApAgingPage() {
  const router = useRouter()
  const { data, isLoading, error, refetch } = useApAging()

  const rows = useMemo(() => data?.rows ?? [], [data])
  const totals = data?.totals
  const grandTotal = data?.grand_total ?? 0

  const money = (v: number) => <span className="font-mono tabular-nums">{formatCurrency(v || 0)}</span>
  const overdue = (totals ? (totals.d31_60 + totals.d61_90 + totals.d90_plus) : 0)

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span>
          As of {data?.as_of ?? "—"} · Grand total payable:
        </span>
        <span className="font-mono font-semibold text-foreground">{formatCurrency(grandTotal)}</span>
        {overdue > 0 && (
          <Badge variant="warning" size="default">
            {formatCurrency(overdue)} past 30 days
          </Badge>
        )}
      </div>
      <GenericListPage
        title="Accounts Payable Aging"
        description="Received purchase orders by supplier, bucketed by days since goods receipt (0-30 / 31-60 / 61-90 / 90+)"
        columns={[
          {
            key: "supplier",
            header: "Supplier",
            render: (r) => (
              <span className="font-medium">
                {r.supplier}
                <span className="ml-2 text-xs text-muted-foreground">({r.po_count} PO{r.po_count === 1 ? "" : "s"})</span>
              </span>
            ),
          },
          { key: "current", header: "Current (0-30d)", render: (r) => money(r.current) },
          { key: "d31_60", header: "31-60d", render: (r) => money(r.d31_60) },
          { key: "d61_90", header: "61-90d", render: (r) => money(r.d61_90) },
          {
            key: "d90_plus", header: "90+ days",
            render: (r) => (
              <span className={r.d90_plus > 0 ? "font-mono tabular-nums text-red-600 dark:text-red-400" : "font-mono tabular-nums"}>
                {formatCurrency(r.d90_plus || 0)}
              </span>
            ),
          },
          {
            key: "total", header: "Total",
            render: (r) => <span className="font-mono font-semibold tabular-nums">{formatCurrency(r.total)}</span>,
          },
        ]}
        data={rows}
        keyExtractor={(r) => r.supplier_id ?? r.supplier}
        onRowClick={(r) => { if (r.supplier_id) router.push(`/inventory/suppliers/${r.supplier_id}/statement`) }}
        loading={isLoading}
        error={error ? "Could not load the aging report." : undefined}
        onRetry={() => refetch()}
        searchPlaceholder="Search suppliers…"
        emptyTitle="No open payables"
        emptyDescription="Nothing has been received from suppliers yet, or all received orders are settled."
      />
      {totals && rows.length > 0 && (
        <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
          <div className="rounded-lg border p-3">
            <div className="text-muted-foreground">Current (0-30d)</div>
            <div className="font-mono font-semibold">{formatCurrency(totals.current)}</div>
          </div>
          <div className="rounded-lg border p-3">
            <div className="text-muted-foreground">31-60 days</div>
            <div className="font-mono font-semibold">{formatCurrency(totals.d31_60)}</div>
          </div>
          <div className="rounded-lg border p-3">
            <div className="text-muted-foreground">61-90 days</div>
            <div className="font-mono font-semibold">{formatCurrency(totals.d61_90)}</div>
          </div>
          <div className="rounded-lg border p-3">
            <div className="text-muted-foreground">90+ days</div>
            <div className="font-mono font-semibold">{formatCurrency(totals.d90_plus)}</div>
          </div>
          <div className="rounded-lg border bg-muted/40 p-3">
            <div className="text-muted-foreground">Grand total</div>
            <div className="font-mono font-bold">{formatCurrency(grandTotal)}</div>
          </div>
        </div>
      )}
    </>
  )
}
