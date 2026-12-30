"use client"

import { useState, useRef } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { academicService, studentService } from "@/services/api"
import api from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { Save, Download, Upload } from "lucide-react"
import { useExams, useClasses } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    failed: "Failed",
    noScores: "No scores to save",
    scoresSaved: "{count} scores saved",
    failedToSave: "Failed to save",
    selectExamFirst: "Select an exam first",
    exportFailed: "Export failed",
    resultsImported: "Results imported",
    importFailed: "Import failed",
    heading: "Gradebook",
    importing: "Importing...",
    importExcel: "Import Excel",
    exportExcel: "Export Excel",
    classLabel: "Class",
    selectClass: "Select class",
    examLabel: "Exam",
    selectExam: "Select exam",
    loadStudents: "Load Students",
    scoresFor: "Scores for {count} students",
    saving: "Saving...",
    saveAll: "Save All",
    name: "Name",
    studentId: "Student ID",
    score: "Score",
  },
  am: {
    failed: "አልተሳካም",
    noScores: "የሚቀመጡ ውጤቶች የሉም",
    scoresSaved: "{count} ውጤቶች ተቀምጠዋል",
    failedToSave: "ማስቀመጥ አልተሳካም",
    selectExamFirst: "መጀመሪያ ፈተና ይምረጡ",
    exportFailed: "ማስወጣት አልተሳካም",
    resultsImported: "ውጤቶች ተመስጥተዋል",
    importFailed: "ማስገባት አልተሳካም",
    heading: "የውጤት መዝገብ",
    importing: "በማስገባት ላይ...",
    importExcel: "Excel አስገባ",
    exportExcel: "Excel አውጣ",
    classLabel: "ክፍል",
    selectClass: "ክፍል ይምረጡ",
    examLabel: "ፈተና",
    selectExam: "ፈተና ይምረጡ",
    loadStudents: "ተማሪዎችን ጫን",
    scoresFor: "የ{count} ተማሪዎች ውጤቶች",
    saving: "በማስቀመጥ ላይ...",
    saveAll: "ሁሉንም አስቀምጥ",
    name: "ስም",
    studentId: "የተማሪ መለያ",
    score: "ውጤት",
  },
  om: {
    failed: "Hin milkoofne",
    noScores: "Qabxiiwwan olkaa'amu hin jiran",
    scoresSaved: "Qabxiiwwan {count} olkaa'amanii jiru",
    failedToSave: "Olkaa'uun hin milkoofne",
    selectExamFirst: "Dursa qormaata filadhu",
    exportFailed: "Al-kaa'uun hin milkoofne",
    resultsImported: "Bu'aan galmaa'eera",
    importFailed: "Galchuun hin milkoofne",
    heading: "Galmee Qabxiiwwanii",
    importing: "Galchaa jira...",
    importExcel: "Excel Galchi",
    exportExcel: "Excel Al-kaa'i",
    classLabel: "Kutaa",
    selectClass: "Kutaa filadhu",
    examLabel: "Qormaata",
    selectExam: "Qormaata filadhu",
    loadStudents: "Barattoota Fe'i",
    scoresFor: "Qabxiiwwan barattoota {count}",
    saving: "Olkaa'aa jira...",
    saveAll: "Hunda Olkaa'i",
    name: "Maqaa",
    studentId: "Eenyummeessa Barataa",
    score: "Qabxii",
  },
  ti: {
    failed: "ኣይተኻእለን",
    noScores: "ዝቕመጡ ነጥብታት የለዉን",
    scoresSaved: "{count} ነጥብታት ተቐሚጦም",
    failedToSave: "ምቕማጥ ኣይተኻእለን",
    selectExamFirst: "ቀደም ፈተና ምረጹ",
    exportFailed: "ምውጻእ ኣይተኻእለን",
    resultsImported: "ውጽኢታት ተኣቲዖም",
    importFailed: "ምእታው ኣይተኻእለን",
    heading: "መዝገብ ነጥብታት",
    importing: "ይኣቱ ኣሎ...",
    importExcel: "Excel ኣእቱ",
    exportExcel: "Excel ኣውጽእ",
    classLabel: "ክፍሊ",
    selectClass: "ክፍሊ ምረጹ",
    examLabel: "ፈተና",
    selectExam: "ፈተና ምረጹ",
    loadStudents: "ተምሃሮ ጽዓኑ",
    scoresFor: "ነጥብታት ን{count} ተምሃሮ",
    saving: "ይቕመጥ ኣሎ...",
    saveAll: "ኩሉ ኣቐምጥ",
    name: "ስም",
    studentId: "መለለዪ ተምሃራይ",
    score: "ነጥቢ",
  },
}

