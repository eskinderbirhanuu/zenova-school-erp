"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import api from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { Plus, FileText, ClipboardList } from "lucide-react"
import { useProcurementItems } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

// Receipts have no legacy list endpoint (/goods-receipts never existed) —
// GRN receipt flow lives in the modern inventory module at
// /inventory/purchases/[poId]/grn/[grnId], so the dead tab was removed.
const ENDPOINTS: Record<string, string> = { requests: "/purchase-requests", orders: "/purchase-orders" }

const COPY = {
  en: {
    title: "Procurement",
    requests: "Requests",
    orders: "Orders",
    newItem: "New",
    newRequest: "New Request",
    newOrder: "New Order",
    itemId: "Item ID",
    quantity: "Quantity",
    expectedDate: "Expected Date",
    vendorSupplier: "Vendor / Supplier",
    notes: "Notes",
    create: "Create",
    item: "Item",
    qty: "Qty",
    date: "Date",
    vendor: "Vendor",
    status: "Status",
    loading: "Loading...",
    requestCreated: "Request created",
    orderCreated: "Order created",
    noRequests: "No requests",
    noOrders: "No orders",
    failed: "Failed",
  },
  am: {
    title: "ግዢ",
    requests: "ጥያቄዎች",
    orders: "ትዕዛዞች",
    newItem: "አዲስ",
    newRequest: "አዲስ ጥያቄ",
    newOrder: "አዲስ ትዕዛዝ",
    itemId: "የዕቃ መለያ",
    quantity: "መጠን",
    expectedDate: "የሚጠበቅ ቀን",
    vendorSupplier: "አቅራቢ",
    notes: "ማስታወሻ",
    create: "ፍጠር",
    item: "ዕቃ",
    qty: "ብዛት",
    date: "ቀን",
    vendor: "አቅራቢ",
    status: "ሁኔታ",
    loading: "በመጫን ላይ...",
    requestCreated: "ጥያቄ ተፈጥሯል",
    orderCreated: "ትዕዛዝ ተፈጥሯል",
    noRequests: "ጥያቄዎች የሉም",
    noOrders: "ትዕዛዞች የሉም",
    failed: "አልተሳካም",
  },
  om: {
    title: "Bittaa",
    requests: "Gaafannoo",
    orders: "Ajaja",
    newItem: "Haaraa",
    newRequest: "Gaafannoo Haaraa",
    newOrder: "Ajaja Haaraa",
    itemId: "ID Meessaa",
    quantity: "Hamma",
    expectedDate: "Guyyaa Eegamu",
    vendorSupplier: "Dhiyeessaa",
    notes: "Yaadannoo",
    create: "Uumi",
    item: "Meessaa",
    qty: "Baay'ina",
    date: "Guyyaa",
    vendor: "Dhiyeessaa",
    status: "Haala",
    loading: "Fe'aa jira...",
    requestCreated: "Gaafannoon uumameera",
    orderCreated: "Ajajni uumameera",
    noRequests: "Gaafannoon hin jiru",
    noOrders: "Ajajawwan hin jiru",
    failed: "Hin milkoofne",
  },
  ti: {
    title: "ግዢ",
    requests: "ሕቶታት",
    orders: "ትእዛዛት",
    newItem: "ሓድሽ",
    newRequest: "ሓድሽ ሕቶ",
    newOrder: "ሓድሽ ትእዛዝ",
    itemId: "መለለዪ ኣቕሓ",
    quantity: "መጠን",
    expectedDate: "ዝግበኣ መዓልቲ",
    vendorSupplier: "ኣቕራቢ",
    notes: "ማስታወሻ",
    create: "ፍጠር",
    item: "ኣቕሓ",
    qty: "ብዝሒ",
    date: "መዓልቲ",
    vendor: "ኣቕራቢ",
    status: "ኩነታት",
    loading: "ይጽዕን ኣሎ...",
    requestCreated: "ሕቶ ተፈጢሩ",
    orderCreated: "ትእዛዝ ተፈጢሩ",
    noRequests: "ሕቶታት የለዉን",
    noOrders: "ትእዛዛት የለዉን",
    failed: "ኣይተዓወተን",
  },
}

