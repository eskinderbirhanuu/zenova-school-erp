"use client"

import { GenericListPage } from "@/components/ui/generic-list-page"
import { useRecentExamResults } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "My Results", description: "View your exam results and grades",
    subject: "Subject", exam: "Exam", score: "Score", grade: "Grade", term: "Term",
    empty: "No results available",
  },
  am: {
    title: "የእኔ ውጤቶች", description: "የፈተና ውጤቶችዎን እና ደረጃዎን ይመልከቱ",
    subject: "ትምህርት አይነት", exam: "ፈተና", score: "ነጥብ", grade: "ደረጃ", term: "ሴሚስተር",
    empty: "ምንም ውጤት የለም",
  },
  om: {
    title: "Bu'aa Koo", description: "Bu'aa qormaataa fi sadarkaa keessan ilaalaa",
    subject: "Barnoota", exam: "Qormaata", score: "Qabxii", grade: "Sadarkaa", term: "Semisteera",
    empty: "Bu'aan hin jiru",
  },
  ti: {
    title: "ውጽኢታተይ", description: "ውጽኢት ፈተናኹምን ደረጃኹምን ርእዩ",
    subject: "ዓይነት ትምህርቲ", exam: "ፈተና", score: "ነጥቢ", grade: "ደረጃ", term: "ሴምስተር",
    empty: "ውጽኢት የለን",
  },
}

export default function StudentResultsPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: raw, isLoading } = useRecentExamResults(200)

  const results = (raw || []).map((r: any) => ({
    id: r.id,
    subject: r.subject_name || "—",
    exam: r.exam_name || r.term || t.exam,
    score: r.score || r.marks_obtained || 0,
    grade: r.grade || "—",
    term: r.term || "—",
  }))

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "subject", header: t.subject, render: (r) => <span className="font-medium">{r.subject}</span> },
        { key: "exam", header: t.exam, render: (r) => <span className="text-muted-foreground">{r.exam}</span> },
        { key: "score", header: t.score, render: (r) => <span>{r.score}</span> },
        { key: "grade", header: t.grade, render: (r) => <span className="font-mono font-bold text-lg">{r.grade}</span> },
        { key: "term", header: t.term, render: (r) => <span className="text-muted-foreground">{r.term}</span> },
      ]}
      data={results} keyExtractor={(r) => r.id}
      loading={isLoading} emptyTitle={t.empty}
    />
  )
}
