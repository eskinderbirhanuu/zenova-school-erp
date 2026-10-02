"use client"

import { useMemo, useState } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useClasses, useCreateExam, useExamResults, useExams, useExamTypes, useSubjects } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import type { Exam, ExamResult } from "@/types/api"
import { Plus } from "lucide-react"

// §10.34 audit of the only exam-management page in the app.
//
// It was unreachable (no nav entry, and no ROLE_PREFIXES entry covered
// /academic/exams so proxy.ts bounced every visit to the role dashboard),
// and three contract mismatches made it wrong even when forced open:
//   1. the create form sent `date` while ExamCreate expects `exam_date` — the
//      picked date was silently discarded and every exam was created dateless
//      (`section_id` is not on ExamCreate either and was silently dropped);
//   2. the table read `e.date` (undefined) and `e.exam_type_name`/`e.subject_name`
//      (absent from the old response), so Date was always blank and Type/Subject
//      printed raw UUIDs;
//   3. the form asked humans to type raw UUIDs for exam type / class / subject.
const EMPTY_FORM = { name: "", exam_type_id: "", class_id: "", subject_id: "", exam_date: "", max_score: "100" }

type Tab = "exams" | "results"

const PERIODS = [
  { label: "Exams", value: "exams" },
  { label: "Results", value: "results" },
]

