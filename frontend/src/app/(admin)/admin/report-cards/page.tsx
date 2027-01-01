"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"
import { PageHeader } from "@/components/ui/page-header"
import { useStudents, useSemesters, useReportCards, useAcademicYears } from "@/hooks/queries"
import api from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { Loader2, FileText, Download, Plus } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Report Cards", description: "Generate and view student report cards",
    generateReportCard: "Generate Report Card",
    academicYear: "Academic Year", selectYear: "Select year...",
    student: "Student", selectStudent: "Select student...",
    semester: "Semester", selectSemester: "Select semester...",
    generate: "Generate", generatedReportCards: "Generated Report Cards",
    noReportCards: "No report cards generated yet.",
    studentCol: "Student", semesterCol: "Semester", generatedCol: "Generated", view: "View",
    selectStudentSemester: "Select student and semester",
    generatedFor: "Report card generated for {name}",
    failedToGenerate: "Failed to generate",
  },
  am: {
    title: "የውጤት ካርዶች", description: "የተማሪ የውጤት ካርዶችን ፍጠርና ይመልከቱ",
    generateReportCard: "የውጤት ካርድ ፍጠር",
    academicYear: "የትምህርት ዓመት", selectYear: "ዓመት ይምረጡ...",
    student: "ተማሪ", selectStudent: "ተማሪ ይምረጡ...",
    semester: "ሴሜስተር", selectSemester: "ሴሜስተር ይምረጡ...",
    generate: "ፍጠር", generatedReportCards: "የተፈጠሩ የውጤት ካርዶች",
    noReportCards: "እስካሁን ምንም የውጤት ካርድ አልተፈጠረም።",
    studentCol: "ተማሪ", semesterCol: "ሴሜስተር", generatedCol: "የተፈጠረበት", view: "ይመልከቱ",
    selectStudentSemester: "ተማሪና ሴሜስተር ይምረጡ",
    generatedFor: "የውጤት ካርድ ለ{name} ተፈጥሯል",
    failedToGenerate: "መፍጠር አልተሳካም",
  },
  om: {
    title: "Kaardiiwwan Bu'aa", description: "Kaardiiwwan bu'aa barattootaa uumii ilaalaa",
    generateReportCard: "Kaardii Bu'aa Uumi",
    academicYear: "Waggaa Barnootaa", selectYear: "Waggaa filadhu...",
    student: "Barataa", selectStudent: "Barataa filadhu...",
    semester: "Simisteera", selectSemester: "Simisteera filadhu...",
    generate: "Uumi", generatedReportCards: "Kaardiiwwan Bu'aa Uumamani",
    noReportCards: "Ammaaf kaardiiwwan bu'aa hin uumamne.",
    studentCol: "Barataa", semesterCol: "Simisteera", generatedCol: "Uumame", view: "Ilaali",
    selectStudentSemester: "Barataa fi simisteera filadhu",
    generatedFor: "Kaardiin bu'aa {name} uumameera",
    failedToGenerate: "Uumuun hin milkoofne",
  },
  ti: {
    title: "ካርዳት ውጤት", description: "ካርዳት ውጤት ተማሃሮ ፍጠርን ርአን",
    generateReportCard: "ካርድ ውጤት ፍጠር",
    academicYear: "ዓመት ትምህርቲ", selectYear: "ዓመት ምረጽ...",
    student: "ተማሃራይ", selectStudent: "ተማሃራይ ምረጽ...",
    semester: "ሴሜስተር", selectSemester: "ሴሜስተር ምረጽ...",
    generate: "ፍጠር", generatedReportCards: "ዝተፈጠሩ ካርዳት ውጤት",
    noReportCards: "ክሳብ ሕጂ ዝተፈጠረ ካርድ ውጤት የለን።",
    studentCol: "ተማሃራይ", semesterCol: "ሴሜስተር", generatedCol: "ዝተፈጠረ", view: "ርአ",
    selectStudentSemester: "ተማሃራይን ሴሜስተርን ምረጽ",
    generatedFor: "ካርድ ውጤት ን{name} ተፈጢሩ",
    failedToGenerate: "ምፍጣር ኣይተኻእለን",
  },
}

