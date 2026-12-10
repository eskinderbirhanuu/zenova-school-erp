"use client"

import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useCafeteriaOrders, useUpdateCafeteriaOrderStatus } from "@/hooks/queries"
import { formatCurrency, toNumber } from "@/lib/currency"
import { toast } from "@/hooks/use-toast"

const NEXT_STATUS: Record<string, string[]> = {
  pending: ["preparing", "ready", "delivered"],
  preparing: ["ready", "delivered"],
  ready: ["delivered"],
  delivered: [],
  completed: [],
  cancelled: [],
}

export default function CafeteriaOrdersPage() {
  const { data: rawOrders, isLoading } = useCafeteriaOrders({ limit: 200 })
  const statusMutation = useUpdateCafeteriaOrderStatus()

  const orders = (rawOrders || []).map((o: any) => ({
    id: o.id,
    customer: o.customer_type === "wallet" || o.customer_type === "student" ? "Student" : (o.customer_type || "—"),
    items: Array.isArray(o.items) && o.items.length
      ? o.items.map((i: any) => `${i.name || i.product_id} x${i.quantity}`).join(", ")
      : "—",
    total: toNumber(o.total),
    status: o.status || "pending",
    time: o.created_at ? new Date(o.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—",
  }))

  const changeStatus = async (id: string, status: string) => {
    try {
      await statusMutation.mutateAsync({ id, status })
      toast({ title: `Order marked ${status}` })
    } catch (e: any) {
      toast({ title: "Failed to update status", description: e?.response?.data?.detail, variant: "destructive" })
    }
  }

  return (
    <GenericListPage
      title="Orders" description="Manage cafeteria orders"
      columns={[
        { key: "customer", header: "Customer", render: (o) => <span className="font-medium">{o.customer}</span> },
        { key: "items", header: "Items", render: (o) => <span className="text-muted-foreground">{o.items}</span> },
        { key: "total", header: "Total", render: (o) => <span className="font-mono">{formatCurrency(o.total)}</span> },
        { key: "time", header: "Time", render: (o) => <span className="text-muted-foreground">{o.time}</span> },
        { key: "status", header: "Status", render: (o) => <StatusBadge status={o.status} /> },
        { key: "actions", header: "", render: (o) => {
          const options = NEXT_STATUS[o.status] || []
          if (options.length === 0) return null
          return (
            <Select value="" onValueChange={(v) => changeStatus(o.id, v)}>
              <SelectTrigger className="h-8 w-[130px]"><SelectValue placeholder="Update…" /></SelectTrigger>
              <SelectContent>
                {options.map((s) => (
                  <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )
        } },
      ]}
      data={orders} keyExtractor={(o) => o.id}
      loading={isLoading} emptyTitle="No orders"
    />
  )
}