export default function GradebookPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: examsData } = useExams()
  const { data: classesData } = useClasses()
  const exams = examsData ?? []
  const classes = classesData ?? []
  const [selectedExam, setSelectedExam] = useState("")
  const [selectedClass, setSelectedClass] = useState("")
  const [students, setStudents] = useState<any[]>([])
  const [scores, setScores] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [importing, setImporting] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const loadStudents = async () => {
    if (!selectedClass || !selectedExam) return
    setLoading(true)
    try {
      const res = await studentService.list({ class_id: selectedClass, limit: 100 })
      setStudents(res.data || [])
      const existingRes = await academicService.examResults.list({ exam_id: selectedExam }).catch(() => ({ data: [] }))
      const existing = existingRes.data || []
      const scoreMap: Record<string, string> = {}
      existing.forEach((r: any) => { scoreMap[r.student_id] = String(r.score) })
      setScores(scoreMap)
    } catch { toast({ title: t.failed, variant: "destructive" }) }
    setLoading(false)
  }

  const saveAll = async () => {
    setSaving(true)
    const results = students.map((s: any) => ({
      exam_id: selectedExam, student_id: s.id, score: parseFloat(scores[s.id]) || 0
    })).filter(r => r.score > 0)
    if (results.length === 0) { toast({ title: t.noScores, variant: "destructive" }); setSaving(false); return }
    try {
      await api.post("/exam-results/bulk", { results })
      toast({ title: t.scoresSaved.replace("{count}", String(results.length)) })
    } catch { toast({ title: t.failedToSave, variant: "destructive" }) }
    setSaving(false)
  }

  const exportExcel = () => {
    if (!selectedExam) { toast({ title: t.selectExamFirst, variant: "destructive" }); return }
    api.get("/exam-results/export-excel", { params: { exam_id: selectedExam }, responseType: "blob" }).then((res: any) => {
      const url = URL.createObjectURL(new Blob([res.data]))
      const a = document.createElement("a"); a.href = url; a.download = "exam_results.xlsx"; a.click()
      URL.revokeObjectURL(url)
    }).catch(() => toast({ title: t.exportFailed, variant: "destructive" }))
  }

  const handleExcelImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    setImporting(true)
    const formData = new FormData()
    formData.append("file", f)
    try {
      const res = await api.post("/exam-results/import-excel", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      toast({ title: res.data.message || t.resultsImported })
      loadStudents()
    } catch (err: any) {
      toast({ title: err.response?.data?.detail || t.importFailed, variant: "destructive" })
    }
    setImporting(false)
    if (fileRef.current) fileRef.current.value = ""
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">{t.heading}</h1>
        <div className="flex gap-2">
          <input ref={fileRef} type="file" accept=".xlsx,.xls" onChange={handleExcelImport} className="hidden" />
          <Button variant="outline" size="sm" disabled={!selectedExam || importing} onClick={() => fileRef.current?.click()}>
            <Upload className="mr-2 h-4 w-4" />{importing ? t.importing : t.importExcel}
          </Button>
          <Button variant="outline" size="sm" disabled={!selectedExam} onClick={exportExcel}>
            <Download className="mr-2 h-4 w-4" />{t.exportExcel}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-4">
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium">{t.classLabel}</label>
          <select value={selectedClass} onChange={e => setSelectedClass(e.target.value)} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm w-60">
            <option value="">{t.selectClass}</option>
            {classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium">{t.examLabel}</label>
          <select value={selectedExam} onChange={e => setSelectedExam(e.target.value)} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm w-60">
            <option value="">{t.selectExam}</option>
            {exams.map((e: any) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        </div>
        <div className="flex items-end">
          <Button onClick={loadStudents} disabled={!selectedClass || !selectedExam || loading}>{t.loadStudents}</Button>
        </div>
      </div>

      {students.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>{t.scoresFor.replace("{count}", String(students.length))}</CardTitle>
              <Button onClick={saveAll} disabled={saving}><Save className="mr-2 h-4 w-4" />{saving ? t.saving : t.saveAll}</Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="p-4 font-medium">#</th><th className="p-4 font-medium">{t.name}</th><th className="p-4 font-medium">{t.studentId}</th><th className="p-4 font-medium w-32">{t.score}</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s: any, i: number) => (
                  <tr key={s.id} className="border-b last:border-0 hover:bg-muted/50">
                    <td className="p-4 text-muted-foreground">{i + 1}</td>
                    <td className="p-4 font-medium">{s.first_name} {s.last_name}</td>
                    <td className="p-4 text-xs">{s.student_id}</td>
                    <td className="p-4">
                      <Input type="number" step="0.5" min="0" max="100" placeholder={t.score}
                        value={scores[s.id] || ""}
                        onChange={e => setScores({...scores, [s.id]: e.target.value})}
                        className="h-9 w-24" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
