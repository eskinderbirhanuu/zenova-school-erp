"use client"

import { GenericListPage } from "@/components/ui/generic-list-page"
import { useCafeteriaOrders } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Sales", description: "Track cafeteria sales transactions",
    date: "Date", product: "Product", qty: "Qty", total: "Total", payment: "Payment",
    emptyTitle: "No sales records",
  },
  am: {
    title: "ሽያጮች", description: "የካፊቴሪያ ሽያጭ ግብይቶችን ይከታተሉ",
    date: "ቀን", product: "ምርት", qty: "ብዛት", total: "ጠቅላላ", payment: "ክፍያ",
    emptyTitle: "የሽያጭ መዝገቦች የሉም",
  },
  om: {
    title: "Gurgurtaa", description: "Sochii gurgurtaa kafiteeriyaa hordofaa",
    date: "Guyyaa", product: "Oomisha", qty: "Baay'ina", total: "Waliigala", payment: "Kaffaltii",
    emptyTitle: "Galmeewwan gurgurtaa hin jiran",
  },
  ti: {
    title: "መሸጣታት", description: "ናይ ካፊቴርያ መሸጣ ግብይታት ተኸታተል",
    date: "ዕለት", product: "ምርቲ", qty: "ብዝሒ", total: "ጠቕላላ", payment: "ክፍሊት",
    emptyTitle: "መዝገብ መሸጣ የለን",
  },
}

export default function CafeteriaSalesPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: sales, isLoading } = useCafeteriaOrders({ limit: 100 })

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "date", header: t.date, render: (s: any) => <span>{s.date || s.created_at?.slice(0, 10) || "\u2014"}</span> },
        { key: "product", header: t.product, render: (s: any) => <span className="font-medium">{s.product_name || s.name || "\u2014"}</span> },
        { key: "qty", header: t.qty, render: (s: any) => <span>{s.quantity || 1}</span> },
        { key: "total", header: t.total, render: (s: any) => <span className="font-mono tabular-nums">{formatCurrency(s.total || s.amount || 0)}</span> },
        { key: "payment", header: t.payment, render: (s: any) => <span>{s.payment_method || "\u2014"}</span> },
      ]}
      data={sales || []} keyExtractor={(s) => s.id}
      loading={isLoading} emptyTitle={t.emptyTitle}
    />
  )
}
