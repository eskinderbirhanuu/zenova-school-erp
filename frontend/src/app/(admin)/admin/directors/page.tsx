"use client"

import { useEffect, useState } from "react"
import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Button } from "@/components/ui/button"
import { toast } from "@/hooks/use-toast"
import { useStaff } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Directors", description: "Manage school directors and their departments",
    loadFailed: "Failed to load directors", unknownError: "Unknown error",
    name: "Name", email: "Email", phone: "Phone", department: "Department", status: "Status", edit: "Edit",
    searchPlaceholder: "Search directors...", addDirector: "Add Director", emptyTitle: "No directors found",
  },
  am: {
    title: "ዳይሬክተሮች", description: "የትምህርት ቤቱን ዳይሬክተሮችና ክፍሎቻቸውን ያስተዳድሩ",
    loadFailed: "ዳይሬክተሮችን መጫን አልተሳካም", unknownError: "ያልታወቀ ስህተት",
    name: "ስም", email: "ኢሜይል", phone: "ስልክ", department: "ክፍል", status: "ሁኔታ", edit: "አስተካክል",
    searchPlaceholder: "ዳይሬክተሮችን ፈልግ...", addDirector: "ዳይሬክተር ጨምር", emptyTitle: "ዳይሬክተሮች አልተገኙም",
  },
  om: {
    title: "Daayrektaroota", description: "Daayrektaroota mana barumsaa fi gulantaa isaanii bulchi",
    loadFailed: "Daayrektaroota fe'uun hin milkoofne", unknownError: "Dogoggora hin beekamne",
    name: "Maqaa", email: "Imeelii", phone: "Bilbila", department: "Gulantaa", status: "Haala", edit: "Gulaali",
    searchPlaceholder: "Daayrektaroota barbaadi...", addDirector: "Daayrektara Dabali", emptyTitle: "Daayrektarootni hin argamne",
  },
  ti: {
    title: "ዳይሬክተራት", description: "ዳይሬክተራት ቤት ትምህርትን ክፍልታቶምን ኣስተዳድር",
    loadFailed: "ዳይሬክተራት ምጽዓን ኣይተኻእለን", unknownError: "ዘይፍለጥ ጌጋ",
    name: "ስም", email: "ኢመይል", phone: "ስልኪ", department: "ክፍሊ", status: "ኩነታት", edit: "ኣስተካክል",
    searchPlaceholder: "ዳይሬክተራት ድለ...", addDirector: "ዳይሬክተር ወስኽ", emptyTitle: "ዳይሬክተራት ኣይተረኽቡን",
  },
}

export default function AdminDirectors() {
  const [search, setSearch] = useState("")
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: rawDirectors, isLoading, error } = useStaff({ role_name: "DIRECTOR" })

  useEffect(() => {
    if (error) {
      toast({ title: t.loadFailed, description: (error as any)?.response?.data?.detail || (error as any)?.message || t.unknownError, variant: "destructive" })
    }
  }, [error])

  const directors = (rawDirectors || []).map((d: any) => ({ ...d, name: d.full_name || d.name, department: d.department || d.role || "—" }))
  const filtered = directors.filter((d: any) => !search || d.name.toLowerCase().includes(search.toLowerCase()) || d.email.toLowerCase().includes(search.toLowerCase()))

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "name", header: t.name, render: (d) => <span className="font-medium">{d.name}</span> },
        { key: "email", header: t.email, render: (d) => <span className="text-muted-foreground">{d.email}</span> },
        { key: "phone", header: t.phone, render: (d) => <span className="text-muted-foreground">{d.phone}</span> },
        { key: "dept", header: t.department, render: (d) => <span className="text-muted-foreground">{d.department}</span> },
        { key: "status", header: t.status, render: (d) => <StatusBadge status={d.status} /> },
        { key: "actions", header: "", render: () => <Button variant="ghost" size="sm">{t.edit}</Button> },
      ]}
      data={filtered} keyExtractor={(d) => d.id}
      loading={isLoading} searchPlaceholder={t.searchPlaceholder} onSearch={setSearch}
      onCreateLabel={t.addDirector} onCreateClick={() => window.location.href = "/admin/directors/new"}
      emptyTitle={t.emptyTitle}
    />
  )
}
