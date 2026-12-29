"use client"

import { GenericListPage } from "@/components/ui/generic-list-page"
import { useJournalEntries } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "General Ledger", description: "Double-entry accounting ledger",
    date: "Date", account: "Account", debit: "Debit", credit: "Credit", description_col: "Description",
    emptyTitle: "No ledger entries",
  },
  am: {
    title: "ዋና የሂሳብ ደብተር", description: "ባለሁለት መዝገብ የሂሳብ ደብተር",
    date: "ቀን", account: "ሂሳብ", debit: "ዴቢት", credit: "ክሬዲት", description_col: "መግለጫ",
    emptyTitle: "የሂሳብ ደብተር መዝገቦች የሉም",
  },
  om: {
    title: "Galmee Herrega Waliigalaa", description: "Galmee herrega galmee lamaggadii",
    date: "Guyyaa", account: "Herrega", debit: "Deebitii", credit: "Kireeditii", description_col: "Ibsa",
    emptyTitle: "Galmeewwan galmee herregaa hin jiran",
  },
  ti: {
    title: "ዋና መዝገብ ሒሳብ", description: "መዝገብ ሒሳብ ክልተ ጎኒ",
    date: "ዕለት", account: "ሒሳብ", debit: "ዴቢት", credit: "ክሬዲት", description_col: "መግለጺ",
    emptyTitle: "ኣታዊታት መዝገብ ሒሳብ የለዉን",
  },
}

export default function LedgerPage() {
  const { data: entries, isLoading } = useJournalEntries({ limit: 100 } as any)
  const [lang] = useLang()
  const t = pick(COPY, lang)

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "date", header: t.date, render: (e: any) => <span>{e.date || e.created_at?.slice(0, 10) || "\u2014"}</span> },
        { key: "account", header: t.account, render: (e: any) => <span className="font-medium">{e.account_name || e.account_code || "\u2014"}</span> },
        { key: "debit", header: t.debit, render: (e: any) => <span className="font-mono text-red-600 dark:text-red-400">{e.debit ? formatCurrency(e.debit) : "\u2014"}</span> },
        { key: "credit", header: t.credit, render: (e: any) => <span className="font-mono text-green-600 dark:text-green-400">{e.credit ? formatCurrency(e.credit) : "\u2014"}</span> },
        { key: "desc", header: t.description_col, render: (e: any) => <span className="text-muted-foreground max-w-[200px] truncate block">{e.description || "\u2014"}</span> },
      ]}
      data={entries || []} keyExtractor={(e: any) => e.id}
      loading={isLoading} emptyTitle={t.emptyTitle}
    />
  )
}
