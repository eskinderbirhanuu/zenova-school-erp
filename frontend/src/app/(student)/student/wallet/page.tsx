"use client"

import { GenericListPage } from "@/components/ui/generic-list-page"
import { useMyWalletTransactions } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "My Wallet", description: "View your wallet balance and transactions",
    date: "Date", descriptionCol: "Description", amount: "Amount", balance: "Balance",
    transaction: "Transaction", empty: "No transactions",
  },
  am: {
    title: "የእኔ ዋሌት", description: "የዋሌት ቀሪ ሂሳብዎን እና ግብይቶችን ይመልከቱ",
    date: "ቀን", descriptionCol: "መግለጫ", amount: "መጠን", balance: "ቀሪ ሂሳብ",
    transaction: "ግብይት", empty: "ምንም ግብይት የለም",
  },
  om: {
    title: "Waaletii Koo", description: "Baqii waaletii keessan fi dabarsifama ilaalaa",
    date: "Guyyaa", descriptionCol: "Ibsa", amount: "Hamma", balance: "Baqii",
    transaction: "Dabarsifama", empty: "Dabarsifamni hin jiru",
  },
  ti: {
    title: "ዋሌትየይ", description: "ቀሪ ሂሳብ ዋሌትኩምን ግብይታትኩምን ርእዩ",
    date: "ዕለት", descriptionCol: "መግለጺ", amount: "መጠን", balance: "ቀሪ ሂሳብ",
    transaction: "ግብይት", empty: "ግብይት የለን",
  },
}

export default function StudentWalletPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: txns, isLoading: loading } = useMyWalletTransactions({ limit: 200 })

  const normalized = (txns ?? []).map((tx: any) => ({
    id: tx.id,
    date: tx.created_at ? new Date(tx.created_at).toLocaleDateString() : "—",
    description: tx.description || tx.reason || t.transaction,
    amount: Math.abs(tx.amount || 0),
    balance: tx.balance_after || tx.running_balance || 0,
    type: tx.transaction_type || (tx.amount >= 0 ? "credit" : "debit"),
  }))

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "date", header: t.date, render: (tx) => <span className="text-muted-foreground">{tx.date}</span> },
        { key: "desc", header: t.descriptionCol, render: (tx) => <span className="font-medium">{tx.description}</span> },
        { key: "amount", header: t.amount, render: (tx) => <span className={`font-mono ${tx.type === "credit" ? "text-green-600" : "text-red-600"}`}>{tx.type === "credit" ? "+" : "-"}Br {tx.amount.toFixed(2)}</span> },
        { key: "balance", header: t.balance, render: (tx) => <span className="font-mono">Br {tx.balance.toFixed(2)}</span> },
      ]}
      data={normalized} keyExtractor={(tx) => tx.id}
      loading={loading} emptyTitle={t.empty}
    />
  )
}
