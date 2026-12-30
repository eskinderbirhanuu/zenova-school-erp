"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"
import { PageHeader } from "@/components/ui/page-header"
import { studentService } from "@/services/api"
import { useClasses, useSections } from "@/hooks/queries"
import api from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { Loader2, Save, CheckCircle2, XCircle, Clock } from "lucide-react"
import { cn } from "@/lib/utils"
import { pick, useLang } from "@/lib/i18n"

type MarkStatus = "present" | "absent" | "late"

interface StudentRec { id: string; student_id: string; full_name: string }

const COPY = {
  en: {
    title: "Mark Attendance",
    description: "Select a section and mark student attendance",
    classDate: "Class & Date",
    classLabel: "Class",
    selectClass: "Select class...",
    sectionLabel: "Section",
    selectSection: "Select section...",
    dateLabel: "Date",
    loadStudents: "Load Students",
    present: "Present",
    absent: "Absent",
    late: "Late",
    presentCount: "Present: {count}",
    absentCount: "Absent: {count}",
    lateCount: "Late: {count}",
    students: "Students",
    saveFor: "Save Attendance for {date}",
    loadFailed: "Failed to load students",
    marked: "Marked {count} students for {date}",
    markFailed: "Failed to mark attendance",
  },
  am: {
    title: "መገኘት ምልክት አድርግ",
    description: "ክፍልፍል ይምረጡና የተማሪዎችን መገኘት ምልክት ያድርጉ",
    classDate: "ክፍል እና ቀን",
    classLabel: "ክፍል",
    selectClass: "ክፍል ይምረጡ...",
    sectionLabel: "ክፍልፍል",
    selectSection: "ክፍልፍል ይምረጡ...",
    dateLabel: "ቀን",
    loadStudents: "ተማሪዎችን ጫን",
    present: "ተገኝቷል",
    absent: "አልተገኘም",
    late: "ዘግይቷል",
    presentCount: "ተገኝቷል፡ {count}",
    absentCount: "አልተገኘም፡ {count}",
    lateCount: "ዘግይቷል፡ {count}",
    students: "ተማሪዎች",
    saveFor: "የ {date} መገኘት አስቀምጥ",
    loadFailed: "ተማሪዎችን መጫን አልተሳካም",
    marked: "ለ {date} {count} ተማሪዎች ምልክት ተደርጓል",
    markFailed: "መገኘት ምልክት ማድረግ አልተሳካም",
  },
  om: {
    title: "Argannaa Mallattoo Godhi",
    description: "Kutaa xiqqaa filadhuutii argannaa barattootaa mallattoo godhi",
    classDate: "Kutaa fi Guyyaa",
    classLabel: "Kutaa",
    selectClass: "Kutaa filadhu...",
    sectionLabel: "Kutaa Xiqqaa",
    selectSection: "Kutaa xiqqaa filadhu...",
    dateLabel: "Guyyaa",
    loadStudents: "Barattoota Fe'i",
    present: "Argameera",
    absent: "Hin argamne",
    late: "Tureera",
    presentCount: "Argameera: {count}",
    absentCount: "Hin argamne: {count}",
    lateCount: "Tureera: {count}",
    students: "Barattoota",
    saveFor: "Argannaa {date} Olkaa'i",
    loadFailed: "Barattoota fe'uu hin dandeenye",
    marked: "Barattoota {count} guyyaa {date}'iif mallattoo godhameera",
    markFailed: "Argannaa mallattoo gochuu hin dandeenye",
  },
  ti: {
    title: "ምጽኣት ምልክት ግበር",
    description: "ሴክሽን ምረጽን ናይ ተማሃሮ ምጽኣት ምልክት ግበርን",
    classDate: "ክፍሊን ዕለትን",
    classLabel: "ክፍሊ",
    selectClass: "ክፍሊ ምረጽ...",
    sectionLabel: "ሴክሽን",
    selectSection: "ሴክሽን ምረጽ...",
    dateLabel: "ዕለት",
    loadStudents: "ተማሃሮ ጽዓን",
    present: "ተረኺቡ",
    absent: "ዘይተረኽበ",
    late: "ደንጒዩ",
    presentCount: "ተረኺቡ: {count}",
    absentCount: "ዘይተረኽበ: {count}",
    lateCount: "ደንጒዩ: {count}",
    students: "ተማሃሮ",
    saveFor: "ናይ {date} ምጽኣት ዓቅብ",
    loadFailed: "ተማሃሮ ምጽዓን ኣይተኻእለን",
    marked: "ን{date} ናይ {count} ተማሃሮ ምልክት ተገይሩ",
    markFailed: "ምጽኣት ምልክት ምግባር ኣይተኻእለን",
  },
}

