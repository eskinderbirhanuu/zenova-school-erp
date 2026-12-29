"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { academicService } from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { Layers, Loader2, Plus, Pencil, Trash2, X, ChevronDown, ChevronRight, Check } from "lucide-react"
import { useClasses, useCreateClass, useUpdateClass, useDeleteClass, useCreateSection, useDeleteSection } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    classUpdated: "Class updated",
    classCreated: "Class created",
    saveFailed: "Failed to save",
    classDeleted: "Class deleted",
    deleteFailed: "Failed to delete",
    enterSectionName: "Enter section name",
    sectionAdded: "Section added",
    sectionAddFailed: "Failed to add section",
    sectionDeleted: "Section deleted",
    heading: "Classes & Sections",
    subtitle: "Manage grades/classes and their sections",
    cancel: "Cancel",
    newClass: "New Class",
    editClass: "Edit Class",
    createClass: "Create Class",
    className: "Class Name",
    classNamePh: "e.g. Grade 10",
    codeOptional: "Code (optional)",
    codePh: "e.g. G10",
    description: "Description",
    descriptionPh: "Optional description",
    update: "Update",
    create: "Create",
    noClasses: "No classes created yet.",
    capacity: "(capacity: {capacity})",
    sectionNamePh: "Section name (e.g. A)",
    capacityPh: "Capacity",
    add: "Add",
    deleteClassTitle: "Delete class?",
    deleteClassBefore: "This deletes ",
    deleteClassAfter: ", every section in it and all data attached to the class. Students in those sections lose their placement, so this cannot be undone.",
    deleteClassConfirm: "Delete class",
    deleteSectionTitle: "Delete section?",
    deleteSectionBefore: "This removes section ",
    deleteSectionAfter: " from the class. Attendance and timetable entries recorded against it are affected, so this cannot be undone.",
    deleteSectionConfirm: "Delete section",
  },
  am: {
    classUpdated: "ክፍል ተዘምኗል",
    classCreated: "ክፍል ተፈጥሯል",
    saveFailed: "ማስቀመጥ አልተሳካም",
    classDeleted: "ክፍል ተሰርዟል",
    deleteFailed: "መሰረዝ አልተሳካም",
    enterSectionName: "የክፍልፍል ስም ያስገቡ",
    sectionAdded: "ክፍልፍል ተጨምሯል",
    sectionAddFailed: "ክፍልፍል መጨመር አልተሳካም",
    sectionDeleted: "ክፍልፍል ተሰርዟል",
    heading: "ክፍሎችና ክፍልፍሎች",
    subtitle: "ክፍሎችንና ክፍልፍሎቻቸውን ያስተዳድሩ",
    cancel: "ሰርዝ",
    newClass: "አዲስ ክፍል",
    editClass: "ክፍል አስተካክል",
    createClass: "ክፍል ፍጠር",
    className: "የክፍል ስም",
    classNamePh: "ለምሳሌ ክፍል 10",
    codeOptional: "ኮድ (አማራጭ)",
    codePh: "ለምሳሌ G10",
    description: "መግለጫ",
    descriptionPh: "አማራጭ መግለጫ",
    update: "አስተካክል",
    create: "ፍጠር",
    noClasses: "እስካሁን የተፈጠሩ ክፍሎች የሉም።",
    capacity: "(አቅም: {capacity})",
    sectionNamePh: "የክፍልፍል ስም (ለምሳሌ A)",
    capacityPh: "አቅም",
    add: "ጨምር",
    deleteClassTitle: "ክፍል ይሰረዝ?",
    deleteClassBefore: "ይህ ",
    deleteClassAfter: " ይሰርዛል፤ በእሱ ውስጥ ያሉትን ሁሉንም ክፍልፍሎችና ከክፍሉ ጋር የተያያዙ መረጃዎችንም ያጠፋል። በእነዚያ ክፍልፍሎች ውስጥ ያሉ ተማሪዎች ቦታቸውን ያጣሉ፤ ስለዚህ ይህ እርምጃ መመለስ አይቻልም።",
    deleteClassConfirm: "ክፍል ሰርዝ",
    deleteSectionTitle: "ክፍልፍል ይሰረዝ?",
    deleteSectionBefore: "ይህ ክፍልፍል ",
    deleteSectionAfter: " ከክፍሉ ያስወግዳል። በእሱ ላይ የተመዘገቡ የመገኘትና የጊዜ ሰሌዳ መረጃዎች ይነካሉ፤ ስለዚህ ይህ እርምጃ መመለስ አይቻልም።",
    deleteSectionConfirm: "ክፍልፍል ሰርዝ",
  },
  om: {
    classUpdated: "Kutaan haaromfameera",
    classCreated: "Kutaan uumameera",
    saveFailed: "Olkaa'uun hin milkoofne",
    classDeleted: "Kutaan haqameera",
    deleteFailed: "Haqamuu hin dandeenye",
    enterSectionName: "Maqaa kutaa xiqqaa galchi",
    sectionAdded: "Kutaan xiqqaa dabalameera",
    sectionAddFailed: "Kutaa xiqqaa dabaluun hin milkoofne",
    sectionDeleted: "Kutaan xiqqaa haqameera",
    heading: "Kutaawwan fi Kutaa Xiqqaa",
    subtitle: "Kutaa fi kutaa xiqqaa isaanii bulchi",
    cancel: "Haqi",
    newClass: "Kutaa Haaraa",
    editClass: "Kutaa Gulaali",
    createClass: "Kutaa Uumi",
    className: "Maqaa Kutaa",
    classNamePh: "fkn. Kutaa 10",
    codeOptional: "Koodii (dirqama miti)",
    codePh: "fkn. G10",
    description: "Ibsa",
    descriptionPh: "Ibsa dirqama hin taane",
    update: "Haaromsi",
    create: "Uumi",
    noClasses: "Ammaaf kutaawwan hin uumamne.",
    capacity: "(dandeettii: {capacity})",
    sectionNamePh: "Maqaa kutaa xiqqaa (fkn. A)",
    capacityPh: "Dandeettii",
    add: "Dabali",
    deleteClassTitle: "Kutaa haqamuu?",
    deleteClassBefore: "Kun ",
    deleteClassAfter: " balleessaa, kutaa xiqqaa isaa hunda fi daataa kutaa waliin hidhame hunda balleessa. Barattoonni kutaa xiqqaa kanneen keessa jiran iddoo isaanii dhabu, kanaaf kuni hin deebi'u.",
    deleteClassConfirm: "Kutaa Haqi",
    deleteSectionTitle: "Kutaa xiqqaa haqamuu?",
    deleteSectionBefore: "Kun kutaa xiqqaa ",
    deleteSectionAfter: " kutaa keessaa baasa. Galmeewwan argannaa fi sagantaa yeroo isarra galmaa'an ni miidamu, kanaaf kuni hin deebi'u.",
    deleteSectionConfirm: "Kutaa Xiqqaa Haqi",
  },
  ti: {
    classUpdated: "ክፍሊ ተሓዲሱ",
    classCreated: "ክፍሊ ተፈጢሩ",
    saveFailed: "ምዕቃብ ኣይተኻእለን",
    classDeleted: "ክፍሊ ተሰሪዙ",
    deleteFailed: "ምስራዝ ኣይተኻእለን",
    enterSectionName: "ስም ሴክሽን ኣእቱ",
    sectionAdded: "ሴክሽን ተወሲኹ",
    sectionAddFailed: "ሴክሽን ምውሳኽ ኣይተኻእለን",
    sectionDeleted: "ሴክሽን ተሰሪዙ",
    heading: "ክፍልታትን ሴክሽናትን",
    subtitle: "ደረጃታት/ክፍልታትን ሴክሽናትን ኣስተዳድር",
    cancel: "ሰርዝ",
    newClass: "ሓድሽ ክፍሊ",
    editClass: "ክፍሊ ኣስተካክል",
    createClass: "ክፍሊ ፍጠር",
    className: "ስም ክፍሊ",
    classNamePh: "ንኣብነት ክፍሊ 10",
    codeOptional: "ኮድ (ኣማራጺ)",
    codePh: "ንኣብነት G10",
    description: "መግለጺ",
    descriptionPh: "ኣማራጺ መግለጺ",
    update: "ኣስተካክል",
    create: "ፍጠር",
    noClasses: "ክሳብ ሕጂ ዝተፈጥሩ ክፍልታት የለዉን።",
    capacity: "(ዓቅም: {capacity})",
    sectionNamePh: "ስም ሴክሽን (ንኣብነት A)",
    capacityPh: "ዓቅም",
    add: "ወስኽ",
    deleteClassTitle: "ክፍሊ ይስረዝ?",
    deleteClassBefore: "እዚ ",
    deleteClassAfter: " ይስርዝ፤ ኣብኡ ዘሎ ኩሉ ሴክሽንን ምስቲ ክፍሊ ዝተተሓሓዘ ኩሉ ዳታን ይስርዝ። ኣብቲ ሴክሽናት ዘለዉ ተማሃሮ ቦታኦም ይስእቡ፤ ስለዝኾነ እዚ ተግባር ክምለስ ኣይክኣልን።",
    deleteClassConfirm: "ክፍሊ ስርዝ",
    deleteSectionTitle: "ሴክሽን ይስረዝ?",
    deleteSectionBefore: "እዚ ሴክሽን ",
    deleteSectionAfter: " ካብቲ ክፍሊ ይውግድ። ኣብኡ ዝተመዝገበ ናይ ቅድሚትን መደብ ግዜን ይጸልዎ፤ ስለዝኾነ እዚ ተግባር ክምለስ ኣይክኣልን።",
    deleteSectionConfirm: "ሴክሽን ስርዝ",
  },
}

