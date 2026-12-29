"use client"

import { GenericListPage } from "@/components/ui/generic-list-page"
import { TokenBadge } from "@/components/ui/token-badge"
import { Wallet, ShieldCheck } from "lucide-react"
import { useWalletTransactions } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"
import { timeAgo } from "@/lib/time-ago"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    walletTitle: "ZENOVA School Wallet",
    balanceTitle: "Latest balance from your transactions",
    availableBalance: "Available balance",
    secured: "Secured",
    title: "Transactions",
    description: "Every credit and debit on your wallet",
    date: "Date",
    descriptionCol: "Description",
    amount: "Amount",
    balance: "Balance",
    emptyTitle: "No transactions",
    emptyDescription: "Wallet activity will appear here once the school posts fees or payments.",
  },
  am: {
    walletTitle: "ZENOVA የትምህርት ቤት ዋሌት",
    balanceTitle: "ከግብይቶችዎ የቅርብ ቀሪ ሂሳብ",
    availableBalance: "ገንዘብ ቀሪ ሂሳብ",
    secured: "ተመስግኗል",
    title: "ግብይቶች",
    description: "በዋሌትዎ ላይ ያሉ ሁሉም ገቢና ወጪ",
    date: "ቀን",
    descriptionCol: "መግለጫ",
    amount: "መጠን",
    balance: "ቀሪ ሂሳብ",
    emptyTitle: "ግብይቶች የሉም",
    emptyDescription: "ትምህርት ቤቱ የትምህርት ክፍያ ወይም ክፍያ ሲመዘግብ የዋሌት እንቅስቃሴ እዚህ ይታያል።",
  },
  om: {
    walletTitle: "ZENOVA Wallet Mana Barumsaa",
    balanceTitle: "Baqii dhiyoo kan galmeewwan kee irraa",
    availableBalance: "Baqii argamu",
    secured: "Eegameera",
    title: "Galmeewwan",
    description: "Liqii fi baasii hunda wallet kee irra jiru",
    date: "Guyyaa",
    descriptionCol: "Ibsa",
    amount: "Hamma",
    balance: "Baqii",
    emptyTitle: "Galmeewwan hin jiru",
    emptyDescription: "Mana barumsaan kaffaltii yookaan kaffaltii yeroo galmeessu sochii wallet asitti mul'ata.",
  },
  ti: {
    walletTitle: "ZENOVA ዋሌት ቤት ትምህርቲ",
    balanceTitle: "ካብ ግብይታትካ እቲ ናይ መወዳእታ ቀሪ ሂሳብ",
    availableBalance: "ዝርከብ ቀሪ ሂሳብ",
    secured: "ውሑስ",
    title: "ግብይታት",
    description: "ኩሉ ኣታዊን ወጻኢን ኣብ ዋሌትካ",
    date: "መዓልቲ",
    descriptionCol: "መግለጺ",
    amount: "መጠን",
    balance: "ቀሪ ሂሳብ",
    emptyTitle: "ግብይታት የለዉን",
    emptyDescription: "ምስ ቤት ትምህርቲ ክፍሊት ወይ ክፍሊት ምስ ኣስፈረ ንጥፈት ዋሌት ኣብዚ ክትርአ እዩ።",
  },
}

function amountVariant(type: string): "success" | "destructive" {
  return type === "credit" ? "success" : "destructive"
}

export default function ParentWalletPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: rawTxns, isLoading: loading } = useWalletTransactions({ limit: 200 })

  const txns = (rawTxns ?? []).map((tx: any) => {
    const amount = Number(tx.amount) || 0
    const type = tx.type || (amount >= 0 ? "credit" : "debit")
    return {
      id: tx.id,
      date: tx.date || tx.transaction_date || tx.created_at || "—",
      description: tx.description || tx.narration || "—",
      amount: Math.abs(amount),
      balance: Number(tx.balance) || 0,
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
          <span className="text-xs font-semibold uppercase tracking-widest opacity-80">{t.walletTitle}</span>
          <Wallet className="h-5 w-5 opacity-90" aria-hidden="true" />
        </div>
        <p className="mt-6 text-3xl font-bold tabular-nums tracking-tight">{formatCurrency(balance)}</p>
        <p className="mt-1 text-xs opacity-75" title={t.balanceTitle}>
          {t.availableBalance}
        </p>
        <div className="mt-6 flex items-center justify-between">
          <span className="font-mono text-sm tracking-[0.2em] opacity-90">{maskedRef}</span>
          <span className="inline-flex items-center gap-1 text-xs font-medium">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> {t.secured}
          </span>
        </div>
      </div>

      <GenericListPage
        title={t.title} description={t.description}
        columns={[
          { key: "date", header: t.date, render: (tx) => <span className="text-muted-foreground whitespace-nowrap" title={tx.date}>{timeAgo(tx.date)}</span> },
          { key: "desc", header: t.descriptionCol, render: (tx) => <span className="font-medium">{tx.description}</span> },
          {
            key: "amount",
            header: t.amount,
            render: (tx) => <TokenBadge variant={amountVariant(tx.type)}>{tx.type === "credit" ? "+" : "−"}{formatCurrency(tx.amount)}</TokenBadge>,
          },
          { key: "balance", header: t.balance, render: (tx) => <span className="font-mono text-xs tabular-nums">{formatCurrency(tx.balance)}</span> },
        ]}
        data={txns} keyExtractor={(tx) => tx.id}
        loading={loading} emptyTitle={t.emptyTitle}
        emptyDescription={t.emptyDescription}
      />
    </div>
  )
}
