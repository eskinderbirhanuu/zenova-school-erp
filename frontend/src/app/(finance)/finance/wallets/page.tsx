"use client"

import { useState } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useWalletTransactions } from "@/hooks/queries"
import { TokenBadge } from "@/components/ui/token-badge"
import { formatCurrency } from "@/lib/currency"
import { timeAgo } from "@/lib/time-ago"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Wallets", description: "Manage digital wallets across users",
    user: "User", type: "Type", balance: "Balance", lastActivity: "Last Activity",
    searchPlaceholder: "Search user...", emptyTitle: "No wallets found",
  },
  am: {
    title: "ቦርሳዎች", description: "የተጠቃሚዎችን ዲጂታል ቦርሳዎች ያስተዳድሩ",
    user: "ተጠቃሚ", type: "ዓይነት", balance: "ቀሪ ሂሳብ", lastActivity: "የመጨረሻ እንቅስቃሴ",
    searchPlaceholder: "ተጠቃሚ ፈልግ...", emptyTitle: "ቦርሳዎች አልተገኙም",
  },
  om: {
    title: "Boorsaawwan", description: "Boorsaawwan dijitaalaa fayyadamtootaa bulchi",
    user: "Fayyadamaa", type: "Gosa", balance: "Baqii", lastActivity: "Sochii Dhumaa",
    searchPlaceholder: "Fayyadamaa barbaadi...", emptyTitle: "Boorsaawwan hin argamne",
  },
  ti: {
    title: "ቦርሳታት", description: "ናይ ዲጂታል ቦርሳታት ኣብ መንጎ ተጠቃሚታት ኣካይድ",
    user: "ተጠቃሚ", type: "ዓይነት", balance: "ቀሪ ሒሳብ", lastActivity: "መወዳእታ ንግደት",
    searchPlaceholder: "ተጠቃሚ ድለስ...", emptyTitle: "ቦርሳታት ኣይተረኽቡን",
  },
}

export default function FinanceWalletsPage() {
  const [search, setSearch] = useState("")
  const [lang] = useLang()
  const t = pick(COPY, lang)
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
      title={t.title} description={t.description}
      columns={[
        { key: "user", header: t.user, render: (w) => <span className="font-medium">{w.user}</span> },
        { key: "type", header: t.type, render: (w) => <TokenBadge variant="info">{w.type}</TokenBadge> },
        { key: "balance", header: t.balance, render: (w) => <span className="font-mono tabular-nums">{formatCurrency(w.balance)}</span> },
        { key: "lastTxn", header: t.lastActivity, render: (w) => <span className="text-muted-foreground whitespace-nowrap">{timeAgo(w.lastTxn)}</span> },
      ]}
      data={filtered} keyExtractor={(w) => w.id}
      loading={isLoading} searchPlaceholder={t.searchPlaceholder} onSearch={setSearch}
      emptyTitle={t.emptyTitle}
    />
  )
}
