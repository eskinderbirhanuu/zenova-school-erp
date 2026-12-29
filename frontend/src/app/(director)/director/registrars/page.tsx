"use client"

import { useState } from "react"
import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Button } from "@/components/ui/button"
import { useUsers } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Registrars", description: "Manage school registrars",
    name: "Name", email: "Email", phone: "Phone", students: "Students", status: "Status", view: "View",
    searchPlaceholder: "Search registrars...", addRegistrar: "Add Registrar", emptyTitle: "No registrars found",
  },
  am: {
    title: "ሬጅስትራሮች", description: "የትምህርት ቤቱን ሬጅስትራሮች ያስተዳድሩ",
    name: "ስም", email: "ኢሜይል", phone: "ስልክ", students: "ተማሪዎች", status: "ሁኔታ", view: "ተመልከት",
    searchPlaceholder: "ሬጅስትራሮችን ፈልግ...", addRegistrar: "ሬጅስትራር ጨምር", emptyTitle: "ሬጅስትራሮች አልተገኙም",
  },
  om: {
    title: "Galmeessitoota", description: "Galmeessitoota mana barumsaa bulchi",
    name: "Maqaa", email: "Imeelii", phone: "Bilbila", students: "Barattoota", status: "Haala", view: "Ilaali",
    searchPlaceholder: "Galmeessitoota barbaadi...", addRegistrar: "Galmeessaa Dabali", emptyTitle: "Galmeessitoonni hin argamne",
  },
  ti: {
    title: "ሬጅስትራራት", description: "ሬጅስትራራት ቤት ትምህርቲ ኣስተዳድር",
    name: "ስም", email: "ኢመይል", phone: "ስልኪ", students: "ተማሃሮ", status: "ኩነታት", view: "ርአ",
    searchPlaceholder: "ሬጅስትራራት ድለ...", addRegistrar: "ሬጅስትራር ወስኽ", emptyTitle: "ሬጅስትራራት ኣይተረኽቡን",
  },
}

export default function DirectorRegistrars() {
  const [search, setSearch] = useState("")
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: registrars = [], isLoading: loading } = useUsers({ role: "REGISTRAR", search: search || undefined, limit: 200 } as any)

  const normalized = (registrars as any[]).map((r: any) => ({
    ...r,
    name: r.full_name,
    phone: r.phone || "—",
    students: "—",
    status: r.is_active ? "active" : "inactive",
  }))

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "name", header: t.name, render: (r) => <span className="font-medium">{r.full_name}</span> },
        { key: "email", header: t.email, render: (r) => <span className="text-muted-foreground">{r.email}</span> },
        { key: "phone", header: t.phone, render: (r) => <span className="text-muted-foreground">{r.phone || "—"}</span> },
        { key: "students", header: t.students, render: () => <span className="text-muted-foreground">—</span> },
        { key: "status", header: t.status, render: (r) => <StatusBadge status={r.is_active ? "active" : "inactive"} /> },
        { key: "actions", header: "", render: () => <Button variant="ghost" size="sm">{t.view}</Button> },
      ]}
      data={normalized} keyExtractor={(r) => r.id}
      loading={loading} searchPlaceholder={t.searchPlaceholder} onSearch={setSearch}
      onCreateLabel={t.addRegistrar} onCreateClick={() => window.location.href = "/director/registrars/new"}
      emptyTitle={t.emptyTitle}
    />
  )
}
