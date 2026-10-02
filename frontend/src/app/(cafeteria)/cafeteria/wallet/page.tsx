"use client"

import { GenericListPage } from "@/components/ui/generic-list-page"
import { useWalletTransactions } from "@/hooks/queries"
import { formatCurrency, toNumber } from "@/lib/currency"

export default function CafeteriaWalletPage() {
  // Read-only student wallet balances so the POS can validate wallet payments.
  // (POST /wallet/{id}/transactions stays finance-only by design.)
  const { data: raw, isLoading } = useWalletTransactions({ limit: 200 })

  const wallets = (raw || []).map((w: any) => ({
    id: w.id,
    student: w.student_name || w.student_id || "—",
    studentCode: w.student_id ? w.student_id.slice(0, 8) : "",
    balance: toNumber(w.balance),
  }))

  return (
    <GenericListPage
      title="Student Wallets" description="Wallet balances for cafeteria payments (read-only)"
      columns={[
        { key: "student", header: "Student", render: (w) => <span className="font-medium">{w.student}</span> },
        { key: "balance", header: "Balance", render: (w) => <span className="font-mono">{formatCurrency(w.balance)}</span> },
      ]}
      data={wallets} keyExtractor={(w) => w.id}
      loading={isLoading} emptyTitle="No wallets found"
    />
  )
}
