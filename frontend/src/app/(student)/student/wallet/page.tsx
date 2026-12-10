"use client"

import { GenericListPage } from "@/components/ui/generic-list-page"
import { useMyWalletTransactions } from "@/hooks/queries"

export default function StudentWalletPage() {
  const { data: txns, isLoading: loading } = useMyWalletTransactions({ limit: 200 })

  const normalized = (txns ?? []).map((t: any) => ({
    id: t.id,
    date: t.created_at ? new Date(t.created_at).toLocaleDateString() : "—",
    description: t.description || t.reason || "Transaction",
    amount: Math.abs(t.amount || 0),
    balance: t.balance_after || t.running_balance || 0,
    type: t.transaction_type || (t.amount >= 0 ? "credit" : "debit"),
  }))

  return (
    <GenericListPage
      title="My Wallet" description="View your wallet balance and transactions"
      columns={[
        { key: "date", header: "Date", render: (t) => <span className="text-muted-foreground">{t.date}</span> },
        { key: "desc", header: "Description", render: (t) => <span className="font-medium">{t.description}</span> },
        { key: "amount", header: "Amount", render: (t) => <span className={`font-mono ${t.type === "credit" ? "text-green-600" : "text-red-600"}`}>{t.type === "credit" ? "+" : "-"}Br {t.amount.toFixed(2)}</span> },
        { key: "balance", header: "Balance", render: (t) => <span className="font-mono">Br {t.balance.toFixed(2)}</span> },
      ]}
      data={normalized} keyExtractor={(t) => t.id}
      loading={loading} emptyTitle="No transactions"
    />
  )
}
