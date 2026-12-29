"use client"

import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useInvoices } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Billing", description: "Manage student billing and fee structures",
    student: "Student", feeType: "Fee Type", amount: "Amount", dueDate: "Due Date", status: "Status",
    empty: "No billing records",
  },
  am: {
    title: "ክፍያዎች", description: "የተማሪ ክፍያና የክፍያ አወቃቀር አስተዳድር",
    student: "ተማሪ", feeType: "የክፍያ ዓይነት", amount: "መጠን", dueDate: "የመክፈያ ቀን", status: "ሁኔታ",
    empty: "የክፍያ መዝገቦች የሉም",
  },
  om: {
    title: "Kaffaltii", description: "Kaffaltii barataa fi caasaa kaffaltii bulchi",
    student: "Barataa", feeType: "Gosa Kaffaltii", amount: "Hamma", dueDate: "Guyyaa Kaffaltii", status: "Haala",
    empty: "Galmeewwan kaffaltii hin jiran",
  },
  ti: {
    title: "ኽፍሊታት", description: "ክፍያ ተማሃሮን ኣቃውማ ክፍሊን ኣመሓድር",
    student: "ተማሃራይ", feeType: "ዓይነት ክፍሊ", amount: "መጠን", dueDate: "ዕለት ክፍሊ", status: "ኩነታት",
    empty: "ናይ ክፍሊ መዝገባት የለዉን",
  },
}

export default function BillingPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: invoices, isLoading } = useInvoices({ limit: 100 } as any)

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "student", header: t.student, render: (b: any) => <span className="font-medium">{b.student_name || "\u2014"}</span> },
        { key: "fee", header: t.feeType, render: (b: any) => <span>{b.fee_type || b.description || "\u2014"}</span> },
        { key: "amount", header: t.amount, render: (b: any) => <span className="font-mono tabular-nums">{formatCurrency(b.total_amount || b.amount || 0)}</span> },
        { key: "due", header: t.dueDate, render: (b: any) => <span className="text-muted-foreground">{b.due_date || "\u2014"}</span> },
        { key: "status", header: t.status, render: (b: any) => <StatusBadge status={b.status || "pending"} /> },
      ]}
      data={invoices || []} keyExtractor={(b: any) => b.id}
      loading={isLoading} emptyTitle={t.empty}
    />
  )
}
