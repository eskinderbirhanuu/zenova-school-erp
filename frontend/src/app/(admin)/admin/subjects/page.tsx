"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { academicService } from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { useClasses, useSubjects } from "@/hooks/queries"
import { BookOpen, Loader2, Plus, Pencil, Trash2, X, Check } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    selectClass: "Please select a class",
    subjectUpdated: "Subject updated",
    subjectCreated: "Subject created",
    saveFailed: "Failed to save",
    subjectDeleted: "Subject deleted",
    deleteFailed: "Failed to delete",
    heading: "Subjects",
    subtitle: "Manage subjects offered per class",
    cancel: "Cancel",
    newSubject: "New Subject",
    editSubject: "Edit Subject",
    createSubject: "Create Subject",
    subjectName: "Subject Name",
    subjectNamePh: "e.g. Mathematics",
    code: "Code",
    codePh: "e.g. MATH",
    classLabel: "Class",
    selectClassPh: "Select class...",
    update: "Update",
    create: "Create",
    noSubjects: "No subjects created yet.",
    name: "Name",
    deleteSubjectTitle: "Delete subject?",
    deleteSubjectBefore: "This removes ",
    deleteSubjectAfter: " from the class. Timetable entries that reference the subject are affected, so this cannot be undone.",
    deleteSubjectConfirm: "Delete subject",
  },
  am: {
    selectClass: "እባክዎ ክፍል ይምረጡ",
    subjectUpdated: "ትምህርት አይነት ተዘምኗል",
    subjectCreated: "ትምህርት አይነት ተፈጥሯል",
    saveFailed: "ማስቀመጥ አልተሳካም",
    subjectDeleted: "ትምህርት አይነት ተሰርዟል",
    deleteFailed: "መሰረዝ አልተሳካም",
    heading: "የትምህርት አይነቶች",
    subtitle: "በእያንዳንዱ ክፍል የሚሰጡ ትምህርት አይነቶችን ያስተዳድሩ",
    cancel: "ሰርዝ",
    newSubject: "አዲስ ትምህርት አይነት",
    editSubject: "ትምህርት አይነት አስተካክል",
    createSubject: "ትምህርት አይነት ፍጠር",
    subjectName: "የትምህርት አይነት ስም",
    subjectNamePh: "ለምሳሌ ሒሳብ",
    code: "ኮድ",
    codePh: "ለምሳሌ MATH",
    classLabel: "ክፍል",
    selectClassPh: "ክፍል ይምረጡ...",
    update: "አስተካክል",
    create: "ፍጠር",
    noSubjects: "እስካሁን የተፈጠሩ ትምህርት አይነቶች የሉም።",
    name: "ስም",
    deleteSubjectTitle: "ትምህርት አይነት ይሰረዝ?",
    deleteSubjectBefore: "ይህ ",
    deleteSubjectAfter: " ከክፍሉ ያስወግዳል። ይህን ትምህርት አይነት የሚያመለክቱ የጊዜ ሰሌዳ መረጃዎች ይነካሉ፤ ስለዚህ ይህ እርምጃ መመለስ አይቻልም።",
    deleteSubjectConfirm: "ትምህርት አይነት ሰርዝ",
  },
  om: {
    selectClass: "Mee kutaa filadhaa",
    subjectUpdated: "Barnootni haaromfameera",
    subjectCreated: "Barnootni uumameera",
    saveFailed: "Olkaa'uun hin milkoofne",
    subjectDeleted: "Barnootni haqameera",
    deleteFailed: "Haqamuu hin dandeenye",
    heading: "Barnootawwan",
    subtitle: "Barnootawwan kutaa tokkoof kennaman bulchi",
    cancel: "Haqi",
    newSubject: "Barnoota Haaraa",
    editSubject: "Barnoota Gulaali",
    createSubject: "Barnoota Uumi",
    subjectName: "Maqaa Barnootaa",
    subjectNamePh: "fkn. Herrega",
    code: "Koodii",
    codePh: "fkn. MATH",
    classLabel: "Kutaa",
    selectClassPh: "Kutaa filadhaa...",
    update: "Haaromsi",
    create: "Uumi",
    noSubjects: "Ammaaf barnootawwan hin uumamne.",
    name: "Maqaa",
    deleteSubjectTitle: "Barnootni haqamuu?",
    deleteSubjectBefore: "Kun ",
    deleteSubjectAfter: " kutaa keessaa baasa. Galmeewwan sagantaa yeroo barnoota kana ilaalan ni miidamu, kanaaf kuni hin deebi'u.",
    deleteSubjectConfirm: "Barnoota Haqi",
  },
  ti: {
    selectClass: "በጃኹም ክፍሊ ምረጹ",
    subjectUpdated: "ትምህርቲ ተሓዲሱ",
    subjectCreated: "ትምህርቲ ተፈጢሩ",
    saveFailed: "ምዕቃብ ኣይተዓወተን",
    subjectDeleted: "ትምህርቲ ተሰሪዙ",
    deleteFailed: "ምስራዝ ኣይተዓወተን",
    heading: "ትምህርታት",
    subtitle: "ኣብ ነፍሲ ወከፍ ክፍሊ ዝወሃብ ትምህርታት ኣሓድሱ",
    cancel: "ሰርዙ",
    newSubject: "ሓድሽ ትምህርቲ",
    editSubject: "ትምህርቲ ኣስተኻኽሉ",
    createSubject: "ትምህርቲ ፍጠሩ",
    subjectName: "ስም ትምህርቲ",
    subjectNamePh: "ንኣብነት ሕሳብ",
    code: "ኮድ",
    codePh: "ንኣብነት MATH",
    classLabel: "ክፍሊ",
    selectClassPh: "ክፍሊ ምረጹ...",
    update: "ኣስተኻኽሉ",
    create: "ፍጠሩ",
    noSubjects: "ክሳብ ሕጂ ዝተፈጥሩ ትምህርታት የለዉን።",
    name: "ስም",
    deleteSubjectTitle: "ትምህርቲ ይስረዝ?",
    deleteSubjectBefore: "እዚ ",
    deleteSubjectAfter: " ካብ ክፍሊ የወጽእ። ነዚ ትምህርቲ ዝዝንቡ የጊዜ ሰሌዳ መዝገባት ይዕረሙ፣ ስለዚ እዚ ክምለስ ኣይክእልን።",
    deleteSubjectConfirm: "ትምህርቲ ስረዙ",
  },
}

