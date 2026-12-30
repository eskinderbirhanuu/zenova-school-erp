"use client"

import { useRouter } from "next/navigation"
import { useStudents } from "@/hooks/queries"
import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Button } from "@/components/ui/button"
import { Plus, Upload } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Students",
    description: "View and manage all enrolled students.",
    name: "Name",
    studentId: "Student ID",
    className: "Class",
    status: "Status",
    emptyTitle: "No students enrolled",
    importAction: "Import",
    registerNew: "Register New",
  },
  am: {
    title: "ተማሪዎች",
    description: "የተመዘገቡትን ሁሉንም ተማሪዎች ይመልከቱ እና ያስተዳድሩ።",
    name: "ስም",
    studentId: "የተማሪ መለያ",
    className: "ክፍል",
    status: "ሁኔታ",
    emptyTitle: "የተመዘገበ ተማሪ የለም",
    importAction: "አስመጣ",
    registerNew: "አዲስ መዝግብ",
  },
  om: {
    title: "Barattoota",
    description: "Barattoota galmaa'an hunda ilaalaa fi bulchaa.",
    name: "Maqaa",
    studentId: "Eenyummeessa Barataa",
    className: "Kutaa",
    status: "Haala",
    emptyTitle: "Barataan galmaa'e hin jiru",
    importAction: "Galchi",
    registerNew: "Haaraa Galmeessi",
  },
  ti: {
    title: "ተማሃሮ",
    description: "ኩሎም ዝተመዝገቡ ተማሃሮ ርአን ኣማሓድሩን።",
    name: "ስም",
    studentId: "መለለዪ ተማሃራይ",
    className: "ክፍሊ",
    status: "ኩነታት",
    emptyTitle: "ዝተመዝገበ ተማሃራይ የለን",
    importAction: "ኣስዕብ",
    registerNew: "ሓድሽ ኣምዝግብ",
  },
}

export default function AdminStudentsPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const router = useRouter()
  const { data: students, isLoading } = useStudents({ limit: 200 })

  const normalized = (students || []).map((s) => ({
    id: s.id,
    name: `${s.first_name || ""} ${s.middle_name || ""} ${s.last_name || ""}`.trim(),
    id_number: s.student_id || "—",
    class: s.grade_name || "—",
    status: s.status || "active",
  }))

  return (
    <GenericListPage
      title={t.title}
      description={t.description}
      columns={[
        { key: "name", header: t.name, render: (r) => <span className="font-medium">{r.name}</span> },
        { key: "id_number", header: t.studentId, render: (r) => <span className="font-mono text-xs">{r.id_number}</span> },
        { key: "class", header: t.className, render: (r) => <span>{r.class}</span> },
        { key: "status", header: t.status, render: (r) => <StatusBadge status={r.status} /> },
      ]}
      data={normalized}
      keyExtractor={(r) => r.id}
      loading={isLoading}
      emptyTitle={t.emptyTitle}
      onRowClick={(r) => router.push(`/admin/students/${r.id}`)}
      actions={
        <>
          <Button variant="outline" onClick={() => router.push("/registrar/students/import")}>
            <Upload className="mr-2 h-4 w-4" /> {t.importAction}
          </Button>
          <Button onClick={() => router.push("/admin/students/register")}>
            <Plus className="mr-2 h-4 w-4" /> {t.registerNew}
          </Button>
        </>
      }
    />
  )
}