export default function ExamsPage() {
  const [tab, setTab] = useState<Tab>("exams")
  const [search, setSearch] = useState("")
  const [examFilter, setExamFilter] = useState("")
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)

  const { data: exams, isLoading: examsLoading, error: examsError, refetch: refetchExams } = useExams()
  const { data: results, isLoading: resultsLoading, error: resultsError, refetch: refetchResults } = useExamResults()
  const { data: examTypes } = useExamTypes()
  const { data: classes } = useClasses()
  const { data: subjects } = useSubjects()
  const createExam = useCreateExam()

  const message = (err: unknown, fallback: string) =>
    ((err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || fallback) as string

  // Subjects belong to a class, so narrow the picker to the chosen class.
  const subjectOptions = useMemo(
    () => (subjects ?? []).filter((s) => !form.class_id || s.class_id === form.class_id),
    [subjects, form.class_id],
  )

  const filteredExams = (exams ?? []).filter((e) => {
    if (!search) return true
    const q = search.toLowerCase()
    return (
      e.name?.toLowerCase().includes(q) ||
      e.exam_type_name?.toLowerCase().includes(q) ||
      e.subject_name?.toLowerCase().includes(q) ||
      e.class_name?.toLowerCase().includes(q)
    )
  })

  const filteredResults = (results ?? []).filter((r) => {
    if (examFilter && r.exam_id !== examFilter) return false
    if (!search) return true
    const q = search.toLowerCase()
    return (
      r.student_name?.toLowerCase().includes(q) ||
      r.exam_name?.toLowerCase().includes(q) ||
      r.subject_name?.toLowerCase().includes(q)
    )
  })

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim() || !form.exam_type_id || !form.class_id || !form.subject_id) {
      toast({ title: "Name, exam type, class and subject are required", variant: "destructive" })
      return
    }
    try {
      await createExam.mutateAsync({
        name: form.name.trim(),
        exam_type_id: form.exam_type_id,
        class_id: form.class_id,
        subject_id: form.subject_id,
        // ExamCreate expects exam_date — the old form sent `date` and it was dropped.
        ...(form.exam_date ? { exam_date: form.exam_date } : {}),
        max_score: form.max_score === "" ? undefined : Number(form.max_score),
      } as Partial<Exam>)
      toast({ title: "Exam created", description: `${form.name.trim()} added to the exam schedule.` })
      setForm(EMPTY_FORM)
      setShowForm(false)
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status
      toast({
        title: status === 403 ? "You don't have permission to create exams" : "Failed to create exam",
        description: message(err, "") || undefined,
        variant: "destructive",
      })
    }
  }

  const switchTab = (next: string) => {
    setTab(next as Tab)
    setSearch("")
  }

  return (
    <div className="space-y-6">
      {tab === "exams" ? (
        <GenericListPage<Exam>
          title="Exams & Results"
          description="Exam schedule for your school, and the results recorded against it."
          breadcrumbs={[{ label: "Academic" }, { label: "Exams" }]}
          totalItems={filteredExams.length}
          periods={PERIODS}
          selectedPeriod={tab}
          onPeriodChange={switchTab}
          loading={examsLoading}
          error={examsError ? message(examsError, "Failed to load exams") : undefined}
          onRetry={() => refetchExams()}
          searchPlaceholder="Search by name, type, subject or class..."
          onSearch={setSearch}
          onCreateLabel="New Exam"
          onCreateClick={() => setShowForm(!showForm)}
          emptyTitle="No exams found"
          emptyDescription="Create the first exam to schedule one, or clear your search."
          columns={[
            { key: "name", header: "Name", render: (e) => <span className="font-medium">{e.name}</span> },
            { key: "type", header: "Type", render: (e) => <span>{e.exam_type_name || "—"}</span> },
            { key: "subject", header: "Subject", render: (e) => <span>{e.subject_name || "—"}</span> },
            { key: "class", header: "Class", render: (e) => <span>{e.class_name || "—"}</span> },
            { key: "max", header: "Max", align: "right", render: (e) => <span className="tnum">{e.max_score ?? "—"}</span> },
            {
              key: "date",
              header: "Date",
              // exam_date, not `date` — the old column read a field the API never sent.
              render: (e) => (
                <span className="text-muted-foreground">
                  {e.exam_date ? new Date(e.exam_date).toLocaleDateString() : "—"}
                </span>
              ),
            },
          ]}
          data={filteredExams}
          keyExtractor={(e) => e.id}
        />
      ) : (
        <GenericListPage<ExamResult>
          title="Exams & Results"
          description="Exam schedule for your school, and the results recorded against it."
          breadcrumbs={[{ label: "Academic" }, { label: "Exams" }]}
          totalItems={filteredResults.length}
          periods={PERIODS}
          selectedPeriod={tab}
          onPeriodChange={switchTab}
          loading={resultsLoading}
          error={resultsError ? message(resultsError, "Failed to load results") : undefined}
          onRetry={() => refetchResults()}
          searchPlaceholder="Search by student, exam or subject..."
          onSearch={setSearch}
          emptyTitle="No results found"
          emptyDescription="Results appear here once teachers record exam scores."
          extraFilters={
            <select
              value={examFilter}
              onChange={(e) => setExamFilter(e.target.value)}
              aria-label="Filter by exam"
              className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="">All Exams</option>
              {(exams ?? []).map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                  {e.subject_name ? ` — ${e.subject_name}` : ""}
                  {e.exam_date ? ` (${e.exam_date})` : ""}
                </option>
              ))}
            </select>
          }
          columns={[
            { key: "student", header: "Student", render: (r) => <span className="font-medium">{r.student_name || "—"}</span> },
            { key: "exam", header: "Exam", render: (r) => <span>{r.exam_name || "—"}</span> },
            { key: "subject", header: "Subject", render: (r) => <span>{r.subject_name || "—"}</span> },
            {
              key: "score",
              header: "Score",
              align: "right",
              render: (r) => (
                <span className="tnum">
                  {r.score}
                  {r.max_score != null ? ` / ${r.max_score}` : ""}
                </span>
              ),
            },
            { key: "grade", header: "Grade", render: (r) => <span className="font-medium">{r.grade || "—"}</span> },
            {
              key: "date",
              header: "Date",
              render: (r) => (
                <span className="text-muted-foreground">
                  {r.exam_date ? new Date(r.exam_date).toLocaleDateString() : "—"}
                </span>
              ),
            },
            { key: "remarks", header: "Remarks", render: (r) => <span className="text-muted-foreground">{r.remarks || "—"}</span> },
          ]}
          data={filteredResults}
          keyExtractor={(r) => r.id}
        />
      )}

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle>Create Exam</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="grid gap-4 md:grid-cols-3">
              <Input placeholder="Exam name (e.g. Mid-Term Mathematics) *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              <Select value={form.exam_type_id} onValueChange={(v) => setForm({ ...form, exam_type_id: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Exam type *" />
                </SelectTrigger>
                <SelectContent>
                  {(examTypes ?? []).map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={form.class_id} onValueChange={(v) => setForm({ ...form, class_id: v, subject_id: "" })}>
                <SelectTrigger>
                  <SelectValue placeholder="Class *" />
                </SelectTrigger>
                <SelectContent>
                  {(classes ?? []).map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={form.subject_id} onValueChange={(v) => setForm({ ...form, subject_id: v })}>
                <SelectTrigger>
                  <SelectValue placeholder={form.class_id ? "Subject *" : "Pick a class first *"} />
                </SelectTrigger>
                <SelectContent>
                  {subjectOptions.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input type="date" aria-label="Exam date" value={form.exam_date} onChange={(e) => setForm({ ...form, exam_date: e.target.value })} />
              <Input type="number" min="1" placeholder="Max score" aria-label="Max score" value={form.max_score} onChange={(e) => setForm({ ...form, max_score: e.target.value })} />
              <div className="flex gap-2 md:col-span-3">
                <Button type="submit" disabled={createExam.isPending}>
                  <Plus className="mr-1 h-4 w-4" />
                  {createExam.isPending ? "Creating…" : "Create Exam"}
                </Button>
                <Button type="button" variant="outline" onClick={() => setShowForm(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
