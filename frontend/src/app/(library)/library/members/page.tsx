"use client"

import { useState } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useLibraryMembers } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Members", description: "Manage library members",
    name: "Name", email: "Email", since: "Member Since", borrowed: "Borrowed", status: "Status",
    searchPlaceholder: "Search by name or email...", emptyTitle: "No members found",
  },
  am: {
    title: "አባላት", description: "የቤተ መጻሕፍት አባላትን ያስተዳድሩ",
    name: "ስም", email: "ኢሜይል", since: "አባል ከሆነበት", borrowed: "የተዋሱ", status: "ሁኔታ",
    searchPlaceholder: "በስም ወይም በኢሜይል ፈልግ...", emptyTitle: "አባላት አልተገኙም",
  },
  om: {
    title: "Miseensota", description: "Miseensota mana kitaabaa bulchi",
    name: "Maqaa", email: "Imeelii", since: "Miseensa Eegale", borrowed: "Liqeeffatan", status: "Haala",
    searchPlaceholder: "Maqaa yookaan imeeliin barbaadi...", emptyTitle: "Miseensonni hin argamne",
  },
  ti: {
    title: "ኣባላት", description: "ናይ ቤተ መጻሕፍቲ ኣባላት ኣስተዳድር",
    name: "ስም", email: "ኢመይል", since: "ኣባል ዝኾነሉ", borrowed: "ዝተወስዱ", status: "ኩነታት",
    searchPlaceholder: "ብስም ወይ ብኢመይል ደልይ...", emptyTitle: "ኣባላት ኣይተረኽቡን",
  },
}

const statusColor: Record<string, string> = {
  Active: "bg-green-100 text-green-700", Inactive: "bg-gray-100 text-gray-700", Suspended: "bg-red-100 text-red-700",
}

export default function LibraryMembersPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [search, setSearch] = useState("")
  const { data: members, isLoading: loading } = useLibraryMembers({ limit: 200 })

  const filtered = (members ?? []).filter((m: any) => !search || m.name?.toLowerCase().includes(search.toLowerCase()) || m.email?.toLowerCase().includes(search.toLowerCase()))

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "name", header: t.name, render: (m) => <span className="font-medium">{m.name}</span> },
        { key: "email", header: t.email, render: (m) => <span className="text-muted-foreground">{m.email || "—"}</span> },
        { key: "since", header: t.since, render: (m) => <span className="text-muted-foreground">{m.member_since ? new Date(m.member_since).toLocaleDateString() : "—"}</span> },
        { key: "borrowed", header: t.borrowed, render: (m) => <span>{m.books_borrowed || 0}</span> },
        { key: "status", header: t.status, render: (m) => <span className={`rounded-full px-2 py-0.5 text-xs ${statusColor[m.status] || "bg-gray-100"}`}>{m.status}</span> },
      ]}
      data={filtered} keyExtractor={(m) => m.id}
      loading={loading} searchPlaceholder={t.searchPlaceholder} onSearch={setSearch}
      emptyTitle={t.emptyTitle}
    />
  )
}
