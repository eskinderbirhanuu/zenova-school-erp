"use client"

import { useRouter } from "next/navigation"
import { useMemo } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Badge } from "@/components/ui/badge"
import { useApAging } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    asOf: "As of {date} · Grand total payable:",
    past30: "{amount} past 30 days",
    title: "Accounts Payable Aging",
    description: "Received purchase orders by supplier, bucketed by days since goods receipt (0-30 / 31-60 / 61-90 / 90+)",
    supplier: "Supplier",
    poCount: "({count} PO)",
    current: "Current (0-30d)",
    d31_60: "31-60d",
    d61_90: "61-90d",
    d90plus: "90+ days",
    total: "Total",
    loadError: "Could not load the aging report.",
    searchPlaceholder: "Search suppliers…",
    emptyTitle: "No open payables",
    emptyDescription: "Nothing has been received from suppliers yet, or all received orders are settled.",
    days31_60: "31-60 days",
    days61_90: "61-90 days",
    grandTotal: "Grand total",
  },
  am: {
    asOf: "እስከ {date} · ጠቅላላ ተከፋይ:",
    past30: "{amount} ከ30 ቀናት በላይ",
    title: "የሚከፈል ሂሳብ እድሜ ትንተና",
    description: "የተቀበሉ የግዢ ትዕዛዞች በአቅራቢ የተከፋፈሉ፣ ከዕቃ መቀበል በኋላ በቀናት ቡድን (0-30 / 31-60 / 61-90 / 90+)",
    supplier: "አቅራቢ",
    poCount: "({count} የግዢ ትዕዛዝ)",
    current: "የአሁን (0-30 ቀናት)",
    d31_60: "31-60 ቀናት",
    d61_90: "61-90 ቀናት",
    d90plus: "ከ90 ቀናት በላይ",
    total: "ጠቅላላ",
    loadError: "የእድሜ ትንተና ሪፖርቱን መጫን አልተሳካም።",
    searchPlaceholder: "አቅራቢዎችን ፈልግ…",
    emptyTitle: "ክፍት ተከፋይ የለም",
    emptyDescription: "እስካሁን ከአቅራቢዎች ምንም አልተቀበለም፣ ወይም የተቀበሉት ትዕዛዞች በሙሉ ተከፍለዋል።",
    days31_60: "31-60 ቀናት",
    days61_90: "61-90 ቀናት",
    grandTotal: "ጠቅላላ ድምር",
  },
  om: {
    asOf: "Hanga {date} · Walumaagalatti kaffalamuu qabu:",
    past30: "{amount} guyyaa 30 darbee",
    title: "Hirmaannaa Umurii Kaffaltii",
    description: "Ajajawwan bittaa fudhataman dhiyeessaa dhiyeessaan, guyyoota fudhatama meeshaa irraa (0-30 / 31-60 / 61-90 / 90+)",
    supplier: "Dhiyeessaa",
    poCount: "({count} Ajaja Bittaa)",
    current: "Ammaa (0-30 guyyaa)",
    d31_60: "31-60 guyyaa",
    d61_90: "61-90 guyyaa",
    d90plus: "Guyyaa 90+",
    total: "Walumaagalatti",
    loadError: "Gabaasa hirmaannaa umurii fiduu hin dandeenye.",
    searchPlaceholder: "Dhiyeessitoota barbaadi…",
    emptyTitle: "Kaffaltiin banaa hin jiru",
    emptyDescription: "Ammaaf dhiyeessitoota irraa homaa hin fudhatamne, yookaan ajajawwan fudhataman hunda kaffalameera.",
    days31_60: "31-60 guyyaa",
    days61_90: "61-90 guyyaa",
    grandTotal: "Walumaagalatti Guutuu",
  },
  ti: {
    asOf: "ክሳብ {date} · ጠቕላላ ክኽፈል ዘለዎ:",
    past30: "{amount} ካብ 30 መዓልቲ ንላዕሊ",
    title: "ዕድሚ ሒሳብ ተኸፋሊ",
    description: "ዝተቐበሉ ትእዛዛት ዕድጊ ብኣቕረብቲ፣ ካብ መዓልቲ መቐበሊ ንድሕሪኡ ብመዓልትታት ዝተመደቡ (0-30 / 31-60 / 61-90 / 90+)",
    supplier: "ኣቕረብቲ",
    poCount: "({count} ትእዛዝ ዕድጊ)",
    current: "ሕሉፍ (0-30 መዓልቲ)",
    d31_60: "31-60 መዓልቲ",
    d61_90: "61-90 መዓልቲ",
    d90plus: "90+ መዓልቲ",
    total: "ጠቕላላ",
    loadError: "ሪፖርት ዕድሚ ክጽዓን ኣይተኻእለን።",
    searchPlaceholder: "ኣቕረብቲ ድለ…",
    emptyTitle: "ክፉታት ተኸፋሊ የለዉን",
    emptyDescription: "ክሳብ ሕጂ ካብ ኣቕረብቲ ዝተቐበለ የለን፣ ወይ ዝተቐበሉ ትእዛዛት ብምሉኡ ተኸፊሉ።",
    days31_60: "31-60 መዓልቲ",
    days61_90: "61-90 መዓልቲ",
    grandTotal: "ጠቕላላ ድምር",
  },
}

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
  const [lang] = useLang()
  const t = pick(COPY, lang)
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
          {t.asOf.replace("{date}", data?.as_of ?? "—")}
        </span>
        <span className="font-mono font-semibold text-foreground">{formatCurrency(grandTotal)}</span>
        {overdue > 0 && (
          <Badge variant="warning" size="default">
            {t.past30.replace("{amount}", formatCurrency(overdue))}
          </Badge>
        )}
      </div>
      <GenericListPage
        title={t.title}
        description={t.description}
        columns={[
          {
            key: "supplier",
            header: t.supplier,
            render: (r) => (
              <span className="font-medium">
                {r.supplier}
                <span className="ml-2 text-xs text-muted-foreground">{t.poCount.replace("{count}", String(r.po_count))}</span>
              </span>
            ),
          },
          { key: "current", header: t.current, render: (r) => money(r.current) },
          { key: "d31_60", header: t.d31_60, render: (r) => money(r.d31_60) },
          { key: "d61_90", header: t.d61_90, render: (r) => money(r.d61_90) },
          {
            key: "d90_plus", header: t.d90plus,
            render: (r) => (
              <span className={r.d90_plus > 0 ? "font-mono tabular-nums text-red-600 dark:text-red-400" : "font-mono tabular-nums"}>
                {formatCurrency(r.d90_plus || 0)}
              </span>
            ),
          },
          {
            key: "total", header: t.total,
            render: (r) => <span className="font-mono font-semibold tabular-nums">{formatCurrency(r.total)}</span>,
          },
        ]}
        data={rows}
        keyExtractor={(r) => r.supplier_id ?? r.supplier}
        onRowClick={(r) => { if (r.supplier_id) router.push(`/inventory/suppliers/${r.supplier_id}/statement`) }}
        loading={isLoading}
        error={error ? t.loadError : undefined}
        onRetry={() => refetch()}
        searchPlaceholder={t.searchPlaceholder}
        emptyTitle={t.emptyTitle}
        emptyDescription={t.emptyDescription}
      />
      {totals && rows.length > 0 && (
        <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
          <div className="rounded-lg border p-3">
            <div className="text-muted-foreground">{t.current}</div>
            <div className="font-mono font-semibold">{formatCurrency(totals.current)}</div>
          </div>
          <div className="rounded-lg border p-3">
            <div className="text-muted-foreground">{t.days31_60}</div>
            <div className="font-mono font-semibold">{formatCurrency(totals.d31_60)}</div>
          </div>
          <div className="rounded-lg border p-3">
            <div className="text-muted-foreground">{t.days61_90}</div>
            <div className="font-mono font-semibold">{formatCurrency(totals.d61_90)}</div>
          </div>
          <div className="rounded-lg border p-3">
            <div className="text-muted-foreground">{t.d90plus}</div>
            <div className="font-mono font-semibold">{formatCurrency(totals.d90_plus)}</div>
          </div>
          <div className="rounded-lg border bg-muted/40 p-3">
            <div className="text-muted-foreground">{t.grandTotal}</div>
            <div className="font-mono font-bold">{formatCurrency(grandTotal)}</div>
          </div>
        </div>
      )}
    </>
  )
}
