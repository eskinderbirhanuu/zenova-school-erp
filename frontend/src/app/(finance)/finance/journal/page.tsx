"use client"

import { GenericListPage } from "@/components/ui/generic-list-page"
import { useJournalEntries } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Journal Entries", subtitle: "Double-entry accounting journal",
    date: "Date", account: "Account", debit: "Debit", credit: "Credit", description: "Description",
    empty: "No journal entries",
  },
  am: {
    title: "የጆርናል ማስገቢያዎች", subtitle: "ባለሁለት ጎን የሂሳብ መዝገብ ጆርናል",
    date: "ቀን", account: "ሂሳብ", debit: "ዴቢት", credit: "ክሬዲት", description: "መግለጫ",
    empty: "የጆርናል ማስገቢያዎች የሉም",
  },
  om: {
    title: "Galmeewwan Joornaalaa", subtitle: "Joornaala herregaa galmee lamaa",
    date: "Guyyaa", account: "Herrega", debit: "Deebitii", credit: "Kirediitii", description: "Ibsa",
    empty: "Galmeewwan joornaalaa hin jiran",
  },
  ti: {
    title: "ኣታዊታት ጆርናል", subtitle: "ጆርናል ሒሳብ ክልተ ጎኒ",
    date: "ዕለት", account: "ሒሳብ", debit: "ዴቢት", credit: "ክሬዲት", description: "መግለጺ",
    empty: "ኣታዊታት ጆርናል የለዉን",
  },
}

export default function JournalPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: entries, isLoading } = useJournalEntries({ limit: 200 } as any)

  const normalized = (entries || []).map((e: any) => ({
    id: e.id,
    date: e.date || e.entry_date?.split("T")[0] || "—",
    account: e.account_name || e.account || "—",
    debit: e.debit ?? 0,
    credit: e.credit ?? 0,
    description: e.description || "—",
  }))

  return (
    <GenericListPage
      title={t.title} description={t.subtitle}
      columns={[
        { key: "date", header: t.date, render: (e: any) => <span className="text-muted-foreground">{e.date}</span> },
        { key: "account", header: t.account, render: (e: any) => <span className="font-medium">{e.account}</span> },
        { key: "debit", header: t.debit, render: (e: any) => <span className="font-mono text-red-600 dark:text-red-400">{e.debit ? formatCurrency(e.debit) : "\u2014"}</span> },
        { key: "credit", header: t.credit, render: (e: any) => <span className="font-mono text-green-600 dark:text-green-400">{e.credit ? formatCurrency(e.credit) : "\u2014"}</span> },
        { key: "desc", header: t.description, render: (e: any) => <span className="text-muted-foreground max-w-[200px] truncate block">{e.description}</span> },
      ]}
      data={normalized} keyExtractor={(e: any) => e.id}
      loading={isLoading} emptyTitle={t.empty}
    />
  )
}
