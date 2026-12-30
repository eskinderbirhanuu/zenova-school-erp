"use client"

import { useState } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useExams, useExamResults } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Exam Results",
    description: "View and manage student exam results",
    student: "Student",
    subject: "Subject",
    exam: "Exam",
    score: "Score",
    grade: "Grade",
    searchPlaceholder: "Search student...",
    emptyTitle: "No results found",
    allExams: "All Exams",
  },
  am: {
    title: "የፈተና ውጤቶች",
    description: "የተማሪዎችን የፈተና ውጤት ይመልከቱ እና ያስተዳድሩ",
    student: "ተማሪ",
    subject: "ትምህርት አይነት",
    exam: "ፈተና",
    score: "ነጥብ",
    grade: "ውጤት",
    searchPlaceholder: "ተማሪ ፈልግ...",
    emptyTitle: "ውጤት አልተገኘም",
    allExams: "ሁሉም ፈተናዎች",
  },
  om: {
    title: "Bu'aa Qormaataa",
    description: "Bu'aa qormaata barattootaa ilaali fi bulchi",
    student: "Barataa",
    subject: "Barnoota",
    exam: "Qormaata",
    score: "Qabxii",
    grade: "Sadarkaa",
    searchPlaceholder: "Barataa barbaadi...",
    emptyTitle: "Bu'aan hin argamne",
    allExams: "Qormaata Hunda",
  },
  ti: {
    title: "ውጤታት ፈተና",
    description: "ውጤታት ፈተና ተምሃሮ ርእዩን ኣስተዳድሩን",
    student: "ተምሃሪ",
    subject: "መደብ",
    exam: "ፈተና",
    score: "ነጥቢ",
    grade: "ደረጃ",
    searchPlaceholder: "ተምሃሪ ድለዩ...",
    emptyTitle: "ውጤታት ኣይተረኽቡን",
    allExams: "ኩሎም ፈተናታት",
  },
}

export default function TeacherResultsPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [search, setSearch] = useState("")
  const [examFilter, setExamFilter] = useState("")
  const { data: exams } = useExams()
  // §10.31: /exam-results no longer requires exam_id — "" lists the newest
  // results across exams (school-scoped server-side); picking an exam filters
  // server-side via the original exam_id contract.
  const { data, isLoading } = useExamResults(
    examFilter ? { exam_id: examFilter, limit: 200 } : { limit: 200 },
  )

  const results = data || []
  const normalized = results.map((r: any) => ({
    id: r.id,
    student: r.student_name || r.student_id || "—",
    subject: r.subject_name || "—",
    exam: r.exam_name || "—",
    score: r.score || r.marks_obtained || 0,
    grade: r.grade || "—",
  }))

  const filtered = normalized.filter((r: any) => !search || r.student?.toLowerCase().includes(search.toLowerCase()))

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "student", header: t.student, render: (r) => <span className="font-medium">{r.student}</span> },
        { key: "subject", header: t.subject, render: (r) => <span className="text-muted-foreground">{r.subject}</span> },
        { key: "exam", header: t.exam, render: (r) => <span className="text-muted-foreground">{r.exam}</span> },
        { key: "score", header: t.score, render: (r) => <span>{r.score}</span> },
        { key: "grade", header: t.grade, render: (r) => <span className="font-mono font-bold">{r.grade}</span> },
      ]}
      data={filtered} keyExtractor={(r) => r.id}
      loading={isLoading} searchPlaceholder={t.searchPlaceholder} onSearch={setSearch}
      emptyTitle={t.emptyTitle}
      extraFilters={
        <select value={examFilter} onChange={(e) => setExamFilter(e.target.value)} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm">
          <option value="">{t.allExams}</option>
          {(exams ?? []).map((e: any) => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>
      }
    />
  )
}
