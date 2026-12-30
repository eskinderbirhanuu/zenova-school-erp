"use client"

import { GenericListPage } from "@/components/ui/generic-list-page"
import { useRecentExamResults } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Results", description: "View your children's exam results",
    child: "Child", subject: "Subject", score: "Score", grade: "Grade", term: "Term",
    exam: "Exam", empty: "No results available",
  },
  am: {
    title: "ውጤቶች", description: "የልጆችዎን የፈተና ውጤቶች ይመልከቱ",
    child: "ልጅ", subject: "ትምህርት አይነት", score: "ነጥብ", grade: "ደረጃ", term: "ሴሚስተር",
    exam: "ፈተና", empty: "ምንም ውጤት የለም",
  },
  om: {
    title: "Bu'aa", description: "Bu'aa qormaata ijoollee keessan ilaalaa",
    child: "Ijoollee", subject: "Barnoota", score: "Qabxii", grade: "Sadarkaa", term: "Semisteera",
    exam: "Qormaata", empty: "Bu'aan hin jiru",
  },
  ti: {
    title: "ውጽኢታት", description: "ውጽኢት ፈተና ደቅኻ ርአ",
    child: "ውላድ", subject: "ትምህርቲ", score: "ነጥቢ", grade: "ደረጃ", term: "ሴምስተር",
    exam: "ፈተና", empty: "ውጽኢት የለን",
  },
}

export default function ParentResults() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: rawResults, isLoading } = useRecentExamResults(200)

  const results = (rawResults || []).map((r: any) => ({
    id: r.id,
    child: r.student_name || r.child_name || r.child || "—",
    subject: r.subject_name || r.subject || "—",
    score: r.score ?? r.marks_obtained ?? r.total_marks ?? 0,
    grade: r.grade || r.grading || "—",
    term: r.term || r.term_name || "—",
    exam: r.exam_name || r.term || t.exam,
  }))

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "child", header: t.child, render: (r) => <span className="font-medium">{r.child}</span> },
        { key: "subject", header: t.subject, render: (r) => <span className="text-muted-foreground">{r.subject}</span> },
        { key: "score", header: t.score, render: (r) => <span>{r.score}</span> },
        { key: "grade", header: t.grade, render: (r) => <span className="font-mono font-bold">{r.grade}</span> },
        { key: "term", header: t.term, render: (r) => <span className="text-muted-foreground">{r.term}</span> },
      ]}
      data={results} keyExtractor={(r) => r.id}
      loading={isLoading} emptyTitle={t.empty}
    />
  )
}
