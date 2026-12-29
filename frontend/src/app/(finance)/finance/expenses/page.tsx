"use client"

import { GenericListPage } from "@/components/ui/generic-list-page"
import { useJournalEntries } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Expenses", subtitle: "Track school expenses and costs",
    date: "Date", description: "Description", category: "Category", amount: "Amount",
    empty: "No expenses found",
  },
  am: {
    title: "ወጪዎች", subtitle: "የትምህርት ቤት ወጪዎችን ክትትል ያድርጉ",
    date: "ቀን", description: "መግለጫ", category: "ምድብ", amount: "መጠን",
    empty: "ወጪዎች አልተገኙም",
  },
  om: {
    title: "Baasiiwwan", subtitle: "Baasiiwwan mana barumsaa hordofi",
    date: "Guyyaa", description: "Ibsa", category: "Ramaddii", amount: "Hamma",
    empty: "Baasiiwwan hin argamne",
  },
  ti: {
    title: "ወጻኢታት", subtitle: "ወጻኢታትን ወጻኢ ቤት ትምህርቲን ተኸታተል",
    date: "ዕለት", description: "መግለጺ", category: "ምድብ", amount: "መጠን",
    empty: "ወጻኢታት ኣይተረኽቡን",
  },
}

export default function ExpensesPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: entries, isLoading } = useJournalEntries({ limit: 100 } as any)

  const expenses = (entries || []).filter((e: any) => e.type === "expense" || e.entry_type === "expense")

  return (
    <GenericListPage
      title={t.title} description={t.subtitle}
      columns={[
        { key: "date", header: t.date, render: (e: any) => <span>{e.date || e.created_at?.slice(0, 10) || "\u2014"}</span> },
        { key: "desc", header: t.description, render: (e: any) => <span className="font-medium">{e.description || e.name || "\u2014"}</span> },
        { key: "category", header: t.category, render: (e: any) => <span>{e.category || "\u2014"}</span> },
        { key: "amount", header: t.amount, render: (e: any) => <span className="font-mono text-red-600 dark:text-red-400 tabular-nums">{formatCurrency(e.amount || 0)}</span> },
      ]}
      data={expenses} keyExtractor={(e: any) => e.id}
      loading={isLoading} emptyTitle={t.empty}
    />
  )
}