// Theme-aware colors: readable in light themes (AA) and dark themes alike.
const STATUS_OPTIONS: { value: MarkStatus; icon: any; color: string }[] = [
  { value: "present", icon: CheckCircle2, color: "text-emerald-700 dark:text-emerald-400 border-emerald-600/40 dark:border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20" },
  { value: "absent", icon: XCircle, color: "text-red-700 dark:text-red-400 border-red-600/40 dark:border-red-500/30 bg-red-500/10 hover:bg-red-500/20" },
  { value: "late", icon: Clock, color: "text-amber-700 dark:text-amber-400 border-amber-600/40 dark:border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20" },
]

export default function MarkAttendancePage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const [students, setStudents] = useState<StudentRec[]>([])
  const [attendance, setAttendance] = useState<Record<string, MarkStatus>>({})

  const [selectedClass, setSelectedClass] = useState("")
  const [selectedSection, setSelectedSection] = useState("")
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split("T")[0])
  const { data: classesData } = useClasses()
  const { data: sectionsData } = useSections({})

  const classes = classesData || []
  const sections = selectedClass ? (sectionsData || []).filter((s: any) => s.class_id === selectedClass) : []

  const statusLabels: Record<MarkStatus, string> = {
    present: t.present,
    absent: t.absent,
    late: t.late,
  }

  const handleLoadStudents = async () => {
    if (!selectedSection) return
    setLoading(true)
    try {
      const res = await studentService.list({ section_id: selectedSection, limit: 200 })
      const list: StudentRec[] = (res.data || []) as any
      setStudents(list)
      const init: Record<string, MarkStatus> = {}
      list.forEach((s: any) => { init[s.id] = "present" })
      setAttendance(init)
    } catch {
      toast({ title: t.loadFailed, variant: "destructive" })
    } finally {
      setLoading(false)
    }
  }

  const setStatus = (id: string, status: MarkStatus) => {
    setAttendance(prev => ({ ...prev, [id]: status }))
  }

  const handleSubmit = async () => {
    setSubmitting(true)
    const records = Object.entries(attendance).map(([studentId, status]) => ({
      student_id: studentId,
      date: selectedDate,
      status,
    }))

    try {
      await api.post("/attendance/bulk", records)
      toast({ title: t.marked.replace("{count}", String(records.length)).replace("{date}", selectedDate) })
      setStudents([])
      setAttendance({})
    } catch (err: any) {
      toast({ title: err.response?.data?.detail || t.markFailed, variant: "destructive" })
    } finally {
      setSubmitting(false)
    }
  }

  const presentCount = Object.values(attendance).filter(s => s === "present").length
  const absentCount = Object.values(attendance).filter(s => s === "absent").length
  const lateCount = Object.values(attendance).filter(s => s === "late").length

  return (
    <div className="space-y-6">
      <PageHeader title={t.title} description={t.description} />

      <Card>
        <CardHeader>
          <CardTitle>{t.classDate}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label>{t.classLabel}</Label>
              <Select value={selectedClass} onValueChange={v => { setSelectedClass(v); setSelectedSection("") }}>
                <SelectTrigger>
                  <SelectValue placeholder={t.selectClass} />
                </SelectTrigger>
                <SelectContent>
                  {classes.map((c: any) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>{t.sectionLabel}</Label>
              <Select value={selectedSection} onValueChange={setSelectedSection}>
                <SelectTrigger>
                  <SelectValue placeholder={t.selectSection} />
                </SelectTrigger>
                <SelectContent>
                  {sections.map((s: any) => (
                    <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>{t.dateLabel}</Label>
              <input
                type="date"
                value={selectedDate}
                onChange={e => setSelectedDate(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
              />
            </div>
          </div>

          {selectedSection && (
            <Button onClick={handleLoadStudents} className="w-full" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              {t.loadStudents}
            </Button>
          )}
        </CardContent>
      </Card>

      {students.length > 0 && (
        <>
          <div className="flex gap-4 text-sm">
            <span className="text-green-400">{t.presentCount.replace("{count}", String(presentCount))}</span>
            <span className="text-red-400">{t.absentCount.replace("{count}", String(absentCount))}</span>
            <span className="text-yellow-400">{t.lateCount.replace("{count}", String(lateCount))}</span>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>{t.students}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {students.map((s: any) => (
                <div key={s.id} className="flex items-center gap-3 p-3 rounded-lg border bg-card/50">
                  <span className="flex-1 text-sm font-medium">{s.full_name || s.student_id}</span>
                  <div className="flex gap-1">
                    {STATUS_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        onClick={() => setStatus(s.id, opt.value)}
                        className={cn(
                          "flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all",
                          attendance[s.id] === opt.value
                            ? opt.color + " ring-1 ring-current"
                            : "text-muted-foreground border-border/40 hover:border-border"
                        )}
                      >
                        <opt.icon className="h-3.5 w-3.5" />
                        {statusLabels[opt.value]}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button onClick={handleSubmit} disabled={submitting}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="mr-2 h-4 w-4" />}
              {t.saveFor.replace("{date}", selectedDate)}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
