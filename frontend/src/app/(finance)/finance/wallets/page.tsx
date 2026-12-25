"use client"

import { useState } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useWalletTransactions } from "@/hooks/queries"
import { TokenBadge } from "@/components/ui/token-badge"
import { formatCurrency } from "@/lib/currency"
import { timeAgo } from "@/lib/time-ago"

export default function FinanceWalletsPage() {
  const [search, setSearch] = useState("")
  const { data: raw, isLoading } = useWalletTransactions({ limit: 200, group_by: "student" })

  const wallets = (raw || []).map((w: any) => ({
    id: w.id,
    user: w.student_name || w.user_name || w.user || "—",
    type: w.account_type || w.type || "Student",
    balance: w.balance ?? 0,
    status: w.status || "active",
    lastTxn: w.last_transaction_date || w.last_txn || w.date || "—",
  }))

  const filtered = wallets.filter((w: any) => !search || w.user?.toLowerCase().includes(search.toLowerCase()))

  return (
    <GenericListPage
      title="Wallets" description="Manage digital wallets across users"
      columns={[
        { key: "user", header: "User", render: (w) => <span className="font-medium">{w.user}</span> },
        { key: "type", header: "Type", render: (w) => <TokenBadge variant="info">{w.type}</TokenBadge> },
        { key: "balance", header: "Balance", render: (w) => <span className="font-mono tabular-nums">{formatCurrency(w.balance)}</span> },
        { key: "lastTxn", header: "Last Activity", render: (w) => <span className="text-muted-foreground whitespace-nowrap">{timeAgo(w.lastTxn)}</span> },
      ]}
      data={filtered} keyExtractor={(w) => w.id}
      loading={isLoading} searchPlaceholder="Search user..." onSearch={setSearch}
      emptyTitle="No wallets found"
    />
  )
}
