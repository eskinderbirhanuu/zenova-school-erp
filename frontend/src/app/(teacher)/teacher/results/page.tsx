"use client"

import { useState } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useExams, useExamResults } from "@/hooks/queries"

export default function TeacherResultsPage() {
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
      title="Exam Results" description="View and manage student exam results"
      columns={[
        { key: "student", header: "Student", render: (r) => <span className="font-medium">{r.student}</span> },
        { key: "subject", header: "Subject", render: (r) => <span className="text-muted-foreground">{r.subject}</span> },
        { key: "exam", header: "Exam", render: (r) => <span className="text-muted-foreground">{r.exam}</span> },
        { key: "score", header: "Score", render: (r) => <span>{r.score}</span> },
        { key: "grade", header: "Grade", render: (r) => <span className="font-mono font-bold">{r.grade}</span> },
      ]}
      data={filtered} keyExtractor={(r) => r.id}
      loading={isLoading} searchPlaceholder="Search student..." onSearch={setSearch}
      emptyTitle="No results found"
      extraFilters={
        <select value={examFilter} onChange={(e) => setExamFilter(e.target.value)} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm">
          <option value="">All Exams</option>
          {(exams ?? []).map((e: any) => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>
      }
    />
  )
}
