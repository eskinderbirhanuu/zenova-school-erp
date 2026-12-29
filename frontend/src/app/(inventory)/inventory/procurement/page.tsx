"use client"

import { useRouter } from "next/navigation"
import { KPICard } from "@/components/ui/kpi-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useProcurementDashboard } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"
import { pick, useLang } from "@/lib/i18n"
import { ClipboardList, PackageCheck, Truck, Wallet } from "lucide-react"

const COPY = {
  en: {
    openPos: "Open POs",
    receivedPos: "Received POs",
    onOrder: "On order",
    receivedValue: "Received value",
    title: "Unpaid purchase orders",
    description: "Received value not yet settled through supplier payments, most valuable first.",
    outstandingTotal: "Outstanding total: {total} · as of {date}",
    po: "PO",
    supplier: "Supplier",
    outstanding: "Outstanding",
    awaitingPayment: "Awaiting payment",
    day: "{count} day",
    days: "{count} days",
    statement: "Statement →",
    loadError: "Could not load the procurement overview.",
    searchPlaceholder: "Search POs or suppliers…",
    emptyTitle: "Nothing awaiting payment",
    emptyDescription: "Every received purchase order is fully settled — record new receipts from the Purchases page.",
  },
  am: {
    openPos: "ክፍት የግዢ ትዕዛዞች",
    receivedPos: "የተቀበሉ የግዢ ትዕዛዞች",
    onOrder: "በትዕዛዝ ላይ",
    receivedValue: "የተቀበለ ዋጋ",
    title: "ያልተከፈሉ የግዢ ትዕዛዞች",
    description: "በአቅራቢ ክፍያዎች እስካሁን ያልተከፈለ የተቀበለ ዋጋ፣ በዋጋ የበለጠ መጀመሪያ።",
    outstandingTotal: "ያልተከፈለ ጠቅላላ: {total} · እስከ {date}",
    po: "PO",
    supplier: "አቅራቢ",
    outstanding: "ያልተከፈለ",
    awaitingPayment: "ክፍያ በመጠበቅ ላይ",
    day: "{count} ቀን",
    days: "{count} ቀን",
    statement: "ማስረጃ →",
    loadError: "የግዢ አጠቃላይ እይታን መጫን አልተሳካም።",
    searchPlaceholder: "POዎችን ወይም አቅራቢዎችን ፈልግ…",
    emptyTitle: "ለክፍያ የቀረ የለም",
    emptyDescription: "የተቀበለ የግዢ ትዕዛዝ በሙሉ ተከፍሏል — አዲስ ደረሰኞችን ከግዢ ገጽ ይመዝግቡ።",
  },
  om: {
    openPos: "Ajajawwan Bittaa Banaa",
    receivedPos: "Ajajawwan Bittaa Fudhataman",
    onOrder: "Ajaja irra jiru",
    receivedValue: "Gatii fudhatame",
    title: "Ajajawwan bittaa kaffalamuu hin qabne",
    description: "Gatii fudhatame kan kaffaltii dhiyeessitootaan ammaaf hin kaffalamne, kan gatii caalu dura.",
    outstandingTotal: "Kaffaltii hafe: {total} · hanga {date}",
    po: "PO",
    supplier: "Dhiyeessaa",
    outstanding: "Kan hafe",
    awaitingPayment: "Kaffaltii eegaa",
    day: "{count} guyyaa",
    days: "{count} guyyaa",
    statement: "Ibsa →",
    loadError: "Muldhata bittaa fiduu hin dandeenye.",
    searchPlaceholder: "PO yookaan dhiyeessitoota barbaadi…",
    emptyTitle: "Kaffaltii kan eegu hin jiru",
    emptyDescription: "Ajajni bittaa fudhatame hunda guutumaan kaffalameera — nagahee haaraa fuula Bittaa irraa galmeessi.",
  },
  ti: {
    openPos: "POታት ክፉታት",
    receivedPos: "POታት ዝተቐበሉ",
    onOrder: "ኣብ ትእዛዝ",
    receivedValue: "ዝተቐበለ ዋጋ",
    title: "ዘይተኸፍሉ ትእዛዛት ግዢ",
    description: "ብክፍሊት ኣቕረብቲ ገና ዘይተኸፍለ ዝተቐበለ ዋጋ፣ ዝዓበየ ዋጋ ቀዳም።",
    outstandingTotal: "ዘይተኸፍለ ጠቕላላ: {total} · ክሳብ {date}",
    po: "PO",
    supplier: "ኣቕረብቲ",
    outstanding: "ዘይተኸፍለ",
    awaitingPayment: "ክፍሊት ኣብ ምጽባይ",
    day: "{count} መዓልቲ",
    days: "{count} መዓልታት",
    statement: "መግለጺ →",
    loadError: "ኣጠቃላይ ትሕዝቶ ግዢ ክጽዕን ኣይተኻነልን።",
    searchPlaceholder: "POታት ወይ ኣቕረብቲ ድለ…",
    emptyTitle: "ንክፍሊት ዝተረፈ የለን",
    emptyDescription: "ኩሉ ዝተቐበልካዮ ትእዛዝ ግዢ ምሉእ ብምሉእ ተኸፊሉ — ሓድሽ ዕቑባት ካብ ገጽ ግዢ መዝግብ።",
  },
}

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
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data, isLoading, error, refetch } = useProcurementDashboard()

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <KPICard title={t.openPos} value={data?.open_pos ?? 0} icon={ClipboardList} />
        <KPICard title={t.receivedPos} value={data?.received_pos ?? 0} icon={PackageCheck} />
        <KPICard title={t.onOrder} value={formatCurrency(data?.on_order_value ?? 0)} icon={Truck} />
        <KPICard title={t.receivedValue} value={formatCurrency(data?.received_value ?? 0)} icon={Wallet} />
      </div>

      <GenericListPage
        title={t.title}
        description={`${t.description}${data ? ` ${t.outstandingTotal.replace("{total}", formatCurrency(data.total_outstanding)).replace("{date}", String(data.as_of))}` : ""}`}
        columns={[
          {
            key: "po_number", header: t.po,
            render: (r) => <span className="font-medium">{r.po_number}</span>,
          },
          {
            key: "supplier", header: t.supplier,
            render: (r) => r.supplier,
          },
          {
            key: "outstanding", header: t.outstanding,
            render: (r) => <span className="font-mono font-semibold tabular-nums">{formatCurrency(r.outstanding)}</span>,
          },
          {
            key: "days_outstanding", header: t.awaitingPayment,
            render: (r) => (
              <Badge variant={r.days_outstanding > 30 ? "destructive" : r.days_outstanding > 14 ? "warning" : "info"} size="default">
                {(r.days_outstanding === 1 ? t.day : t.days).replace("{count}", String(r.days_outstanding))}
              </Badge>
            ),
          },
          {
            key: "action", header: "",
            render: () => (
              <Button variant="ghost" size="sm" tabIndex={-1}>
                {t.statement}
              </Button>
            ),
          },
        ]}
        data={data?.unpaid_pos ?? []}
        keyExtractor={(r) => r.po_id}
        onRowClick={(r) => { if (r.supplier_id) router.push(`/inventory/suppliers/${r.supplier_id}/statement`) }}
        loading={isLoading}
        error={error ? t.loadError : undefined}
        onRetry={() => refetch()}
        searchPlaceholder={t.searchPlaceholder}
        emptyTitle={t.emptyTitle}
        emptyDescription={t.emptyDescription}
      />
    </div>
  )
}
