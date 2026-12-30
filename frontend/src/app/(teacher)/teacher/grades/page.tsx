"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useExamResults } from "@/hooks/queries"
import { Button } from "@/components/ui/button"
import { Plus } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Gradebook",
    description: "Enter and manage student grades",
    student: "Student",
    assignment: "Assignment",
    score: "Score",
    grade: "Grade",
    date: "Date",
    searchPlaceholder: "Search student...",
    emptyTitle: "No grades entered",
    enterGrades: "Enter Grades",
  },
  am: {
    title: "የውጤት ደብተር",
    description: "የተማሪዎችን ውጤት ያስገቡ እና ያስተዳድሩ",
    student: "ተማሪ",
    assignment: "ተግባር",
    score: "ነጥብ",
    grade: "ውጤት",
    date: "ቀን",
    searchPlaceholder: "ተማሪ ፈልግ...",
    emptyTitle: "ውጤት አልተገባም",
    enterGrades: "ውጤት አስገባ",
  },
  om: {
    title: "Galmee Qabxii",
    description: "Qabxii barattootaa galchi fi bulchi",
    student: "Barataa",
    assignment: "Hojii",
    score: "Qabxii",
    grade: "Sadarkaa",
    date: "Guyyaa",
    searchPlaceholder: "Barataa barbaadi...",
    emptyTitle: "Qabxiin hin galmin",
    enterGrades: "Qabxii Galchi",
  },
  ti: {
    title: "መዝገብ ውጤት",
    description: "ውጤት ተማሃሮ ኣእቱን ኣመሓድርን",
    student: "ተማሃራይ",
    assignment: "ዕማም",
    score: "ነጥቢ",
    grade: "ውጤት",
    date: "ዕለት",
    searchPlaceholder: "ተማሃራይ ድለ...",
    emptyTitle: "ዝእተወ ውጤት የለን",
    enterGrades: "ውጤት ኣእቱ",
  },
}

export default function TeacherGradesPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const router = useRouter()
  const [search, setSearch] = useState("")
  const { data, isLoading } = useExamResults({ limit: 200 })

  const grades = data || []
  const normalized = grades.map((g: any) => ({
    id: g.id,
    student: g.student_name || g.student_id || "—",
    subject: g.subject_name || "—",
    assignment: g.exam_name || g.assessment_name || t.assignment,
    score: g.score || g.marks_obtained || 0,
    grade: g.grade || "—",
    date: g.created_at ? new Date(g.created_at).toLocaleDateString() : "—",
  }))

  const filtered = normalized.filter((g: any) => !search || g.student?.toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="space-y-4">
      <GenericListPage
        title={t.title} description={t.description}
        columns={[
          { key: "student", header: t.student, render: (g) => <span className="font-medium">{g.student}</span> },
          { key: "assignment", header: t.assignment, render: (g) => <span className="text-muted-foreground">{g.assignment}</span> },
          { key: "score", header: t.score, render: (g) => <span>{g.score}</span> },
          { key: "grade", header: t.grade, render: (g) => <span className="font-mono font-bold">{g.grade}</span> },
          { key: "date", header: t.date, render: (g) => <span className="text-muted-foreground">{g.date}</span> },
        ]}
        data={filtered} keyExtractor={(g) => g.id}
        loading={isLoading} searchPlaceholder={t.searchPlaceholder} onSearch={setSearch}
        emptyTitle={t.emptyTitle}
        actions={
          <Button onClick={() => router.push("/teacher/grades/enter")}>
            <Plus className="mr-2 h-4 w-4" /> {t.enterGrades}
          </Button>
        }
      />
    </div>
  )
}
