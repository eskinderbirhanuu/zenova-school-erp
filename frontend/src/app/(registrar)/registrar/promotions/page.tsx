"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { studentService } from "@/services/api"
import { useClasses } from "@/hooks/queries"
import api from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { GraduationCap, ArrowRight } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "Student Promotions",
    fromClass: "From Class",
    toClass: "To Class",
    selectClass: "Select class",
    selectTarget: "Select target",
    loading: "Loading...",
    loadStudents: "Load Students",
    students: "Students",
    selected: "selected",
    deselectAll: "Deselect All",
    selectAll: "Select All",
    promoting: "Promoting...",
    promote: "Promote ({count})",
    name: "Name",
    id: "ID",
    currentClass: "Current Class",
    noStudentsInClass: "No students found in this class",
    selectClassHint: "Select a class and click Load Students to begin",
    loadFailed: "Failed to load students",
    selectStudentsTarget: "Select students and target class",
    promotionSuccess: "Promotion successful",
    promotionFailed: "Promotion failed",
  },
  am: {
    heading: "የተማሪዎች ደረጃ ማሳደግ",
    fromClass: "ከክፍል",
    toClass: "ወደ ክፍል",
    selectClass: "ክፍል ይምረጡ",
    selectTarget: "መድረሻ ይምረጡ",
    loading: "በመጫን ላይ...",
    loadStudents: "ተማሪዎችን ጫን",
    students: "ተማሪዎች",
    selected: "ተመርጠዋል",
    deselectAll: "ሁሉንም አትምረጥ",
    selectAll: "ሁሉንም ምረጥ",
    promoting: "በማሳደግ ላይ...",
    promote: "አሳድግ ({count})",
    name: "ስም",
    id: "መታወቂያ",
    currentClass: "የአሁኑ ክፍል",
    noStudentsInClass: "በዚህ ክፍል ውስጥ ተማሪዎች አልተገኙም",
    selectClassHint: "ለመጀመር ክፍል ይምረጡና ተማሪዎችን ጫን ይጫኑ",
    loadFailed: "ተማሪዎችን መጫን አልተሳካም",
    selectStudentsTarget: "ተማሪዎችንና የመድረሻ ክፍልን ይምረጡ",
    promotionSuccess: "ደረጃ ማሳደግ ተሳክቷል",
    promotionFailed: "ደረጃ ማሳደግ አልተሳካም",
  },
  om: {
    heading: "Sadarkaa Barattoota Guddisuu",
    fromClass: "Kutaa Irraa",
    toClass: "Kutaa Gara",
    selectClass: "Kutaa filadhu",
    selectTarget: "Gara argamaa filadhu",
    loading: "Fe'aa jira...",
    loadStudents: "Barattoota Fe'i",
    students: "Barattoota",
    selected: "filatame",
    deselectAll: "Hunda filachuu dhiisi",
    selectAll: "Hunda filadhu",
    promoting: "Guddisaa jira...",
    promote: "Guddisi ({count})",
    name: "Maqaa",
    id: "ID",
    currentClass: "Kutaa Ammaa",
    noStudentsInClass: "Kutaa kana keessa barattoonni hin argamne",
    selectClassHint: "Jalqabuuf kutaa filadhuutii Barattoota Fe'i tuqi",
    loadFailed: "Barattoota fe'uu hin dandeenye",
    selectStudentsTarget: "Barattoota fi kutaa gara filadhaa",
    promotionSuccess: "Sadarkaa guddisuun milkaa'eera",
    promotionFailed: "Sadarkaa guddisuu hin milkoofne",
  },
  ti: {
    heading: "ተማሪዎች ደረጃ ምዕባይ",
    fromClass: "ካብ ክፍሊ",
    toClass: "ናብ ክፍሊ",
    selectClass: "ክፍሊ ምረጽ",
    selectTarget: "መድረሻ ምረጽ",
    loading: "ይጽዓን ኣሎ...",
    loadStudents: "ተማሪዎች ጽዓን",
    students: "ተማሪዎች",
    selected: "ተመሪጹ",
    deselectAll: "ኩሎም ኣይምረጽ",
    selectAll: "ኩሎም ምረጽ",
    promoting: "ደረጃ ይዕብይ ኣሎ...",
    promote: "ደረጃ ኣዕብይ ({count})",
    name: "ስም",
    id: "መለያ",
    currentClass: "እንክብ ክፍሊ",
    noStudentsInClass: "ኣብዚ ክፍሊ ተማሪዎች ኣይተረኽቡን",
    selectClassHint: "ንምጅማር ክፍሊ ምረጽ እሞ 'ተማሪዎች ጽዓን' ጠውቕ",
    loadFailed: "ተማሪዎች ምጽዓን ኣይተዓወተን",
    selectStudentsTarget: "ተማሪዎችን መድረሻ ክፍልን ምረጽ",
    promotionSuccess: "ደረጃ ምዕባይ ተዓዊቱ",
    promotionFailed: "ደረጃ ምዕባይ ኣይተዓወተን",
  },
}

