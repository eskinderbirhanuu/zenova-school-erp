"use client"

import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useBudgets } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Budgets", description: "Manage departmental budgets",
    budget: "Budget", allocated: "Allocated", spent: "Spent", remaining: "Remaining", status: "Status",
    empty: "No budgets found",
  },
  am: {
    title: "በጀቶች", description: "የክፍል በጀቶች አስተዳድር",
    budget: "በጀት", allocated: "የተመደበ", spent: "የወጣ", remaining: "ቀሪ", status: "ሁኔታ",
    empty: "በጀቶች አልተገኙም",
  },
  om: {
    title: "Baajatawwan", description: "Baajatawwan muummee bulchi",
    budget: "Baajata", allocated: "Ramadame", spent: "Bahe", remaining: "Hafe", status: "Haala",
    empty: "Baajatawwan hin argamne",
  },
  ti: {
    title: "ባጀታት", description: "ባጀታት ክፍልታት ኣመሓድር",
    budget: "ባጀት", allocated: "ዝተመደበ", spent: "ዝወጸ", remaining: "ቀሪ", status: "ኩነታት",
    empty: "ባጀታት ኣይተረኽቡን",
  },
}

export default function BudgetsPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: budgets, isLoading } = useBudgets({ limit: 100 } as any)

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "name", header: t.budget, render: (b: any) => <span className="font-medium">{b.name || b.department || "\u2014"}</span> },
        { key: "allocated", header: t.allocated, render: (b: any) => <span className="font-mono tabular-nums">{formatCurrency(b.allocated || b.amount || 0)}</span> },
        { key: "spent", header: t.spent, render: (b: any) => <span className="font-mono text-red-600 dark:text-red-400 tabular-nums">{formatCurrency(b.spent || 0)}</span> },
        { key: "remaining", header: t.remaining, render: (b: any) => <span className="font-mono text-green-600 dark:text-green-400 tabular-nums">{formatCurrency((b.allocated || b.amount || 0) - (b.spent || 0))}</span> },
        { key: "status", header: t.status, render: (b: any) => <StatusBadge status={b.status || "active"} /> },
      ]}
      data={budgets || []} keyExtractor={(b: any) => b.id}
      loading={isLoading} emptyTitle={t.empty}
    />
  )
}
