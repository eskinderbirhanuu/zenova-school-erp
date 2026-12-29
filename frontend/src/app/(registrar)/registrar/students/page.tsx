"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useStudents } from "@/hooks/queries"
import { Upload, Download } from "lucide-react"
import Link from "next/link"
import api from "@/services/api"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Students",
    description: "Manage student registrations and academic records",
    colId: "ID", colName: "Name", colClass: "Class", colStatus: "Status",
    view: "View",
    searchPlaceholder: "Search by name or ID...",
    register: "Register Student",
    emptyTitle: "No students found",
    export: "Export", import: "Import",
  },
  am: {
    title: "ተማሪዎች",
    description: "የተማሪ ምዝገባዎችን እና የትምህርት መዝገቦችን ያስተዳድሩ",
    colId: "መታወቂያ", colName: "ስም", colClass: "ክፍል", colStatus: "ሁኔታ",
    view: "ተመልከት",
    searchPlaceholder: "በስም ወይም በመታወቂያ ፈልግ...",
    register: "ተማሪ መዝግብ",
    emptyTitle: "ተማሪ አልተገኘም",
    export: "ኤክስፖርት", import: "ኢምፖርት",
  },
  om: {
    title: "Barattoota",
    description: "Galmee barattootaa fi galwalee barnootaa bulchi",
    colId: "Eenyummaa", colName: "Maqaa", colClass: "Kutaa", colStatus: "Haala",
    view: "Ilaali",
    searchPlaceholder: "Maqaa yookaan eenyummaadhaan barbaadi...",
    register: "Barataa Galmeessi",
    emptyTitle: "Barataan hin argamne",
    export: "Eksiportii", import: "Impoortii",
  },
  ti: {
    title: "ተማሪዎች",
    description: "ምዝገባታት ተማሪን ትምህርታዊ መዝገባትን ኣመሓድር",
    colId: "መለያ", colName: "ስም", colClass: "ክፍሊ", colStatus: "ኩነታት",
    view: "ተመልከት",
    searchPlaceholder: "ብስም ወይ ብመለያ ድለ...",
    register: "ተማሪ መዝግብ",
    emptyTitle: "ተማሪዎች ኣይተረኽቡን",
    export: "ኣውጽእ", import: "ኣእቱ",
  },
}

export default function RegistrarStudentsPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [search, setSearch] = useState("")
  const { data, isLoading } = useStudents({ limit: 50 })

  const students = data || []

  const exportExcel = () => {
    api.get("/students/export-excel", { responseType: "blob" }).then((res: any) => {
      const url = URL.createObjectURL(new Blob([res.data]))
      const a = document.createElement("a"); a.href = url; a.download = "students.xlsx"; a.click()
      URL.revokeObjectURL(url)
    }).catch(() => {})
  }

  const filtered = search
    ? students.filter((s: any) =>
        `${s.first_name} ${s.last_name}`.toLowerCase().includes(search.toLowerCase()) ||
        s.student_id?.includes(search)
      )
    : students

  return (
    <GenericListPage
      title={t.title}
      description={t.description}
      columns={[
        { key: "id", header: t.colId, render: (s) => <span className="font-mono text-xs text-muted-foreground">{s.student_id}</span> },
        { key: "name", header: t.colName, render: (s) => <span className="font-medium">{s.first_name} {s.last_name}</span> },
        { key: "class", header: t.colClass, render: (s) => <span className="text-muted-foreground">{s.grade_name || "-"}</span> },
        { key: "status", header: t.colStatus, render: (s) => <StatusBadge status={s.status} /> },
        { key: "actions", header: "", render: (s) => <Link href={`/registrar/students/${s.id}`}><Button variant="ghost" size="sm">{t.view}</Button></Link> },
      ]}
      data={filtered}
      keyExtractor={(s) => s.id}
      loading={isLoading}
      searchPlaceholder={t.searchPlaceholder}
      onSearch={setSearch}
      onCreateLabel={t.register}
      onCreateClick={() => window.location.href = "/registrar/students/new"}
      emptyTitle={t.emptyTitle}
      actions={
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportExcel}><Download className="h-4 w-4 mr-2" /> {t.export}</Button>
          <Link href="/registrar/students/import">
            <Button variant="outline"><Upload className="h-4 w-4 mr-2" /> {t.import}</Button>
          </Link>
        </div>
      }
    />
  )
}
