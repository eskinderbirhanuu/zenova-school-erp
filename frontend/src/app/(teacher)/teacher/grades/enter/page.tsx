"use client"

import { useState, useCallback, useMemo, useRef } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"
import { academicService, studentService } from "@/services/api"
import { useMyProfile, useMySubjects, useExams } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import { Loader2, ArrowLeft, Save, AlertCircle } from "lucide-react"
import { PageHeader } from "@/components/ui/page-header"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    failedLoad: "Failed to load students",
    noScores: "No scores entered",
    saved: "Saved {count} grades successfully",
    failedSave: "Failed to save grades",
    enterGrades: "Enter Grades",
    studentsCount: "{count} students",
    allHaveGrades: "All students have grades",
    allHaveGradesDesc: "Every student in this class already has a score for this exam.",
    backToSelection: "Back to selection",
    studentScores: "Student Scores",
    scorePlaceholder: "Score",
    cancel: "Cancel",
    saveGrades: "Save {count} Grades",
    gradeEntry: "Grade Entry",
    gradeEntryDesc: "Select a subject and exam to enter scores",
    selectExam: "Select Exam",
    subject: "Subject",
    chooseSubject: "Choose a subject...",
    exam: "Exam",
    chooseExam: "Choose an exam...",
    maxLabel: "max: {max}",
    loadStudents: "Load Students",
  },
  am: {
    failedLoad: "ተማሪዎችን መጫን አልተሳካም",
    noScores: "ምንም ውጤት አልገባም",
    saved: "{count} ውጤቶች በተሳካ ሁኔታ ተቀምጠዋል",
    failedSave: "ውጤቶችን ማስቀመጥ አልተሳካም",
    enterGrades: "ውጤቶችን አስገባ",
    studentsCount: "{count} ተማሪዎች",
    allHaveGrades: "ሁሉም ተማሪዎች ውጤት አላቸው",
    allHaveGradesDesc: "በዚህ ክፍል ውስጥ ያሉ ሁሉም ተማሪዎች ለዚህ ፈተና ውጤት አላቸው።",
    backToSelection: "ወደ ምርጫ ተመለስ",
    studentScores: "የተማሪዎች ውጤቶች",
    scorePlaceholder: "ውጤት",
    cancel: "ሰርዝ",
    saveGrades: "{count} ውጤቶችን አስቀምጥ",
    gradeEntry: "ውጤት ማስገባት",
    gradeEntryDesc: "ውጤቶችን ለማስገባት ትምህርት አይነት እና ፈተና ይምረጡ",
    selectExam: "ፈተና ምረጥ",
    subject: "ትምህርት አይነት",
    chooseSubject: "ትምህርት አይነት ይምረጡ...",
    exam: "ፈተና",
    chooseExam: "ፈተና ይምረጡ...",
    maxLabel: "ከፍተኛ: {max}",
    loadStudents: "ተማሪዎችን ጫን",
  },
  om: {
    failedLoad: "Barattoota fe'uu hin dandeenye",
    noScores: "Qabxiin hin galin",
    saved: "Qabxiilee {count} milkaa'inaan olkaa'aman",
    failedSave: "Qabxiilee olkaa'uu hin dandeenye",
    enterGrades: "Qabxiilee Galchi",
    studentsCount: "Barattoota {count}",
    allHaveGrades: "Barattoonni hundi qabxii qabu",
    allHaveGradesDesc: "Barattoonni kutaa kanaa hundi qormaata kanaaf qabxii duraan qabu.",
    backToSelection: "Gara filannootti deebi'i",
    studentScores: "Qabxiilee Barattootaa",
    scorePlaceholder: "Qabxii",
    cancel: "Haqi",
    saveGrades: "Qabxiilee {count} Olkaa'i",
    gradeEntry: "Qabxii Galchuu",
    gradeEntryDesc: "Qabxii galchuuf barnoota fi qormaata filadhaa",
    selectExam: "Qormaata Filadhu",
    subject: "Barnoota",
    chooseSubject: "Barnoota filadhu...",
    exam: "Qormaata",
    chooseExam: "Qormaata filadhu...",
    maxLabel: "ol'aanaa: {max}",
    loadStudents: "Barattoota Fe'i",
  },
  ti: {
    failedLoad: "ተማሃሮ ምጽዓን ኣይተኻእለን",
    noScores: "ዝእተወ ነጥቢ የለን",
    saved: "{count} ውጤታት ብዓወት ተዓቂቦም",
    failedSave: "ውጤታት ምዕቃብ ኣይተኻእለን",
    enterGrades: "ውጤታት ኣእቱ",
    studentsCount: "{count} ተማሃሮ",
    allHaveGrades: "ኩሎም ተማሃሮ ውጤት ኣለዎም",
    allHaveGradesDesc: "ኣብዚ ክፍሊ ዘለዉ ኩሎም ተማሃሮ ንዚ ፈተና ውጤት ኣለዎም።",
    backToSelection: "ናብ ምምራጽ ተመለስ",
    studentScores: "ናይ ተማሃሮ ነጥብታት",
    scorePlaceholder: "ነጥቢ",
    cancel: "ሰርዝ",
    saveGrades: "{count} ውጤታት ዓቅብ",
    gradeEntry: "ውጤት ምእታው",
    gradeEntryDesc: "ውጤት ንምእታው ትምህርቲን ፈተናን ምረጽ",
    selectExam: "ፈተና ምረጽ",
    subject: "ትምህርቲ",
    chooseSubject: "ትምህርቲ ምረጽ...",
    exam: "ፈተና",
    chooseExam: "ፈተና ምረጽ...",
    maxLabel: "ዝለዓለ: {max}",
    loadStudents: "ተማሃሮ ጽዓን",
  },
}