export default function ProcurementPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [tab, setTab] = useState<"requests" | "orders">("requests")
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ item_id: "", quantity: 0, expected_date: "", notes: "", vendor: "" })
  const { data: items, isLoading: loading, refetch } = useProcurementItems(ENDPOINTS[tab])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await api.post(ENDPOINTS[tab], form)
      toast({ title: tab === "requests" ? t.requestCreated : t.orderCreated }); setShowForm(false); setForm({ item_id: "", quantity: 0, expected_date: "", notes: "", vendor: "" }); refetch()
    } catch { toast({ title: t.failed, variant: "destructive" }) }
  }

  const statusBadge = (status: string) => {
    const colors: Record<string, string> = { pending: "bg-yellow-100 text-yellow-700", approved: "bg-green-100 text-green-700", rejected: "bg-red-100 text-red-700", ordered: "bg-blue-100 text-blue-700", received: "bg-green-100 text-green-700" }
    return <span className={`rounded-full px-2 py-0.5 text-xs ${colors[status] || "bg-gray-100"}`}>{status || "draft"}</span>
  }

  const icons: Record<string, any> = { requests: FileText, orders: ClipboardList }
  const Icon = icons[tab]

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <div className="flex gap-2">
          <Button variant={tab === "requests" ? "default" : "outline"} size="sm" onClick={() => setTab("requests")}><FileText className="mr-1 h-4 w-4" />{t.requests}</Button>
          <Button variant={tab === "orders" ? "default" : "outline"} size="sm" onClick={() => setTab("orders")}><ClipboardList className="mr-1 h-4 w-4" />{t.orders}</Button>
          <Button size="sm" onClick={() => setShowForm(!showForm)}><Plus className="mr-1 h-4 w-4" />{t.newItem}</Button>
        </div>
      </div>

      {showForm && (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Icon className="h-5 w-5" /> {tab === "requests" ? t.newRequest : t.newOrder}</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="grid gap-4 md:grid-cols-3">
              <Input placeholder={t.itemId} value={form.item_id} onChange={e => setForm({...form, item_id: e.target.value})} required />
              <Input placeholder={t.quantity} type="number" min="1" value={form.quantity} onChange={e => setForm({...form, quantity: Number(e.target.value)})} required />
              <Input placeholder={t.expectedDate} type="date" value={form.expected_date} onChange={e => setForm({...form, expected_date: e.target.value})} />
              <Input placeholder={t.vendorSupplier} value={form.vendor} onChange={e => setForm({...form, vendor: e.target.value})} />
              <Input placeholder={t.notes} className="md:col-span-2" value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} />
              <Button type="submit" className="md:col-start-3">{t.create}</Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="p-4 font-medium">{t.item}</th><th className="p-4 font-medium">{t.qty}</th><th className="p-4 font-medium">{t.date}</th><th className="p-4 font-medium">{t.vendor}</th><th className="p-4 font-medium">{t.status}</th>
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={5} className="p-8 text-center">{t.loading}</td></tr>}
              {!loading && (items ?? []).map((i: any) => (
                <tr key={i.id} className="border-b last:border-0 hover:bg-muted/50">
                  <td className="p-4">{i.item_name || i.item_id}</td>
                  <td className="p-4">{i.quantity}</td>
                  <td className="p-4">{i.expected_date || i.created_at?.substring(0, 10)}</td>
                  <td className="p-4">{i.vendor || "—"}</td>
                  <td className="p-4">{statusBadge(i.status)}</td>
                </tr>
              ))}
              {!loading && (items ?? []).length === 0 && <tr><td colSpan={5} className="p-8 text-center text-muted-foreground">{tab === "requests" ? t.noRequests : t.noOrders}</td></tr>}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
