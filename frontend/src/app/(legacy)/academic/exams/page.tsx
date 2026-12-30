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
import { pick, useLang } from "@/lib/i18n"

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

const COPY = {
  en: {
    title: "Exams & Results",
    description: "Exam schedule for your school, and the results recorded against it.",
    breadcrumbAcademic: "Academic",
    breadcrumbExams: "Exams",
    tabExams: "Exams",
    tabResults: "Results",
    searchExamsPlaceholder: "Search by name, type, subject or class...",
    newExam: "New Exam",
    noExams: "No exams found",
    noExamsDesc: "Create the first exam to schedule one, or clear your search.",
    colName: "Name",
    colType: "Type",
    colSubject: "Subject",
    colClass: "Class",
    colMax: "Max",
    colDate: "Date",
    failedLoadExams: "Failed to load exams",
    failedLoadResults: "Failed to load results",
    searchResultsPlaceholder: "Search by student, exam or subject...",
    noResults: "No results found",
    noResultsDesc: "Results appear here once teachers record exam scores.",
    filterByExam: "Filter by exam",
    allExams: "All Exams",
    colStudent: "Student",
    colExam: "Exam",
    colScore: "Score",
    colGrade: "Grade",
    colRemarks: "Remarks",
    createExamTitle: "Create Exam",
    examNamePlaceholder: "Exam name (e.g. Mid-Term Mathematics) *",
    examTypePlaceholder: "Exam type *",
    classPlaceholder: "Class *",
    subjectPlaceholder: "Subject *",
    pickClassFirst: "Pick a class first *",
    examDateLabel: "Exam date",
    maxScoreLabel: "Max score",
    maxScorePlaceholder: "Max score",
    creating: "Creating…",
    createExam: "Create Exam",
    cancel: "Cancel",
    requiredMessage: "Name, exam type, class and subject are required",
    createdToast: "Exam created",
    createdDesc: "{name} added to the exam schedule.",
    permissionDenied: "You don't have permission to create exams",
    createFailed: "Failed to create exam",
  },
  am: {
    title: "ፈተናዎች እና ውጤቶች",
    description: "የትምህርት ቤትዎ የፈተና መርሃ ግብር እና በእሱ ላይ የተመዘገቡ ውጤቶች።",
    breadcrumbAcademic: "ትምህርት",
    breadcrumbExams: "ፈተናዎች",
    tabExams: "ፈተናዎች",
    tabResults: "ውጤቶች",
    searchExamsPlaceholder: "በስም፣ በዓይነት፣ በትምህርት አይነት ወይም በክፍል ፈልግ...",
    newExam: "አዲስ ፈተና",
    noExams: "ፈተናዎች አልተገኙም",
    noExamsDesc: "ለመመዝገብ የመጀመሪያውን ፈተና ይፍጠሩ ወይም ፍለጋዎን ያጽዱ።",
    colName: "ስም",
    colType: "ዓይነት",
    colSubject: "ትምህርት አይነት",
    colClass: "ክፍል",
    colMax: "ከፍተኛ",
    colDate: "ቀን",
    failedLoadExams: "ፈተናዎችን መጫን አልተሳካም",
    failedLoadResults: "ውጤቶችን መጫን አልተሳካም",
    searchResultsPlaceholder: "በተማሪ፣ በፈተና ወይም በትምህርት አይነት ፈልግ...",
    noResults: "ውጤቶች አልተገኙም",
    noResultsDesc: "መምህራን የፈተና ውጤቶችን ከመዘገቡ በኋላ ውጤቶች እዚህ ይታያሉ።",
    filterByExam: "በፈተና ማጣራት",
    allExams: "ሁሉም ፈተናዎች",
    colStudent: "ተማሪ",
    colExam: "ፈተና",
    colScore: "ነጥብ",
    colGrade: "ደረጃ",
    colRemarks: "አስተያየት",
    createExamTitle: "ፈተና ፍጠር",
    examNamePlaceholder: "የፈተና ስም (ለምሳሌ የአጋማሽ ሂሳብ) *",
    examTypePlaceholder: "የፈተና ዓይነት *",
    classPlaceholder: "ክፍል *",
    subjectPlaceholder: "ትምህርት አይነት *",
    pickClassFirst: "መጀመሪያ ክፍል ይምረጡ *",
    examDateLabel: "የፈተና ቀን",
    maxScoreLabel: "ከፍተኛ ነጥብ",
    maxScorePlaceholder: "ከፍተኛ ነጥብ",
    creating: "በመፍጠር ላይ…",
    createExam: "ፈተና ፍጠር",
    cancel: "ሰርዝ",
    requiredMessage: "ስም፣ የፈተና ዓይነት፣ ክፍል እና ትምህርት አይነት ያስፈልጋሉ",
    createdToast: "ፈተና ተፈጥሯል",
    createdDesc: "{name} ወደ ፈተና መርሃ ግብር ተጨምሯል።",
    permissionDenied: "ፈተናዎችን የመፍጠር ፈቃድ የለዎትም",
    createFailed: "ፈተና መፍጠር አልተሳካም",
  },
  om: {
    title: "Qormaata fi Bu'aa",
    description: "Sagantaa qormaataa mana barumsaa keessanii, fi bu'aa irratti galmeeffame.",
    breadcrumbAcademic: "Barnoota",
    breadcrumbExams: "Qormaata",
    tabExams: "Qormaata",
    tabResults: "Bu'aa",
    searchExamsPlaceholder: "Maqaa, gosa, barnoota yookaan kutaan barbaadi...",
    newExam: "Qormaata Haaraa",
    noExams: "Qormaanonni hin argamne",
    noExamsDesc: "Sagantaa kessuuf qormaata jalqabaa uumi, yookaan barbaacha kee haqi.",
    colName: "Maqaa",
    colType: "Gosa",
    colSubject: "Barnoota",
    colClass: "Kutaa",
    colMax: "Ol'aanaa",
    colDate: "Guyyaa",
    failedLoadExams: "Qormaanota fe'uu hin dandeenye",
    failedLoadResults: "Bu'aa fe'uu hin dandeenye",
    searchResultsPlaceholder: "Barataa, qormaata yookaan barnootaan barbaadi...",
    noResults: "Bu'aan hin argamne",
    noResultsDesc: "Barsiisonni qabxii qormaataa galmeessanii booda bu'aan asitti mul'ata.",
    filterByExam: "Qormaataan filter godhi",
    allExams: "Qormaata Hunda",
    colStudent: "Barataa",
    colExam: "Qormaata",
    colScore: "Qabxii",
    colGrade: "Sadarkaa",
    colRemarks: "Yaada",
    createExamTitle: "Qormaata Uumi",
    examNamePlaceholder: "Maqaa qormaataa (fakkeenyaaf Herrega Giddugaleessaa) *",
    examTypePlaceholder: "Gosa qormaataa *",
    classPlaceholder: "Kutaa *",
    subjectPlaceholder: "Barnoota *",
    pickClassFirst: "Dura kutaa filadhu *",
    examDateLabel: "Guyyaa qormaataa",
    maxScoreLabel: "Qabxii ol'aanaa",
    maxScorePlaceholder: "Qabxii ol'aanaa",
    creating: "Uumaa jira…",
    createExam: "Qormaata Uumi",
    cancel: "Haqi",
    requiredMessage: "Maqaa, gosa qormaataa, kutaa fi barnootni barbaachisu",
    createdToast: "Qormaata uumameera",
    createdDesc: "{name} sagantaa qormaataatti dabalaman.",
    permissionDenied: "Qormaata uumuuf eeyyama hin qabdu",
    createFailed: "Qormaata uumuu hin dandeenye",
  },
  ti: {
    title: "ፈተናታትን ውጽኢታትን",
    description: "መደብ ፈተናታት ቤት ትምህርትኹም፣ ከምኡውን ብዛዕባኡ ዝተመዝገቡ ውጽኢታት።",
    breadcrumbAcademic: "ትምህርታዊ",
    breadcrumbExams: "ፈተናታት",
    tabExams: "ፈተናታት",
    tabResults: "ውጽኢታት",
    searchExamsPlaceholder: "ብስም፣ ብዓይነት፣ ብትምህርቲ ወይ ብክፍሊ ድለ...",
    newExam: "ሓድሽ ፈተና",
    noExams: "ፈተናታት ኣይተረኽቡን",
    noExamsDesc: "ንምድላው ቀዳማይ ፈተና ፍጠሩ ወይ ድልያኹም ኣጽርዩ።",
    colName: "ስም",
    colType: "ዓይነት",
    colSubject: "ትምህርቲ",
    colClass: "ክፍሊ",
    colMax: "ከፍተኛ",
    colDate: "ዕለት",
    failedLoadExams: "ፈተናታት ምጽዓን ኣይተኻእለን",
    failedLoadResults: "ውጽኢታት ምጽዓን ኣይተኻእለን",
    searchResultsPlaceholder: "ብተምሃራይ፣ ብፈተና ወይ ብትምህርቲ ድለ...",
    noResults: "ውጽኢታት ኣይተረኽቡን",
    noResultsDesc: "መምህራን ነጥብታት ፈተና ምስ መዝገቡ ውጽኢታት ኣብዚ ይርአሉ።",
    filterByExam: "ብፈተና ኣጻርይ",
    allExams: "ኩሎም ፈተናታት",
    colStudent: "ተምሃራይ",
    colExam: "ፈተና",
    colScore: "ነጥቢ",
    colGrade: "ደረጃ",
    colRemarks: "ሓሳብ",
    createExamTitle: "ፈተና ፍጠር",
    examNamePlaceholder: "ስም ፈተና (ኣብነት፡ ማእከላይ ጊዜ ሒሳብ) *",
    examTypePlaceholder: "ዓይነት ፈተና *",
    classPlaceholder: "ክፍሊ *",
    subjectPlaceholder: "ትምህርቲ *",
    pickClassFirst: "ቀደም ክፍሊ ምረጹ *",
    examDateLabel: "ዕለት ፈተና",
    maxScoreLabel: "ከፍተኛ ነጥቢ",
    maxScorePlaceholder: "ከፍተኛ ነጥቢ",
    creating: "ይፍጠር ኣሎ…",
    createExam: "ፈተና ፍጠር",
    cancel: "ሰርዝ",
    requiredMessage: "ስም፣ ዓይነት ፈተና፣ ክፍልን ትምህርትን የድልዩ",
    createdToast: "ፈተና ተፈጢሩ",
    createdDesc: "{name} ናብ መደብ ፈተናታት ተወሲኹ።",
    permissionDenied: "ፈተናታት ንምፍጣር ፍቓድ የብልኩምን",
    createFailed: "ፈተና ምፍጣር ኣይተኻእለን",
  },
}

