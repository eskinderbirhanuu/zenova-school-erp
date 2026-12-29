"use client"

import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useCafeteriaOrders, useUpdateCafeteriaOrderStatus } from "@/hooks/queries"
import { formatCurrency, toNumber } from "@/lib/currency"
import { toast } from "@/hooks/use-toast"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Orders", description: "Manage cafeteria orders",
    customer: "Customer", student: "Student", items: "Items", total: "Total", time: "Time", status: "Status",
    update: "Update…", emptyTitle: "No orders",
    orderMarked: "Order marked {status}", updateFailed: "Failed to update status",
    statuses: {
      pending: "pending", preparing: "preparing", ready: "ready",
      delivered: "delivered", completed: "completed", cancelled: "cancelled",
    },
  },
  am: {
    title: "ትዕዛዞች", description: "የካፊቴሪያ ትዕዛዞችን ያስተዳድሩ",
    customer: "ደንበኛ", student: "ተማሪ", items: "ዕቃዎች", total: "ጠቅላላ", time: "ሰዓት", status: "ሁኔታ",
    update: "አዘምን...", emptyTitle: "ትዕዛዞች የሉም",
    orderMarked: "ትዕዛዙ {status} ተብሎ ተመዝግቧል", updateFailed: "ሁኔታውን ማዘመን አልተሳካም",
    statuses: {
      pending: "በመጠባበቅ ላይ", preparing: "በዝግጅት ላይ", ready: "ዝግጁ",
      delivered: "ተደርሷል", completed: "ተጠናቅቋል", cancelled: "ተሰርዟል",
    },
  },
  om: {
    title: "Ajajawwan", description: "Ajajawwan kafiteeriyaa bulchi",
    customer: "Maamila", student: "Barataa", items: "Meeshaalee", total: "Waliigala", time: "Yeroo", status: "Haala",
    update: "Haaromsi…", emptyTitle: "Ajajawwan hin jiran",
    orderMarked: "Ajajni {status} jedhamee galmaa'eera", updateFailed: "Haala haaromsuun hin milkoofne",
    statuses: {
      pending: "eegaa jira", preparing: "qopheessaa jira", ready: "qopheessaadha",
      delivered: "dhiyaateera", completed: "xumurameera", cancelled: "haqameera",
    },
  },
  ti: {
    title: "ትእዛዛት", description: "ትእዛዛት ካፊቴርያ ኣሓድሱ",
    customer: "ዓሚል", student: "ተምሃራይ", items: "ንጥረ ነገራት", total: "ጠቕላላ", time: "ሰዓት", status: "ኩነታት",
    update: "ኣሓድሱ...", emptyTitle: "ትእዛዛት የለዉን",
    orderMarked: "ትእዛዝ {status} ተቢሎ ተመዝጊቡ", updateFailed: "ኩነታት ምሕዳስ ኣይተዓወተን",
    statuses: {
      pending: "ይጽበ ኣሎ", preparing: "ይዳለው ኣሎ", ready: "ዝዱዩ",
      delivered: "ተዕዲሉ", completed: "ተወዲኡ", cancelled: "ተሰሪዙ",
    },
  },
}

const NEXT_STATUS: Record<string, string[]> = {
  pending: ["preparing", "ready", "delivered"],
  preparing: ["ready", "delivered"],
  ready: ["delivered"],
  delivered: [],
  completed: [],
  cancelled: [],
}

export default function CafeteriaOrdersPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: rawOrders, isLoading } = useCafeteriaOrders({ limit: 200 })
  const statusMutation = useUpdateCafeteriaOrderStatus()

  const orders = (rawOrders || []).map((o: any) => ({
    id: o.id,
    customer: o.customer_type === "wallet" || o.customer_type === "student" ? t.student : (o.customer_type || "—"),
    items: Array.isArray(o.items) && o.items.length
      ? o.items.map((i: any) => `${i.name || i.product_id} x${i.quantity}`).join(", ")
      : "—",
    total: toNumber(o.total),
    status: o.status || "pending",
    time: o.created_at ? new Date(o.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—",
  }))

  const statusLabel = (s: string) => (t.statuses as Record<string, string>)[s] || s

  const changeStatus = async (id: string, status: string) => {
    try {
      await statusMutation.mutateAsync({ id, status })
      toast({ title: t.orderMarked.replace("{status}", statusLabel(status)) })
    } catch (e: any) {
      toast({ title: t.updateFailed, description: e?.response?.data?.detail, variant: "destructive" })
    }
  }

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "customer", header: t.customer, render: (o) => <span className="font-medium">{o.customer}</span> },
        { key: "items", header: t.items, render: (o) => <span className="text-muted-foreground">{o.items}</span> },
        { key: "total", header: t.total, render: (o) => <span className="font-mono">{formatCurrency(o.total)}</span> },
        { key: "time", header: t.time, render: (o) => <span className="text-muted-foreground">{o.time}</span> },
        { key: "status", header: t.status, render: (o) => <StatusBadge status={o.status} /> },
        { key: "actions", header: "", render: (o) => {
          const options = NEXT_STATUS[o.status] || []
          if (options.length === 0) return null
          return (
            <Select value="" onValueChange={(v) => changeStatus(o.id, v)}>
              <SelectTrigger className="h-8 w-[130px]"><SelectValue placeholder={t.update} /></SelectTrigger>
              <SelectContent>
                {options.map((s) => (
                  <SelectItem key={s} value={s} className="capitalize">{statusLabel(s)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )
        } },
      ]}
      data={orders} keyExtractor={(o) => o.id}
      loading={isLoading} emptyTitle={t.emptyTitle}
    />
  )
}