export default function AdminClassesPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: classesData, isLoading } = useClasses()
  const createClass = useCreateClass()
  const updateClass = useUpdateClass()
  const deleteClass = useDeleteClass()
  const createSection = useCreateSection()
  const deleteSectionMutation = useDeleteSection()
  const classes = classesData || []
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState({ name: "", code: "", description: "" })

  const [expandedClass, setExpandedClass] = useState<string | null>(null)
  const [sections, setSections] = useState<Record<string, any[]>>({})
  const [sectionForms, setSectionForms] = useState<Record<string, { name: string; capacity: string }>>({})
  const [savingSection, setSavingSection] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null)
  const [deleteSectionTarget, setDeleteSectionTarget] = useState<{ id: string; classId: string; name: string } | null>(null)

  const resetForm = () => {
    setForm({ name: "", code: "", description: "" })
    setEditingId(null)
    setShowForm(false)
  }

  const handleEdit = (c: any) => {
    setForm({ name: c.name, code: c.code || "", description: c.description || "" })
    setEditingId(c.id)
    setShowForm(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      if (editingId) {
        await updateClass.mutateAsync({ id: editingId, data: form })
        toast({ title: t.classUpdated })
      } else {
        await createClass.mutateAsync(form)
        toast({ title: t.classCreated })
      }
      resetForm()
    } catch (err: any) {
      toast({ title: err?.response?.data?.detail || t.saveFailed, variant: "destructive" })
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await deleteClass.mutateAsync(id)
      toast({ title: t.classDeleted })
    } catch { toast({ title: t.deleteFailed, variant: "destructive" }) }
  }

  const toggleExpand = async (classId: string) => {
    if (expandedClass === classId) {
      setExpandedClass(null)
      return
    }
    setExpandedClass(classId)
    if (!sections[classId]) {
      try {
        const res = await academicService.sections.list({ class_id: classId })
        setSections(prev => ({ ...prev, [classId]: res.data || [] }))
      } catch { setSections(prev => ({ ...prev, [classId]: [] })) }
    }
  }

  const addSection = async (classId: string) => {
    const sf = sectionForms[classId]
    if (!sf?.name) { toast({ title: t.enterSectionName, variant: "destructive" }); return }
    setSavingSection(classId)
    try {
      await createSection.mutateAsync({ name: sf.name, class_id: classId, capacity: parseInt(sf.capacity) || 0 } as any)
      toast({ title: t.sectionAdded })
      setSectionForms(prev => ({ ...prev, [classId]: { name: "", capacity: "30" } }))
      const res = await academicService.sections.list({ class_id: classId })
      setSections(prev => ({ ...prev, [classId]: res.data || [] }))
    } catch (err: any) {
      toast({ title: err?.response?.data?.detail || t.sectionAddFailed, variant: "destructive" })
    } finally { setSavingSection(null) }
  }

  const handleDeleteSection = async (sectionId: string, classId: string) => {
    try {
      await deleteSectionMutation.mutateAsync(sectionId)
      const res = await academicService.sections.list({ class_id: classId })
      setSections(prev => ({ ...prev, [classId]: res.data || [] }))
      toast({ title: t.sectionDeleted })
    } catch { toast({ title: t.deleteFailed, variant: "destructive" }) }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">{t.heading}</h1>
          <p className="text-sm text-muted-foreground">{t.subtitle}</p>
        </div>
        <Button onClick={() => { resetForm(); setShowForm(!showForm) }}>
          <Plus className="h-4 w-4" /> {showForm ? t.cancel : t.newClass}
        </Button>
      </div>

      {showForm && (
        <Card>
          <CardHeader><CardTitle className="text-lg">{editingId ? t.editClass : t.createClass}</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>{t.className}</Label>
                  <Input placeholder={t.classNamePh} value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} required />
                </div>
                <div className="space-y-2">
                  <Label>{t.codeOptional}</Label>
                  <Input placeholder={t.codePh} value={form.code} onChange={e => setForm(p => ({ ...p, code: e.target.value }))} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>{t.description}</Label>
                <Input placeholder={t.descriptionPh} value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} />
              </div>
              <div className="flex justify-end gap-3">
                <Button type="button" variant="outline" onClick={resetForm}><X className="h-4 w-4" /> {t.cancel}</Button>
                <Button type="submit" disabled={createClass.isPending || updateClass.isPending}>
                  {createClass.isPending || updateClass.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {editingId ? t.update : t.create}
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
          ) : classes.length === 0 ? (
            <div className="flex flex-col items-center py-12 text-center">
              <Layers className="h-10 w-10 text-muted-foreground mb-3" />
              <p className="text-muted-foreground">{t.noClasses}</p>
              <Button variant="outline" className="mt-4" onClick={() => setShowForm(true)}><Plus className="h-4 w-4" /> {t.createClass}</Button>
            </div>
          ) : (
            <div className="divide-y">
              {classes.map((c: any) => (
                <div key={c.id}>
                  <div className="flex items-center gap-3 p-4 hover:bg-muted/30">
                    <button onClick={() => toggleExpand(c.id)} className="p-1 hover:bg-muted rounded">
                      {expandedClass === c.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    </button>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{c.name}</p>
                      {c.code && <p className="text-xs text-muted-foreground">{c.code}</p>}
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <Button variant="ghost" size="icon" onClick={() => handleEdit(c)}><Pencil className="h-3.5 w-3.5" /></Button>
                      <Button variant="ghost" size="icon" onClick={() => setDeleteTarget({ id: c.id, name: c.name })}><Trash2 className="h-3.5 w-3.5 text-red-400" /></Button>
                    </div>
                  </div>

                  {expandedClass === c.id && (
                    <div className="border-t bg-muted/20 px-4 py-3 pl-12 space-y-2">
                      {(sections[c.id] || []).map((s: any) => (
                        <div key={s.id} className="flex items-center gap-3">
                          <span className="text-sm flex-1">{s.name} {s.capacity ? <span className="text-xs text-muted-foreground">{t.capacity.replace("{capacity}", String(s.capacity))}</span> : null}</span>
                          <Button variant="ghost" size="icon" onClick={() => setDeleteSectionTarget({ id: s.id, classId: c.id, name: s.name })} className="h-7 w-7">
                            <Trash2 className="h-3 w-3 text-red-400" />
                          </Button>
                        </div>
                      ))}
                      <div className="flex items-center gap-2 pt-2">
                        <Input
                          placeholder={t.sectionNamePh}
                          className="h-8 text-sm flex-1"
                          value={sectionForms[c.id]?.name || ""}
                          onChange={e => setSectionForms(prev => ({ ...prev, [c.id]: { ...prev[c.id], name: e.target.value, capacity: prev[c.id]?.capacity || "30" } }))}
                        />
                        <Input
                          type="number"
                          placeholder={t.capacityPh}
                          className="h-8 text-sm w-24"
                          value={sectionForms[c.id]?.capacity || "30"}
                          onChange={e => setSectionForms(prev => ({ ...prev, [c.id]: { ...prev[c.id], name: prev[c.id]?.name || "", capacity: e.target.value } }))}
                        />
                        <Button size="sm" variant="outline" className="h-8" onClick={() => addSection(c.id)} disabled={savingSection === c.id}>
                          {savingSection === c.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />} {t.add}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => { if (!o) setDeleteTarget(null) }}
        title={t.deleteClassTitle}
        description={
          deleteTarget
            ? <>{t.deleteClassBefore}<span className="font-semibold">{deleteTarget.name}</span>{t.deleteClassAfter}</>
            : ""
        }
        confirmLabel={t.deleteClassConfirm}
        variant="destructive"
        onConfirm={async () => { if (deleteTarget) await handleDelete(deleteTarget.id) }}
      />

      <ConfirmDialog
        open={!!deleteSectionTarget}
        onOpenChange={(o) => { if (!o) setDeleteSectionTarget(null) }}
        title={t.deleteSectionTitle}
        description={
          deleteSectionTarget
            ? <>{t.deleteSectionBefore}<span className="font-semibold">{deleteSectionTarget.name}</span>{t.deleteSectionAfter}</>
            : ""
        }
        confirmLabel={t.deleteSectionConfirm}
        variant="destructive"
        onConfirm={async () => { if (deleteSectionTarget) await handleDeleteSection(deleteSectionTarget.id, deleteSectionTarget.classId) }}
      />
    </div>
  )
}