interface Student { id: string; student_id: string; full_name: string }

export default function GradeEntryPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [submitting, setSubmitting] = useState(false)
  const [step, setStep] = useState<"select" | "enter">("select")

  const [students, setStudents] = useState<Student[]>([])

  const [selectedSubject, setSelectedSubject] = useState("")
  const [selectedExam, setSelectedExam] = useState("")
  const [scores, setScores] = useState<Record<string, string>>({})
  // Fast mark entry: Enter (or ↓) jumps to the next student's score input.
  const scoreRefs = useRef<(HTMLInputElement | null)[]>([])
  const { data: meData, isLoading: loadingProfile } = useMyProfile()
  const { data: subjectsData, isLoading: loadingSubjects } = useMySubjects()
  const { data: examsData } = useExams(selectedSubject ? { subject_id: selectedSubject } : {})

  const subjects = subjectsData || []
  const exams = useMemo(() => selectedSubject ? (examsData || []) : [], [selectedSubject, examsData])
  const me = meData

  const [, setLoadingStudents] = useState(false)

  const handleLoadStudents = useCallback(async () => {
    if (!selectedExam) return
    setLoadingStudents(true)
    try {
      const exam = exams.find((e: any) => e.id === selectedExam)
      if (!exam) return
      const res = await studentService.list({ limit: 200 })
      const allStudents: Student[] = (res.data || []) as any
      const existing = await academicService.examResults.list({ exam_id: selectedExam })
      const existingStudentIds = new Set((existing.data || []).map((r: any) => r.student_id))

      const initialScores: Record<string, string> = {}
      existing.data?.forEach((r: any) => { initialScores[r.student_id] = String(r.score ?? "") })

      setStudents(allStudents.filter((s: any) => !existingStudentIds.has(s.id)))
      setScores(initialScores)
      setStep("enter")
    } catch {
      toast({ title: t.failedLoad, variant: "destructive" })
    } finally {
      setLoadingStudents(false)
    }
  }, [selectedExam, exams, t])

  const handleSubmit = async () => {
    if (!selectedExam) return
    setSubmitting(true)
    const results = students
      .filter(s => scores[s.id] && scores[s.id].trim() !== "")
      .map(s => ({
        exam_id: selectedExam,
        student_id: s.id,
        score: parseFloat(scores[s.id]),
      }))

    if (results.length === 0) {
      toast({ title: t.noScores, variant: "destructive" })
      setSubmitting(false)
      return
    }

    try {
      await academicService.examResults.bulkCreate(results as any)
      toast({ title: t.saved.replace("{count}", String(results.length)) })
      setStep("select")
      setSelectedExam("")
      setScores({})
      setStudents([])
    } catch (err: any) {
      toast({ title: err.response?.data?.detail || t.failedSave, variant: "destructive" })
    } finally {
      setSubmitting(false)
    }
  }

  if ((loadingProfile || loadingSubjects) && !me) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (step === "enter") {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => setStep("select")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <PageHeader
            title={t.enterGrades}
            description={`${t.studentsCount.replace("{count}", String(students.length))} • ${exams.find((e: any) => e.id === selectedExam)?.name || ""}`}
          />
        </div>

        {students.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <AlertCircle className="h-10 w-10 text-muted-foreground mb-3" />
              <p className="text-lg font-medium">{t.allHaveGrades}</p>
              <p className="text-sm text-muted-foreground mt-1">{t.allHaveGradesDesc}</p>
              <Button variant="outline" className="mt-4" onClick={() => setStep("select")}>{t.backToSelection}</Button>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>{t.studentScores}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {students.map((s: any, idx: number) => (
                  <div key={s.id} className="flex items-center gap-4 p-3 rounded-lg border bg-card/50">
                    <span className="flex-1 text-sm font-medium truncate">{s.full_name || s.student_id}</span>
                    <Input
                      ref={el => { scoreRefs.current[idx] = el }}
                      type="number"
                      inputMode="decimal"
                      min="0"
                      max={exams.find((e: any) => e.id === selectedExam)?.max_score || 100}
                      step="0.5"
                      placeholder={t.scorePlaceholder}
                      className="w-24 h-9 text-sm text-right tabular-nums"
                      value={scores[s.id] || ""}
                      onChange={e => setScores(prev => ({ ...prev, [s.id]: e.target.value }))}
                      onKeyDown={e => {
                        if (e.key === "Enter" || e.key === "ArrowDown") {
                          e.preventDefault()
                          scoreRefs.current[idx + 1]?.focus()
                          scoreRefs.current[idx + 1]?.select()
                        } else if (e.key === "ArrowUp") {
                          e.preventDefault()
                          scoreRefs.current[idx - 1]?.focus()
                          scoreRefs.current[idx - 1]?.select()
                        }
                      }}
                    />
                    <span className="text-xs text-muted-foreground w-8 text-center">
                      / {exams.find((e: any) => e.id === selectedExam)?.max_score || "—"}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {students.length > 0 && (
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setStep("select")}>{t.cancel}</Button>
            <Button onClick={handleSubmit} disabled={submitting}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="mr-2 h-4 w-4" />}
              {t.saveGrades.replace("{count}", String(students.filter((s: any) => scores[s.id] && scores[s.id].trim() !== "").length))}
            </Button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t.gradeEntry} description={t.gradeEntryDesc} />

      <Card>
        <CardHeader>
          <CardTitle>{t.selectExam}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>{t.subject}</Label>
            <Select value={selectedSubject} onValueChange={setSelectedSubject}>
              <SelectTrigger>
                <SelectValue placeholder={t.chooseSubject} />
              </SelectTrigger>
              <SelectContent>
                {subjects.map((s: any) => (
                  <SelectItem key={s.id} value={s.id}>{s.name} ({s.code})</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {selectedSubject && (
            <div className="space-y-2">
              <Label>{t.exam}</Label>
              <Select value={selectedExam} onValueChange={setSelectedExam}>
                <SelectTrigger>
                  <SelectValue placeholder={t.chooseExam} />
                </SelectTrigger>
                <SelectContent>
                  {exams.map((e: any) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.name} ({t.maxLabel.replace("{max}", String(e.max_score))})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {selectedExam && (
            <Button onClick={handleLoadStudents} className="w-full">
              {t.loadStudents}
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
