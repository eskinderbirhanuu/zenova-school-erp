"use client"

import { GenericListPage } from "@/components/ui/generic-list-page"
import { useStockMovements, useInventoryItems } from "@/hooks/queries"
import { toNumber } from "@/lib/currency"

const TYPE_VARIANT: Record<string, string> = {
  in: "text-green-700 bg-green-100",
  return: "text-green-700 bg-green-100",
  adjustment_up: "text-green-700 bg-green-100",
  out: "text-red-700 bg-red-100",
  issue: "text-red-700 bg-red-100",
  adjustment_down: "text-yellow-700 bg-yellow-100",
}

export default function InventoryTransfersPage() {
  const { data: movements, isLoading } = useStockMovements({ limit: 200 })
  const { data: items } = useInventoryItems({ limit: 200 })

  const itemName = (id?: string | null) =>
    (items || []).find((i: any) => i.id === id)?.name || id?.slice(0, 8) || "—"

  const rows = (movements || []).map((m: any) => ({
    id: m.id,
    item: itemName(m.item_id),
    type: m.movement_type || "—",
    qty: toNumber(m.quantity),
    reference: m.reference || "—",
    date: m.created_at ? new Date(m.created_at).toLocaleString() : "—",
  }))

  return (
    <GenericListPage
      title="Stock Movements" description="Stock in/out and adjustment history"
      columns={[
        { key: "item", header: "Item", render: (r) => <span className="font-medium">{r.item}</span> },
        { key: "type", header: "Type", render: (r) => (
          <span className={`rounded-full px-2 py-0.5 text-xs capitalize ${TYPE_VARIANT[r.type] || "bg-gray-100 text-gray-700"}`}>
            {String(r.type).replace("_", " ")}
          </span>
        ) },
        { key: "qty", header: "Qty", render: (r) => <span className="font-mono">{r.qty}</span> },
        { key: "reference", header: "Reference", render: (r) => <span className="text-muted-foreground">{r.reference}</span> },
        { key: "date", header: "Date", render: (r) => <span className="text-muted-foreground">{r.date}</span> },
      ]}
      data={rows} keyExtractor={(r) => r.id}
      loading={isLoading} emptyTitle="No stock movements recorded"
    />
  )
}
