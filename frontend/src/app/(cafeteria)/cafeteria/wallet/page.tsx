"use client"

import { GenericListPage } from "@/components/ui/generic-list-page"
import { useWalletTransactions } from "@/hooks/queries"
import { formatCurrency, toNumber } from "@/lib/currency"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Student Wallets", description: "Wallet balances for cafeteria payments (read-only)",
    student: "Student", balance: "Balance", emptyTitle: "No wallets found",
  },
  am: {
    title: "የተማሪ ዋሌቶች", description: "ለካፊቴሪያ ክፍያዎች የዋሌት ቀሪ ሂሳቦች (ተነባቢ ብቻ)",
    student: "ተማሪ", balance: "ቀሪ ሂሳብ", emptyTitle: "ዋሌቶች አልተገኙም",
  },
  om: {
    title: "Waaleettii Barattootaa", description: "Baqii waaleettii kaffaltii kafiteeriyaaf (dubbisaa qofa)",
    student: "Barataa", balance: "Baqii", emptyTitle: "Waaleettiin hin argamne",
  },
  ti: {
    title: "ዋሌታት ተማሃሮ", description: "ናይ ዋሌት ሚዛናት ንክፍሊታት ካፊቴርያ (ንምንባብ ጥራይ)",
    student: "ተማሃሪ", balance: "ሚዛን", emptyTitle: "ዋሌታት ኣይተረኽቡን",
  },
}

export default function CafeteriaWalletPage() {
  // Read-only student wallet balances so the POS can validate wallet payments.
  // (POST /wallet/{id}/transactions stays finance-only by design.)
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: raw, isLoading } = useWalletTransactions({ limit: 200 })

  const wallets = (raw || []).map((w: any) => ({
    id: w.id,
    student: w.student_name || w.student_id || "—",
    studentCode: w.student_id ? w.student_id.slice(0, 8) : "",
    balance: toNumber(w.balance),
  }))

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "student", header: t.student, render: (w) => <span className="font-medium">{w.student}</span> },
        { key: "balance", header: t.balance, render: (w) => <span className="font-mono">{formatCurrency(w.balance)}</span> },
      ]}
      data={wallets} keyExtractor={(w) => w.id}
      loading={isLoading} emptyTitle={t.emptyTitle}
    />
  )
}
