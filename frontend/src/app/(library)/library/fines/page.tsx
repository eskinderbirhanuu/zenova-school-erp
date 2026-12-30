"use client"

import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useLibraryFines } from "@/hooks/queries"
import { formatCurrency, toNumber } from "@/lib/currency"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Fines", description: "Manage library late fees",
    member: "Member", book: "Book", days: "Days Overdue", amount: "Amount", status: "Status",
    emptyTitle: "No fines",
  },
  am: {
    title: "የመዘግየት ክፍያዎች", description: "የቤተ መጻሕፍት መዘግየት ክፍያዎችን ያስተዳድሩ",
    member: "አባል", book: "መጽሐፍ", days: "የዘገዩት ቀናት", amount: "መጠን", status: "ሁኔታ",
    emptyTitle: "ቅጣት የለም",
  },
  om: {
    title: "Adabbii", description: "Adabbii yeroo darbee mana kitaabaa bulchi",
    member: "Miseensa", book: "Kitaaba", days: "Guyyaawwan Ture", amount: "Gatii", status: "Haala",
    emptyTitle: "Adabbii hin jiru",
  },
  ti: {
    title: "መቕጻዕቲ", description: "ናይ ቤተ መጻሕፍቲ ናይ መደናጊይ ክፍሊት ኣስተዳድር",
    member: "ኣባል", book: "መጽሓፍ", days: "ዝደናገዩ መዓልታት", amount: "መጠን", status: "ኩነታት",
    emptyTitle: "መቕጻዕቲ የለን",
  },
}

export default function LibraryFinesPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: fines, isLoading: loading } = useLibraryFines({ limit: 200 })

  const normalized = (fines ?? []).map((f: any) => ({
    id: f.id,
    member: f.member_name || "—",
    book: f.book_title || "—",
    days: f.days_overdue || 0,
    amount: toNumber(f.amount),
    status: f.status || "unpaid",
  }))

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "member", header: t.member, render: (f) => <span className="font-medium">{f.member}</span> },
        { key: "book", header: t.book, render: (f) => <span className="text-muted-foreground">{f.book}</span> },
        { key: "days", header: t.days, render: (f) => <span>{f.days}</span> },
        { key: "amount", header: t.amount, render: (f) => <span className="font-mono font-medium text-red-600">{formatCurrency(f.amount)}</span> },
        { key: "status", header: t.status, render: (f) => <StatusBadge status={f.status} /> },
      ]}
      data={normalized} keyExtractor={(f) => f.id}
      loading={loading} emptyTitle={t.emptyTitle}
    />
  )
}
