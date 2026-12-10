"use client"

import { GenericListPage } from "@/components/ui/generic-list-page"
import { useCafeteriaOrders } from "@/hooks/queries"
import { formatCurrency, toNumber } from "@/lib/currency"

export default function CafeteriaSalesPage() {
  const { data: sales, isLoading } = useCafeteriaOrders({ limit: 100 })

  const rows = (sales || []).map((s: any) => {
    const items = Array.isArray(s.items) ? s.items : []
    return {
      id: s.id,
      date: s.created_at ? s.created_at.slice(0, 10) : "—",
      product: items.length ? items.map((i: any) => i.name || i.product_id).join(", ") : "—",
      qty: items.reduce((n: number, i: any) => n + toNumber(i.quantity), 0),
      total: toNumber(s.total),
      payment: s.payment_method ? s.payment_method.replace("_", " ") : "—",
    }
  })

  return (
    <GenericListPage
      title="Sales" description="Track cafeteria sales transactions"
      columns={[
        { key: "date", header: "Date", render: (s: any) => <span>{s.date}</span> },
        { key: "product", header: "Items", render: (s: any) => <span className="font-medium">{s.product}</span> },
        { key: "qty", header: "Qty", render: (s: any) => <span>{s.qty || "—"}</span> },
        { key: "total", header: "Total", render: (s: any) => <span className="font-mono">{formatCurrency(s.total)}</span> },
        { key: "payment", header: "Payment", render: (s: any) => <span className="capitalize">{s.payment}</span> },
      ]}
      data={rows} keyExtractor={(s) => s.id}
      loading={isLoading} emptyTitle="No sales records"
    />
  )
}
