"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useTeachers } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Teachers", description: "Manage teaching staff and their class assignments",
    name: "Name", email: "Email", department: "Department", status: "Status", view: "View",
    searchPlaceholder: "Search teachers...", addTeacher: "Add Teacher", empty: "No teachers found",
  },
  am: {
    title: "መምህራን", description: "የማስተማሪያ ሰራተኞችንና የክፍል ምደባቸውን ያስተዳድሩ",
    name: "ስም", email: "ኢሜይል", department: "ክፍል", status: "ሁኔታ", view: "ይመልከቱ",
    searchPlaceholder: "መምህራንን ፈልግ...", addTeacher: "መምህር ጨምር", empty: "መምህር አልተገኘም",
  },
  om: {
    title: "Barsiisota", description: "Barsiisota fi ramaddii kutaa isaanii bulchi",
    name: "Maqaa", email: "Imeelii", department: "Waajjira", status: "Haala", view: "Ilaali",
    searchPlaceholder: "Barsiisota barbaadi...", addTeacher: "Barsiisaa Dabali", empty: "Barsiisaan hin argamne",
  },
  ti: {
    title: "መማህራን", description: "ሰራሕተኛታት ምምሃርን ክፍሎም ምድላውን ኣመሓድር",
    name: "ስም", email: "ኢመይል", department: "ክፍሊ", status: "ኩነታት", view: "ርአ",
    searchPlaceholder: "መማህራን ድለ...", addTeacher: "መምህር ወስኽ", empty: "መምህራን ኣይተረኽቡን",
  },
}

export default function DirectorTeachers() {
  const { data: teachers, isLoading } = useTeachers()
  const [search, setSearch] = useState("")
  const [lang] = useLang()
  const t = pick(COPY, lang)

  const teachersList = teachers || []

  const filtered = search
    ? teachersList.filter((teacher: any) =>
        teacher.full_name?.toLowerCase().includes(search.toLowerCase()) ||
        teacher.email?.toLowerCase().includes(search.toLowerCase())
      )
    : teachersList

  return (
    <GenericListPage
      title={t.title}
      description={t.description}
      columns={[
        { key: "name", header: t.name, render: (teacher: any) => <span className="font-medium">{teacher.full_name}</span> },
        { key: "email", header: t.email, render: (teacher: any) => <span className="text-muted-foreground">{teacher.email}</span> },
        { key: "department", header: t.department, render: (teacher: any) => <span className="text-muted-foreground">{teacher.department || "-"}</span> },
        { key: "status", header: t.status, render: (teacher: any) => <StatusBadge status={teacher.is_active ? "active" : "inactive"} /> },
        { key: "actions", header: "", render: () => <Button variant="ghost" size="sm">{t.view}</Button> },
      ]}
      data={filtered}
      keyExtractor={(teacher: any) => teacher.id}
      loading={isLoading}
      searchPlaceholder={t.searchPlaceholder}
      onSearch={setSearch}
      onCreateLabel={t.addTeacher}
      onCreateClick={() => window.location.href = "/director/teachers/new"}
      emptyTitle={t.empty}
    />
  )
}
