"use client"

import { GenericListPage } from "@/components/ui/generic-list-page"
import { TokenBadge } from "@/components/ui/token-badge"
import { Wallet, ShieldCheck } from "lucide-react"
import { useWalletTransactions } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"
import { timeAgo } from "@/lib/time-ago"

function amountVariant(type: string): "success" | "destructive" {
  return type === "credit" ? "success" : "destructive"
}

export default function ParentWalletPage() {
  const { data: rawTxns, isLoading: loading } = useWalletTransactions({ limit: 200 })

  const txns = (rawTxns ?? []).map((t: any) => {
    const amount = Number(t.amount) || 0
    const type = t.type || (amount >= 0 ? "credit" : "debit")
    return {
      id: t.id,
      date: t.date || t.transaction_date || t.created_at || "—",
      description: t.description || t.narration || "—",
      amount: Math.abs(amount),
      balance: Number(t.balance) || 0,
      type,
    }
  })

  const balance = txns.length > 0 ? txns[0].balance : 0
  const maskedRef = txns.length > 0 ? String(txns[0].id).padEnd(16, "•").slice(0, 16) : "•••• •••• •••• ••••"

  return (
    <div className="space-y-6">
      {/* ZENOVA school card — token gradient, theme-safe (solid, no glass) */}
      <div className="relative mx-auto w-full max-w-md overflow-hidden rounded-2xl bg-gradient-to-br from-primary via-primary/90 to-violet-900 p-6 text-primary-foreground shadow-xl">
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-14 -left-6 h-44 w-44 rounded-full bg-white/5" aria-hidden="true" />
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-widest opacity-80">ZENOVA School Wallet</span>
          <Wallet className="h-5 w-5 opacity-90" aria-hidden="true" />
        </div>
        <p className="mt-6 text-3xl font-bold tabular-nums tracking-tight">{formatCurrency(balance)}</p>
        <p className="mt-1 text-xs opacity-75" title="Latest balance from your transactions">
          Available balance
        </p>
        <div className="mt-6 flex items-center justify-between">
          <span className="font-mono text-sm tracking-[0.2em] opacity-90">{maskedRef}</span>
          <span className="inline-flex items-center gap-1 text-xs font-medium">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Secured
          </span>
        </div>
      </div>

      <GenericListPage
        title="Transactions" description="Every credit and debit on your wallet"
        columns={[
          { key: "date", header: "Date", render: (t) => <span className="text-muted-foreground whitespace-nowrap" title={t.date}>{timeAgo(t.date)}</span> },
          { key: "desc", header: "Description", render: (t) => <span className="font-medium">{t.description}</span> },
          {
            key: "amount",
            header: "Amount",
            render: (t) => <TokenBadge variant={amountVariant(t.type)}>{t.type === "credit" ? "+" : "−"}{formatCurrency(t.amount)}</TokenBadge>,
          },
          { key: "balance", header: "Balance", render: (t) => <span className="font-mono text-xs tabular-nums">{formatCurrency(t.balance)}</span> },
        ]}
        data={txns} keyExtractor={(t) => t.id}
        loading={loading} emptyTitle="No transactions"
        emptyDescription="Wallet activity will appear here once the school posts fees or payments."
      />
    </div>
  )
}
