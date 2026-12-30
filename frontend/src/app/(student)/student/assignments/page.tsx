"use client"

import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useStudentAssignments } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Assignments", description: "View and submit your assignments",
    titleCol: "Title", subject: "Subject", dueDate: "Due Date", status: "Status", grade: "Grade",
    empty: "No assignments",
  },
  am: {
    title: "የቤት ሥራዎች", description: "የቤት ሥራዎን ይመልከቱ እና ያስረክቡ",
    titleCol: "ርዕስ", subject: "ትምህርት አይነት", dueDate: "የመጨረሻ ቀን", status: "ሁኔታ", grade: "ደረጃ",
    empty: "ምንም የቤት ሥራ የለም",
  },
  om: {
    title: "Hojii Manaa", description: "Hojii manaa keessan ilaalaa fi dhiyeessaa",
    titleCol: "Mata-duree", subject: "Barnoota", dueDate: "Guyyaa Dhuma", status: "Haala", grade: "Sadarkaa",
    empty: "Hojii manaa hin jiru",
  },
  ti: {
    title: "ዕዮታት ኣባይቲ", description: "ዕዮታት ኣባይትኹም ርእዩ ኣቕርቡ",
    titleCol: "ኣርእስቲ", subject: "ዓይነት ትምህርቲ", dueDate: "መወዳእታ ዕለት", status: "ኩነታት", grade: "ደረጃ",
    empty: "ዕዮታት ኣባይቲ የለን",
  },
}

export default function StudentAssignmentsPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: assignments, isLoading: loading } = useStudentAssignments({ limit: 200 })

  const normalized = (assignments ?? []).map((a: any) => ({
    id: a.id,
    title: a.title || "—",
    subject: a.subject || "—",
    dueDate: a.due_date ? new Date(a.due_date).toLocaleDateString() : "—",
    status: a.status || "pending",
    grade: a.grade || null,
  }))

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "title", header: t.titleCol, render: (a) => <span className="font-medium">{a.title}</span> },
        { key: "subject", header: t.subject, render: (a) => <span>{a.subject}</span> },
        { key: "due", header: t.dueDate, render: (a) => <span className="text-muted-foreground">{a.dueDate}</span> },
        { key: "status", header: t.status, render: (a) => <StatusBadge status={a.status} /> },
        { key: "grade", header: t.grade, render: (a) => <span className="font-mono font-medium">{a.grade || "\u2014"}</span> },
      ]}
      data={normalized} keyExtractor={(a) => a.id}
      loading={loading} emptyTitle={t.empty}
    />
  )
}