export default function AdminSubjectsPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: classes = [], isLoading } = useClasses()
  const { data: subjects = [], refetch: refetchSubjects } = useSubjects({ limit: 200 })
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState({ name: "", code: "", class_id: "" })
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null)

  const resetForm = () => {
    setForm({ name: "", code: "", class_id: "" })
    setEditingId(null)
    setShowForm(false)
  }

  const handleEdit = (s: any) => {
    setForm({ name: s.name, code: s.code || "", class_id: s.class_id || "" })
    setEditingId(s.id)
    setShowForm(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.class_id) {
      // DB requires a class for every subject — validate before hitting the API
      toast({ title: t.selectClass, variant: "destructive" })
      return
    }
    setSaving(true)
    try {
      if (editingId) {
        await academicService.subjects.update(editingId, form)
        toast({ title: t.subjectUpdated })
      } else {
        await academicService.subjects.create(form)
        toast({ title: t.subjectCreated })
      }
      resetForm()
      refetchSubjects()
    } catch (err: any) {
      toast({ title: err?.response?.data?.detail || t.saveFailed, variant: "destructive" })
    } finally { setSaving(false) }
  }

  const handleDelete = async (id: string) => {
    try {
      await academicService.subjects.delete(id)
      toast({ title: t.subjectDeleted })
      refetchSubjects()
    } catch { toast({ title: t.deleteFailed, variant: "destructive" }) }
  }

  const getClassName = (id: string) => classes.find((c: any) => c.id === id)?.name || "—"

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">{t.heading}</h1>
          <p className="text-sm text-muted-foreground">{t.subtitle}</p>
        </div>
        <Button onClick={() => { resetForm(); setShowForm(!showForm) }}>
          <Plus className="h-4 w-4" /> {showForm ? t.cancel : t.newSubject}
        </Button>
      </div>

      {showForm && (
        <Card>
          <CardHeader><CardTitle className="text-lg">{editingId ? t.editSubject : t.createSubject}</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>{t.subjectName}</Label>
                  <Input placeholder={t.subjectNamePh} value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} required />
                </div>
                <div className="space-y-2">
                  <Label>{t.code}</Label>
                  <Input placeholder={t.codePh} value={form.code} onChange={e => setForm(p => ({ ...p, code: e.target.value.toUpperCase() }))} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>{t.classLabel}</Label>
                <Select value={form.class_id} onValueChange={v => setForm(p => ({ ...p, class_id: v }))}>
                  <SelectTrigger>
                    <SelectValue placeholder={t.selectClassPh} />
                  </SelectTrigger>
                  <SelectContent>
                    {classes.map((c: any) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex justify-end gap-3">
                <Button type="button" variant="outline" onClick={resetForm}><X className="h-4 w-4" /> {t.cancel}</Button>
                <Button type="submit" disabled={saving}>
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {editingId ? t.update : t.create}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : subjects.length === 0 ? (
            <div className="flex flex-col items-center py-12 text-center">
              <BookOpen className="h-10 w-10 text-muted-foreground mb-3" />
              <p className="text-muted-foreground">{t.noSubjects}</p>
              <Button variant="outline" className="mt-4" onClick={() => setShowForm(true)}><Plus className="h-4 w-4" /> {t.createSubject}</Button>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="p-4 font-medium">{t.name}</th>
                  <th className="p-4 font-medium">{t.code}</th>
                  <th className="p-4 font-medium">{t.classLabel}</th>
                  <th className="p-4 font-medium w-24"></th>
                </tr>
              </thead>
              <tbody>
                {subjects.map((s: any) => (
                  <tr key={s.id} className="border-b last:border-0 hover:bg-muted/50">
                    <td className="p-4 font-medium">{s.name}</td>
                    <td className="p-4 text-muted-foreground font-mono">{s.code || "—"}</td>
                    <td className="p-4 text-muted-foreground">{getClassName(s.class_id)}</td>
                    <td className="p-4">
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" onClick={() => handleEdit(s)}><Pencil className="h-3.5 w-3.5" /></Button>
                        <Button variant="ghost" size="icon" onClick={() => setDeleteTarget({ id: s.id, name: s.name })}><Trash2 className="h-3.5 w-3.5 text-red-400" /></Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => { if (!o) setDeleteTarget(null) }}
        title={t.deleteSubjectTitle}
        description={
          deleteTarget
            ? <>{t.deleteSubjectBefore}<span className="font-semibold">{deleteTarget.name}</span>{t.deleteSubjectAfter}</>
            : ""
        }
        confirmLabel={t.deleteSubjectConfirm}
        variant="destructive"
        onConfirm={async () => { if (deleteTarget) await handleDelete(deleteTarget.id) }}
      />
    </div>
  )
}
