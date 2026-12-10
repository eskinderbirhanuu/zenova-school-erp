"use client"

import { useRouter } from "next/navigation"
import { KPICard } from "@/components/ui/kpi-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useProcurementDashboard } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"
import { ClipboardList, PackageCheck, Truck, Wallet } from "lucide-react"

/**
 * Procurement dashboard — the payables side of the inventory hub.
 *
 * Pipeline at a glance: how many POs are open vs received, how much value is
 * still on order vs delivered, and which received orders remain unpaid (via
 * payment allocations) with how long they have been awaiting settlement.
 * Row click-through opens the supplier statement for allocation.
 */
export default function ProcurementDashboardPage() {
  const router = useRouter()
  const { data, isLoading, error, refetch } = useProcurementDashboard()

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <KPICard title="Open POs" value={data?.open_pos ?? 0} icon={ClipboardList} />
        <KPICard title="Received POs" value={data?.received_pos ?? 0} icon={PackageCheck} />
        <KPICard title="On order" value={formatCurrency(data?.on_order_value ?? 0)} icon={Truck} />
        <KPICard title="Received value" value={formatCurrency(data?.received_value ?? 0)} icon={Wallet} />
      </div>

      <GenericListPage
        title="Unpaid purchase orders"
        description={`Received value not yet settled through supplier payments, most valuable first.${data ? ` Outstanding total: ${formatCurrency(data.total_outstanding)} · as of ${data.as_of}` : ""}`}
        columns={[
          {
            key: "po_number", header: "PO",
            render: (r) => <span className="font-medium">{r.po_number}</span>,
          },
          {
            key: "supplier", header: "Supplier",
            render: (r) => r.supplier,
          },
          {
            key: "outstanding", header: "Outstanding",
            render: (r) => <span className="font-mono font-semibold tabular-nums">{formatCurrency(r.outstanding)}</span>,
          },
          {
            key: "days_outstanding", header: "Awaiting payment",
            render: (r) => (
              <Badge variant={r.days_outstanding > 30 ? "destructive" : r.days_outstanding > 14 ? "warning" : "info"} size="default">
                {r.days_outstanding} {r.days_outstanding === 1 ? "day" : "days"}
              </Badge>
            ),
          },
          {
            key: "action", header: "",
            render: () => (
              <Button variant="ghost" size="sm" tabIndex={-1}>
                Statement →
              </Button>
            ),
          },
        ]}
        data={data?.unpaid_pos ?? []}
        keyExtractor={(r) => r.po_id}
        onRowClick={(r) => { if (r.supplier_id) router.push(`/inventory/suppliers/${r.supplier_id}/statement`) }}
        loading={isLoading}
        error={error ? "Could not load the procurement overview." : undefined}
        onRetry={() => refetch()}
        searchPlaceholder="Search POs or suppliers…"
        emptyTitle="Nothing awaiting payment"
        emptyDescription="Every received purchase order is fully settled — record new receipts from the Purchases page."
      />
    </div>
  )
}