export default function ReportCardsPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: students = [], isLoading: studentsLoading } = useStudents({ limit: 500 } as any)
  const { data: years = [] } = useAcademicYears()
  const [selectedYear, setSelectedYear] = useState("")
  const [selectedStudent, setSelectedStudent] = useState("")
  const [selectedSemester, setSelectedSemester] = useState("")

  // Default to the current academic year; GET /semesters needs one (QA bug B10).
  // Derived rather than written from an effect: the first year is the default
  // until the user (or the fetch) picks another one.
  const defaultYear = ((years as any[]).find((y: any) => y.is_current) ?? (years as any[])[0])?.id ?? ""
  const effectiveYear = selectedYear || defaultYear

  const { data: semesters = [], isLoading: semestersLoading } = useSemesters(
    effectiveYear ? { academic_year_id: effectiveYear } : undefined,
  )
  const { data: cards = [], isLoading: cardsLoading, refetch: refetchCards } = useReportCards()
  const [generating, setGenerating] = useState(false)

  const loading = studentsLoading || semestersLoading || cardsLoading

  const handleGenerate = async () => {
    if (!selectedStudent || !selectedSemester) {
      toast({ title: t.selectStudentSemester, variant: "destructive" })
      return
    }
    setGenerating(true)
    try {
      const res = await api.post("/report-cards/generate", null, {
        params: { student_id: selectedStudent, semester_id: selectedSemester },
      })
      toast({ title: t.generatedFor.replace("{name}", res.data.student_name) })
      refetchCards()
    } catch (err: any) {
      toast({ title: err.response?.data?.detail || t.failedToGenerate, variant: "destructive" })
    } finally {
      setGenerating(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t.title} description={t.description} />

      <Card>
        <CardHeader><CardTitle>{t.generateReportCard}</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">{t.academicYear}</label>
              <Select
                value={effectiveYear}
                onValueChange={(v) => { setSelectedYear(v); setSelectedSemester("") }}
              >
                <SelectTrigger><SelectValue placeholder={t.selectYear} /></SelectTrigger>
                <SelectContent>
                  {years.map((y: any) => (
                    <SelectItem key={y.id} value={y.id}>{y.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{t.student}</label>
              <Select value={selectedStudent} onValueChange={setSelectedStudent}>
                <SelectTrigger><SelectValue placeholder={t.selectStudent} /></SelectTrigger>
                <SelectContent>
                  {students.map((s: any) => (
                    <SelectItem key={s.id} value={s.id}>{s.full_name || s.student_id}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{t.semester}</label>
              <Select value={selectedSemester} onValueChange={setSelectedSemester}>
                <SelectTrigger><SelectValue placeholder={t.selectSemester} /></SelectTrigger>
                <SelectContent>
                  {semesters.map((s: any) => (
                    <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <Button onClick={handleGenerate} disabled={generating} className="w-full">
                {generating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="mr-2 h-4 w-4" />}
                {t.generate}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t.generatedReportCards}</CardTitle></CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin" /></div>
          ) : cards.length === 0 ? (
            <div className="flex flex-col items-center py-12 text-center">
              <FileText className="h-10 w-10 text-muted-foreground mb-3" />
              <p className="text-muted-foreground">{t.noReportCards}</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="p-4 font-medium">{t.studentCol}</th>
                  <th className="p-4 font-medium">{t.semesterCol}</th>
                  <th className="p-4 font-medium">{t.generatedCol}</th>
                  <th className="p-4 font-medium w-24"></th>
                </tr>
              </thead>
              <tbody>
                {cards.map((c: any) => (
                  <tr key={c.id} className="border-b last:border-0 hover:bg-muted/50">
                    <td className="p-4 font-medium">{c.student_id}</td>
                    <td className="p-4 text-muted-foreground">{c.semester_id}</td>
                    <td className="p-4 text-muted-foreground">
                      {c.generated_at ? new Date(c.generated_at).toLocaleDateString() : "—"}
                    </td>
                    <td className="p-4">
                      <Button variant="ghost" size="sm" onClick={() => window.open(`/admin/report-cards/${c.id}`, "_blank")}>
                        <Download className="h-3.5 w-3.5 mr-1" /> {t.view}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
