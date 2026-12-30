"use client"

import { useState } from "react"
import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useMyStudents } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Students",
    description: "View your assigned students",
    id: "ID",
    name: "Name",
    klass: "Class",
    status: "Status",
    searchPlaceholder: "Search by name or ID...",
    emptyTitle: "No students found",
  },
  am: {
    title: "ተማሪዎች",
    description: "የተመደቡልዎን ተማሪዎች ይመልከቱ",
    id: "መለያ",
    name: "ስም",
    klass: "ክፍል",
    status: "ሁኔታ",
    searchPlaceholder: "በስም ወይም በመለያ ፈልግ...",
    emptyTitle: "ተማሪዎች አልተገኙም",
  },
  om: {
    title: "Barattoota",
    description: "Barattoota siif ramadaman ilaali",
    id: "Eenyummaa",
    name: "Maqaa",
    klass: "Kutaa",
    status: "Haala",
    searchPlaceholder: "Maqaa yookaan eenyummaadhaan barbaadi...",
    emptyTitle: "Barattoonni hin argamne",
  },
  ti: {
    title: "ተምሃሮ",
    description: "ዝተመደቡልኩም ተምሃሮ ርእዩ",
    id: "መለለዪ",
    name: "ስም",
    klass: "ክፍሊ",
    status: "ኩነታት",
    searchPlaceholder: "ብስም ወይ ብመለለዪ ድለዩ...",
    emptyTitle: "ተምሃሮ ኣይተረኽቡን",
  },
}

export default function TeacherStudentsPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [search, setSearch] = useState("")
  const { data, isLoading } = useMyStudents()

  const students = data || []
  const filtered = students.filter((s: any) => !search || `${s.first_name} ${s.last_name}`.toLowerCase().includes(search.toLowerCase()) || s.student_id?.includes(search))

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "id", header: t.id, render: (s) => <span className="font-mono text-xs text-muted-foreground">{s.student_id}</span> },
        { key: "name", header: t.name, render: (s) => <span className="font-medium">{s.first_name} {s.last_name}</span> },
        { key: "class", header: t.klass, render: (s) => <span className="text-muted-foreground">{s.grade_name || "-"}</span> },
        { key: "status", header: t.status, render: (s) => <StatusBadge status={s.status} /> },
      ]}
      data={filtered} keyExtractor={(s) => s.id}
      loading={isLoading} searchPlaceholder={t.searchPlaceholder} onSearch={setSearch}
      emptyTitle={t.emptyTitle}
    />
  )
}
