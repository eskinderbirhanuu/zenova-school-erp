"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { studentService } from "@/services/api"
import api from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { GraduationCap, ArrowRight } from "lucide-react"
import { useClasses } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "Student Promotion",
    fromClass: "From Class",
    selectClass: "Select class",
    toClass: "To Class",
    selectTarget: "Select target",
    loadStudents: "Load Students",
    studentsCount: "{count} Students",
    selectedCount: "({count} selected)",
    selectAll: "Select All",
    deselectAll: "Deselect All",
    promoting: "Promoting...",
    promoteCount: "Promote ({count})",
    name: "Name",
    id: "ID",
    currentClass: "Current Class",
    failed: "Failed",
    selectStudentsAndTarget: "Select students and target class",
    promoted: "Promoted",
    promotionFailed: "Promotion failed",
  },
  am: {
    heading: "የተማሪ ክፍል ማስተላለፍ",
    fromClass: "ከክፍል",
    selectClass: "ክፍል ይምረጡ",
    toClass: "ወደ ክፍል",
    selectTarget: "ዒላማ ይምረጡ",
    loadStudents: "ተማሪዎችን ጫን",
    studentsCount: "{count} ተማሪዎች",
    selectedCount: "({count} ተመርጠዋል)",
    selectAll: "ሁሉንም ምረጥ",
    deselectAll: "ሁሉንም አቁም",
    promoting: "በማስተላለፍ ላይ...",
    promoteCount: "አስተላልፍ ({count})",
    name: "ስም",
    id: "መለያ",
    currentClass: "የአሁኑ ክፍል",
    failed: "አልተሳካም",
    selectStudentsAndTarget: "ተማሪዎችንና ዒላማ ክፍልን ይምረጡ",
    promoted: "ተዛውሯል",
    promotionFailed: "ማስተላለፍ አልተሳካም",
  },
  om: {
    heading: "Dabarsa Barattootaa",
    fromClass: "Kutaa Irraa",
    selectClass: "Kutaa filadhaa",
    toClass: "Gara Kutaa",
    selectTarget: "Yaa'ii filadhaa",
    loadStudents: "Barattoota Fe'i",
    studentsCount: "Barattoota {count}",
    selectedCount: "({count} filatameera)",
    selectAll: "Hunda filadhu",
    deselectAll: "Hunda filachuu dhiisi",
    promoting: "Dabarsaa jira...",
    promoteCount: "Dabarsii ({count})",
    name: "Maqaa",
    id: "Eenyummaa",
    currentClass: "Kutaa Ammaa",
    failed: "Hin milkoofne",
    selectStudentsAndTarget: "Barattoota fi kutaa yaa'ii filadhaa",
    promoted: "Darbameera",
    promotionFailed: "Dabarsuun hin milkoofne",
  },
  ti: {
    heading: "ደረጃ ምልዓል ተምሃሮ",
    fromClass: "ካብ ክፍሊ",
    selectClass: "ክፍሊ ምረጹ",
    toClass: "ናብ ክፍሊ",
    selectTarget: "ዕላማ ምረጹ",
    loadStudents: "ተምሃሮ ጽዓኑ",
    studentsCount: "{count} ተምሃሮ",
    selectedCount: "({count} ተመሪጾም)",
    selectAll: "ኩሎም ምረጽ",
    deselectAll: "ኩሎም ኣወግድ",
    promoting: "ይዕብይ ኣሎ...",
    promoteCount: "ኣልዕል ({count})",
    name: "ስም",
    id: "መለለዪ",
    currentClass: "እዋናዊ ክፍሊ",
    failed: "ኣይተኻእለን",
    selectStudentsAndTarget: "ተምሃሮን ዕላማ ክፍልን ምረጹ",
    promoted: "ደረጃ ተልዒሉ",
    promotionFailed: "ደረጃ ምልዓል ኣይተኻእለን",
  },
}

export default function PromotionPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: classesData } = useClasses()
  const classes = classesData ?? []
  const [students, setStudents] = useState<any[]>([])
  const [fromClassId, setFromClassId] = useState("")
  const [toClassId, setToClassId] = useState("")
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(false)
  const [promoting, setPromoting] = useState(false)

  const loadStudents = async () => {
    if (!fromClassId) return
    setLoading(true)
    try {
      const res = await studentService.list({ class_id: fromClassId, limit: 200 })
      setStudents(res.data || [])
      setSelectedIds(new Set())
    } catch { toast({ title: t.failed, variant: "destructive" }) }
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
    if (selectedIds.size === 0 || !toClassId) { toast({ title: t.selectStudentsAndTarget, variant: "destructive" }); return }
    setPromoting(true)
    try {
      const res = await api.post("/promotions/bulk", { student_ids: Array.from(selectedIds), to_class_id: toClassId })
      toast({ title: res.data.message || t.promoted })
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
        <Button onClick={loadStudents} disabled={!fromClassId || loading}>{t.loadStudents}</Button>
      </div>

      {students.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <GraduationCap className="h-5 w-5" /> {t.studentsCount.replace("{count}", String(students.length))}
                <span className="text-sm font-normal text-muted-foreground">{t.selectedCount.replace("{count}", String(selectedIds.size))}</span>
              </CardTitle>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={selectAll}>
                  {selectedIds.size === students.length ? t.deselectAll : t.selectAll}
                </Button>
                <Button size="sm" onClick={doPromote} disabled={promoting || selectedIds.size === 0 || !toClassId}>
                  {promoting ? t.promoting : t.promoteCount.replace("{count}", String(selectedIds.size))}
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
      )}
    </div>
  )
}