export default function PromotionsPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: classesData } = useClasses()
  const [students, setStudents] = useState<any[]>([])
  const [fromClassId, setFromClassId] = useState("")
  const [toClassId, setToClassId] = useState("")
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(false)
  const [promoting, setPromoting] = useState(false)

  const classes = classesData || []

  const loadStudents = async () => {
    if (!fromClassId) return
    setLoading(true)
    try {
      const res = await studentService.list({ class_id: fromClassId, limit: 200 })
      setStudents(res.data || [])
      setSelectedIds(new Set())
    } catch { toast({ title: t.loadFailed, variant: "destructive" }) }
    setLoading(false)
  }

  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds)
    if (next.has(id)) next.delete(id); else next.add(id)
    setSelectedIds(next)
  }

  const selectAll = () => {
    if (selectedIds.size === students.length) setSelectedIds(new Set())
    else setSelectedIds(new Set(students.map((s: any) => s.id)))
  }

  const doPromote = async () => {
    if (selectedIds.size === 0 || !toClassId) { toast({ title: t.selectStudentsTarget, variant: "destructive" }); return }
    setPromoting(true)
    try {
      const res = await api.post("/promotions/bulk", { student_ids: Array.from(selectedIds), to_class_id: toClassId })
      toast({ title: res.data.message || t.promotionSuccess })
      setSelectedIds(new Set())
      loadStudents()
    } catch { toast({ title: t.promotionFailed, variant: "destructive" }) }
    setPromoting(false)
  }

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">{t.heading}</h1>
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium">{t.fromClass}</label>
          <select value={fromClassId} onChange={e => setFromClassId(e.target.value)} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm w-60">
            <option value="">{t.selectClass}</option>
            {classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <ArrowRight className="h-5 w-5 text-muted-foreground mb-3" />
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium">{t.toClass}</label>
          <select value={toClassId} onChange={e => setToClassId(e.target.value)} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm w-60">
            <option value="">{t.selectTarget}</option>
            {classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <Button onClick={loadStudents} disabled={!fromClassId || loading}>{loading ? t.loading : t.loadStudents}</Button>
      </div>
      {students.length > 0 ? (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <GraduationCap className="h-5 w-5" /> {students.length} {t.students}
                <span className="text-sm font-normal text-muted-foreground">({selectedIds.size} {t.selected})</span>
              </CardTitle>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={selectAll}>
                  {selectedIds.size === students.length ? t.deselectAll : t.selectAll}
                </Button>
                <Button size="sm" onClick={doPromote} disabled={promoting || selectedIds.size === 0 || !toClassId}>
                  {promoting ? t.promoting : t.promote.replace("{count}", String(selectedIds.size))}
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="p-4 font-medium w-12"></th>
                  <th className="p-4 font-medium">{t.name}</th><th className="p-4 font-medium">{t.id}</th><th className="p-4 font-medium">{t.currentClass}</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s: any) => (
                  <tr key={s.id} className={`border-b last:border-0 hover:bg-muted/50 cursor-pointer ${selectedIds.has(s.id) ? "bg-blue-50" : ""}`}
                    onClick={() => toggleSelect(s.id)}>
                    <td className="p-4">
                      <input type="checkbox" checked={selectedIds.has(s.id)} onChange={() => toggleSelect(s.id)}
                        className="h-4 w-4 rounded border-gray-300" />
                    </td>
                    <td className="p-4 font-medium">{s.first_name} {s.last_name}</td>
                    <td className="p-4 text-xs">{s.student_id}</td>
                    <td className="p-4">{s.current_class_name || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ) : fromClassId && !loading ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">{t.noStudentsInClass}</CardContent>
        </Card>
      ) : (
        !loading && (
          <Card>
            <CardContent className="py-8 text-center text-muted-foreground">{t.selectClassHint}</CardContent>
          </Card>
        )
      )}
    </div>
  )
}