export default function ExamsPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [tab, setTab] = useState<Tab>("exams")
  const [search, setSearch] = useState("")
  const [examFilter, setExamFilter] = useState("")
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)

  const periods = [
    { label: t.tabExams, value: "exams" },
    { label: t.tabResults, value: "results" },
  ]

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
      toast({ title: t.requiredMessage, variant: "destructive" })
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
      toast({ title: t.createdToast, description: t.createdDesc.replace("{name}", form.name.trim()) })
      setForm(EMPTY_FORM)
      setShowForm(false)
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status
      toast({
        title: status === 403 ? t.permissionDenied : t.createFailed,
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
          title={t.title}
          description={t.description}
          breadcrumbs={[{ label: t.breadcrumbAcademic }, { label: t.breadcrumbExams }]}
          totalItems={filteredExams.length}
          periods={periods}
          selectedPeriod={tab}
          onPeriodChange={switchTab}
          loading={examsLoading}
          error={examsError ? message(examsError, t.failedLoadExams) : undefined}
          onRetry={() => refetchExams()}
          searchPlaceholder={t.searchExamsPlaceholder}
          onSearch={setSearch}
          onCreateLabel={t.newExam}
          onCreateClick={() => setShowForm(!showForm)}
          emptyTitle={t.noExams}
          emptyDescription={t.noExamsDesc}
          columns={[
            { key: "name", header: t.colName, render: (e) => <span className="font-medium">{e.name}</span> },
            { key: "type", header: t.colType, render: (e) => <span>{e.exam_type_name || "—"}</span> },
            { key: "subject", header: t.colSubject, render: (e) => <span>{e.subject_name || "—"}</span> },
            { key: "class", header: t.colClass, render: (e) => <span>{e.class_name || "—"}</span> },
            { key: "max", header: t.colMax, align: "right", render: (e) => <span className="tnum">{e.max_score ?? "—"}</span> },
            {
              key: "date",
              header: t.colDate,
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
          title={t.title}
          description={t.description}
          breadcrumbs={[{ label: t.breadcrumbAcademic }, { label: t.breadcrumbExams }]}
          totalItems={filteredResults.length}
          periods={periods}
          selectedPeriod={tab}
          onPeriodChange={switchTab}
          loading={resultsLoading}
          error={resultsError ? message(resultsError, t.failedLoadResults) : undefined}
          onRetry={() => refetchResults()}
          searchPlaceholder={t.searchResultsPlaceholder}
          onSearch={setSearch}
          emptyTitle={t.noResults}
          emptyDescription={t.noResultsDesc}
          extraFilters={
            <select
              value={examFilter}
              onChange={(e) => setExamFilter(e.target.value)}
              aria-label={t.filterByExam}
              className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="">{t.allExams}</option>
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
            { key: "student", header: t.colStudent, render: (r) => <span className="font-medium">{r.student_name || "—"}</span> },
            { key: "exam", header: t.colExam, render: (r) => <span>{r.exam_name || "—"}</span> },
            { key: "subject", header: t.colSubject, render: (r) => <span>{r.subject_name || "—"}</span> },
            {
              key: "score",
              header: t.colScore,
              align: "right",
              render: (r) => (
                <span className="tnum">
                  {r.score}
                  {r.max_score != null ? ` / ${r.max_score}` : ""}
                </span>
              ),
            },
            { key: "grade", header: t.colGrade, render: (r) => <span className="font-medium">{r.grade || "—"}</span> },
            {
              key: "date",
              header: t.colDate,
              render: (r) => (
                <span className="text-muted-foreground">
                  {r.exam_date ? new Date(r.exam_date).toLocaleDateString() : "—"}
                </span>
              ),
            },
            { key: "remarks", header: t.colRemarks, render: (r) => <span className="text-muted-foreground">{r.remarks || "—"}</span> },
          ]}
          data={filteredResults}
          keyExtractor={(r) => r.id}
        />
      )}

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle>{t.createExamTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="grid gap-4 md:grid-cols-3">
              <Input placeholder={t.examNamePlaceholder} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              <Select value={form.exam_type_id} onValueChange={(v) => setForm({ ...form, exam_type_id: v })}>
                <SelectTrigger>
                  <SelectValue placeholder={t.examTypePlaceholder} />
                </SelectTrigger>
                <SelectContent>
                  {(examTypes ?? []).map((et) => (
                    <SelectItem key={et.id} value={et.id}>
                      {et.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={form.class_id} onValueChange={(v) => setForm({ ...form, class_id: v, subject_id: "" })}>
                <SelectTrigger>
                  <SelectValue placeholder={t.classPlaceholder} />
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
                  <SelectValue placeholder={form.class_id ? t.subjectPlaceholder : t.pickClassFirst} />
                </SelectTrigger>
                <SelectContent>
                  {subjectOptions.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input type="date" aria-label={t.examDateLabel} value={form.exam_date} onChange={(e) => setForm({ ...form, exam_date: e.target.value })} />
              <Input type="number" min="1" placeholder={t.maxScorePlaceholder} aria-label={t.maxScoreLabel} value={form.max_score} onChange={(e) => setForm({ ...form, max_score: e.target.value })} />
              <div className="flex gap-2 md:col-span-3">
                <Button type="submit" disabled={createExam.isPending}>
                  <Plus className="mr-1 h-4 w-4" />
                  {createExam.isPending ? t.creating : t.createExam}
                </Button>
                <Button type="button" variant="outline" onClick={() => setShowForm(false)}>
                  {t.cancel}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
