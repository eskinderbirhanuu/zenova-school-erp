"use client"

import { useState } from "react"
import { academicService } from "@/services/api"
import { useClasses, useTeachers, useSections, useTimetable, useSubjects } from "@/hooks/queries"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { toast } from "@/hooks/use-toast"
import { Pencil, Trash2, X, Check, AlertTriangle, Loader2 } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const HOURS = Array.from({ length: 10 }, (_, i) => i + 7)

const COPY = {
  en: {
    title: "Timetable Builder", subtitle: "Create and manage class schedules.",
    classLabel: "Class", selectClass: "Select class",
    sectionLabel: "Section", selectSection: "Select section",
    time: "Time",
    days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    hint: "💡 Click an empty cell to add a lesson. Hover over an entry to edit or delete.",
    selectToView: "Select a class and section to view the timetable.",
    editEntry: "Edit Entry", addLesson: "Add Lesson",
    day: "Day", startHour: "Start Hour", endHour: "End Hour",
    subject: "Subject", selectSubject: "Select subject",
    teacher: "Teacher", noTeacher: "No teacher",
    classroom: "Classroom", classroomPlaceholder: "e.g. Room 101",
    cancel: "Cancel", update: "Update", add: "Add",
    lessonRemoved: "Lesson removed from the timetable",
    removeFailed: "Failed to remove lesson",
    selectSubjectError: "Please select a subject",
    saveFailed: "Save failed",
    deleteTitle: "Delete lesson?",
    deleteDescBefore: "This removes the lesson in the",
    deleteDescAfter: "slot from the timetable. It reappears only if you add it again, so this cannot be undone.",
    deleteConfirm: "Delete lesson",
  },
  am: {
    title: "የጊዜ ሰሌዳ ገንቢ", subtitle: "የክፍል የጊዜ ሰሌዳዎችን ይፍጠሩና ያስተዳድሩ።",
    classLabel: "ክፍል", selectClass: "ክፍል ይምረጡ",
    sectionLabel: "ክፍልፍል", selectSection: "ክፍልፍል ይምረጡ",
    time: "ሰዓት",
    days: ["ሰኞ", "ማክሰኞ", "ረቡዕ", "ሐሙስ", "ዓርብ", "ቅዳሜ"],
    hint: "💡 ትምህርት ለመጨመር ባዶ ሕዋስ ጠቅ ያድርጉ። ለማስተካከል ወይም ለማጥፋት በግቤቱ ላይ ያንዣብቡ።",
    selectToView: "የጊዜ ሰሌዳውን ለማየት ክፍልና ክፍልፍል ይምረጡ።",
    editEntry: "ግቤት አስተካክል", addLesson: "ትምህርት ጨምር",
    day: "ቀን", startHour: "የመጀመሪያ ሰዓት", endHour: "የመጨረሻ ሰዓት",
    subject: "ትምህርት አይነት", selectSubject: "ትምህርት አይነት ይምረጡ",
    teacher: "መምህር", noTeacher: "መምህር የለም",
    classroom: "የመማሪያ ክፍል", classroomPlaceholder: "ለምሳሌ ክፍል 101",
    cancel: "ሰርዝ", update: "አስተካክል", add: "ጨምር",
    lessonRemoved: "ትምህርቱ ከጊዜ ሰሌዳው ተወግዷል",
    removeFailed: "ትምህርቱን ማስወገድ አልተሳካም",
    selectSubjectError: "እባክዎ ትምህርት አይነት ይምረጡ",
    saveFailed: "ማስቀመጥ አልተሳካም",
    deleteTitle: "ትምህርቱን ማጥፋት?",
    deleteDescBefore: "ይህ በ",
    deleteDescAfter: "የሰዓት ቦታ ላይ ያለውን ትምህርት ከጊዜ ሰሌዳው ያስወግዳል። እንደገና ካልጨመሩት ብቻ ይታያል፣ ስለዚህ ይህ ሊቀለበስ አይችልም።",
    deleteConfirm: "ትምህርቱን አጥፋ",
  },
  om: {
    title: "Ijaarsa Sagantaa Yeroo", subtitle: "Sagantaa yeroo kutaa uumiitii bulchi.",
    classLabel: "Kutaa", selectClass: "Kutaa filadhu",
    sectionLabel: "Ramaddii", selectSection: "Ramaddii filadhu",
    time: "Yeroo",
    days: ["Wiixata", "Kibxata", "Roobii", "Kamisa", "Jimaata", "Sanbata"],
    hint: "💡 Barnoota dabaluuf huwwa duwwaa cuqaasi. Gulaali yookaan balleessuuf galfata irratti darbi.",
    selectToView: "Sagantaa yeroo ilaaluuf kutaa fi ramaddii filadhu.",
    editEntry: "Galfata Gulaali", addLesson: "Barnoota Dabali",
    day: "Guyyaa", startHour: "Sa'aatii Jalqabaa", endHour: "Sa'aatii Xumuraa",
    subject: "Barnoota", selectSubject: "Barnoota filadhu",
    teacher: "Barsiisaa", noTeacher: "Barsiisaa hin jiru",
    classroom: "Kutaa barnootaa", classroomPlaceholder: "fkn. Kutaa 101",
    cancel: "Haqi", update: "Haaromsi", add: "Dabali",
    lessonRemoved: "Barnootni sun sagantaa yeroo irraa haqameera",
    removeFailed: "Barnoota haquun hin milkoofne",
    selectSubjectError: "Maaloo barnoota filadhu",
    saveFailed: "Olkaa'uun hin milkoofne",
    deleteTitle: "Barnoota haquu?",
    deleteDescBefore: "Kun barnoota yeroo",
    deleteDescAfter: "keessa jiru sagantaa yeroo irraa haqa. Yoo irra deebi'ii daballe malee hin mul'atu, kanaaf deebisanii buusuu hin danda'amu.",
    deleteConfirm: "Barnoota haqi",
  },
  ti: {
    title: "ገንቢ መደብ ግዜ", subtitle: "የጊዜ ሰሌዳ ክፍልታት ፍጠሩን ኣሓድሱን።",
    classLabel: "ክፍሊ", selectClass: "ክፍሊ ምረጹ",
    sectionLabel: "ክፍሊፍል", selectSection: "ክፍሊፍል ምረጹ",
    time: "ሰዓት",
    days: ["ሰኑይ", "ሰሉስ", "ረቡዕ", "ሓሙስ", "ዓርቢ", "ቀዳም"],
    hint: "💡 ትምህርቲ ንምውሳክ ባዶ ዋሽን ጽዐሩ። ንምስትኽኻል ወይ ንምስራዝ ኣብቲ መዝገብ ኣብርሁ።",
    selectToView: "የጊዜ ሰሌዳ ንምርኣይ ክፍሊን ክፍሊፍልን ምረጹ።",
    editEntry: "መዝገብ ኣስተኻኽሉ", addLesson: "ትምህርቲ ወስኹ",
    day: "መዓልቲ", startHour: "መጀመሪያ ሰዓት", endHour: "መወዳእታ ሰዓት",
    subject: "ትምህርቲ", selectSubject: "ትምህርቲ ምረጹ",
    teacher: "መምህር", noTeacher: "መምህር የለን",
    classroom: "ክፍሊ መምህራ", classroomPlaceholder: "ንኣብነት ክፍሊ 101",
    cancel: "ሰርዙ", update: "ኣስተኻኽሉ", add: "ወስኹ",
    lessonRemoved: "ትምህርቲ ካብ የጊዜ ሰሌዳ ተወጊዱ",
    removeFailed: "ትምህርቲ ምውጋድ ኣይተዓወተን",
    selectSubjectError: "በጃኹም ትምህርቲ ምረጹ",
    saveFailed: "ምዕቃብ ኣይተዓወተን",
    deleteTitle: "ትምህርቲ ይስረዝ?",
    deleteDescBefore: "እዚ ኣብ",
    deleteDescAfter: "ዝርከብ ትምህርቲ ካብ የጊዜ ሰሌዳ የወጽእ። ከም ብሓድሽ እንተዘውስኹዎ ጥራይ ይርአ፣ ስለዚ እዚ ክምለስ ኣይክእልን።",
    deleteConfirm: "ትምህርቲ ስረዙ",
  },
}

export default function TimetableBuilderPage() {
  const [selectedClass, setSelectedClass] = useState("")
  const [selectedSection, setSelectedSection] = useState("")
  const [showForm, setShowForm] = useState(false)
  const [editEntry, setEditEntry] = useState<any>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null)
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [formData, setFormData] = useState({
    subject: "",
    teacher: "",
    classroom: "",
    day: 0,
    startHour: 8,
    endHour: 9,
  })

  const { data: classes = [], isLoading } = useClasses()
  const { data: teachers = [] } = useTeachers({ limit: 200 })
  const { data: sections = [] } = useSections(selectedClass ? { class_id: selectedClass } : undefined)
  const { data: entries = [], refetch: refetchTimetable } = useTimetable(selectedSection ? { section_id: selectedSection } : undefined)
  const { data: subjects = [] } = useSubjects(selectedClass ? { class_id: selectedClass } : undefined)

  const openAddForm = (day: number, hour: number) => {
    setEditEntry(null)
    setFormData({ subject: "", teacher: "", classroom: "", day, startHour: hour, endHour: hour + 1 })
    setError("")
    setShowForm(true)
  }

  const openEditForm = (entry: any) => {
    setEditEntry(entry)
    setFormData({
      subject: entry.subject_id || "",
      teacher: entry.teacher_id || "",
      classroom: entry.classroom_id || "",
      day: entry.day_of_week,
      startHour: entry.start_time ? parseInt(entry.start_time.split(":")[0] || "8") : 8,
      endHour: entry.end_time ? parseInt(entry.end_time.split(":")[0] || "9") : 9,
    })
    setError("")
    setShowForm(true)
  }

  const handleSave = async () => {
    if (!formData.subject) { setError(t.selectSubjectError); return }
    setSaving(true)
    setError("")
    try {
      const payload: any = {
        day_of_week: formData.day,
        start_time: `${String(formData.startHour).padStart(2, "0")}:00`,
        end_time: `${String(formData.endHour).padStart(2, "0")}:00`,
        subject_id: formData.subject,
        teacher_id: formData.teacher || null,
        section_id: selectedSection,
        classroom_id: formData.classroom || null,
      }
      const conflicts = await academicService.timetable.checkConflicts(payload)
      if (conflicts.data.conflicts?.length > 0) {
        setError(conflicts.data.conflicts.join("; "))
        setSaving(false)
        return
      }
      if (editEntry) {
        await academicService.timetable.update(editEntry.id, payload)
      } else {
        await academicService.timetable.create(payload)
      }
      refetchTimetable()
      setShowForm(false)
    } catch (e: any) {
      setError(e?.response?.data?.detail || t.saveFailed)
    }
    setSaving(false)
  }

  const handleDelete = async (id: string) => {
    try {
      await academicService.timetable.delete(id)
      toast({ title: t.lessonRemoved })
      refetchTimetable()
    } catch (err: any) {
      toast({ title: t.removeFailed, description: err?.response?.data?.detail, variant: "destructive" })
    }
  }

  // Name the slot in the confirmation so the dialog says which lesson goes away.
  const openDeleteConfirm = (entry: any) => {
    const day = t.days[entry.day_of_week] ?? ""
    const start = String(parseInt(entry.start_time, 10)).padStart(2, "0")
    const end = String(parseInt(entry.end_time, 10)).padStart(2, "0")
    setDeleteTarget({ id: entry.id, label: `${day} ${start}:00–${end}:00`.trim() })
  }

  const getEntry = (day: number, hour: number) =>
    entries.find((e: any) => e.day_of_week === day && parseInt(e.start_time) <= hour && parseInt(e.end_time) > hour)

  const teacherName = (id: string) => {
    if (!id) return ""
    const teacher = teachers.find((teacher: any) => teacher.id === id || teacher.user_id === id || teacher.teacher_id === id)
    return (teacher as any)?.full_name || (teacher as any)?.name || ""
  }

  const entryColor = (entry: any) => {
    const colors = [
      "bg-blue-100 border-blue-300 text-blue-800",
      "bg-green-100 border-green-300 text-green-800",
      "bg-purple-100 border-purple-300 text-purple-800",
      "bg-amber-100 border-amber-300 text-amber-800",
      "bg-pink-100 border-pink-300 text-pink-800",
      "bg-teal-100 border-teal-300 text-teal-800",
      "bg-indigo-100 border-indigo-300 text-indigo-800",
      "bg-rose-100 border-rose-300 text-rose-800",
    ]
    const idx = entry.subject_id ? entry.subject_id.charCodeAt(0) % colors.length : 0
    return colors[idx]
  }

  if (isLoading) {
    return <div className="flex items-center justify-center min-h-[60vh]"><Loader2 className="h-8 w-8 animate-spin" /></div>
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t.title}</h1>
          <p className="text-gray-600">{t.subtitle}</p>
        </div>
      </div>

      <div className="flex gap-4">
        <div className="w-64">
          <label className="block text-sm font-medium text-gray-700 mb-1">{t.classLabel}</label>
          <select
            value={selectedClass}
            onChange={(e) => { setSelectedClass(e.target.value); setSelectedSection("") }}
            className="w-full px-3 py-2 border rounded-lg text-sm"
          >
            <option value="">{t.selectClass}</option>
            {classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div className="w-64">
          <label className="block text-sm font-medium text-gray-700 mb-1">{t.sectionLabel}</label>
          <select
            value={selectedSection}
            onChange={(e) => setSelectedSection(e.target.value)}
            className="w-full px-3 py-2 border rounded-lg text-sm"
          >
            <option value="">{t.selectSection}</option>
            {sections.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
      </div>

      {selectedSection ? (
        <>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th className="w-20 p-2 border bg-gray-50 text-left text-gray-600 font-medium">{t.time}</th>
                  {DAYS.map((d: any, di: number) => (
                    <th key={d} className="p-2 border bg-gray-50 text-center text-gray-600 font-medium w-32">{t.days[di]}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {HOURS.map((hour: any) => (
                  <tr key={hour}>
                    <td className="p-2 border text-gray-500 text-xs font-mono">
                      {String(hour).padStart(2, "0")}:00
                    </td>
                    {DAYS.map((_, di) => {
                      const entry = getEntry(di, hour)
                      return (
                        <td
                          key={di}
                          className="p-1 border align-top cursor-pointer hover:bg-gray-50 min-h-[60px] relative group"
                          onClick={() => !entry && openAddForm(di, hour)}
                        >
                          {entry && (
                            <div className={`p-1.5 rounded border text-xs ${entryColor(entry)} relative`}>
                              <div className="flex justify-between items-start">
                                <span className="font-medium truncate">{entry.subject_id?.slice(0, 8) || "—"}</span>
                                <div className="hidden group-hover:flex gap-1 ml-1">
                                  <button onClick={(e) => { e.stopPropagation(); openEditForm(entry) }} className="text-gray-500 hover:text-blue-600">
                                    <Pencil className="h-3 w-3" />
                                  </button>
                                  <button onClick={(e) => { e.stopPropagation(); openDeleteConfirm(entry) }} className="text-gray-500 hover:text-red-600">
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>
                              {entry.teacher_id && <p className="text-gray-500 truncate mt-0.5">{teacherName(entry.teacher_id)}</p>}
                              <p className="text-gray-400 truncate">
                                {String(parseInt(entry.start_time)).padStart(2, "0")}:00-{String(parseInt(entry.end_time)).padStart(2, "0")}:00
                              </p>
                            </div>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex gap-3 text-xs text-gray-500">
            <span>{t.hint}</span>
          </div>
        </>
      ) : (
        <div className="text-center py-16 text-gray-500">{t.selectToView}</div>
      )}

      {showForm && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50" onClick={() => setShowForm(false)}>
          <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">{editEntry ? t.editEntry : t.addLesson}</h2>
              <button onClick={() => setShowForm(false)}><X className="h-5 w-5 text-gray-500" /></button>
            </div>

            {error && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded text-sm text-red-700 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t.day}</label>
                <p className="text-sm text-gray-900">{t.days[formData.day]}</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t.startHour}</label>
                  <select
                    value={formData.startHour}
                    onChange={(e) => setFormData({ ...formData, startHour: parseInt(e.target.value) })}
                    className="w-full px-3 py-2 border rounded-lg text-sm"
                  >
                    {HOURS.map((h: any) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t.endHour}</label>
                  <select
                    value={formData.endHour}
                    onChange={(e) => setFormData({ ...formData, endHour: parseInt(e.target.value) })}
                    className="w-full px-3 py-2 border rounded-lg text-sm"
                  >
                    {HOURS.filter((h: any) => h > formData.startHour).map((h: any) => (
                      <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t.subject}</label>
                <select
                  value={formData.subject}
                  onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                >
                  <option value="">{t.selectSubject}</option>
                  {subjects.map((s: any) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t.teacher}</label>
                <select
                  value={formData.teacher}
                  onChange={(e) => setFormData({ ...formData, teacher: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                >
                  <option value="">{t.noTeacher}</option>
                  {teachers.map((teacher: any) => (
                    <option key={teacher.id || teacher.user_id} value={teacher.id || teacher.user_id}>{teacher.full_name || teacher.name || teacher.email}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t.classroom}</label>
                <input
                  type="text"
                  value={formData.classroom}
                  onChange={(e) => setFormData({ ...formData, classroom: e.target.value })}
                  placeholder={t.classroomPlaceholder}
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <Button variant="outline" onClick={() => setShowForm(false)}>{t.cancel}</Button>
              <Button onClick={handleSave} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Check className="h-4 w-4 mr-1" />}
                {editEntry ? t.update : t.add}
              </Button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => { if (!o) setDeleteTarget(null) }}
        title={t.deleteTitle}
        description={
          deleteTarget
            ? <>{t.deleteDescBefore} <span className="font-semibold">{deleteTarget.label}</span> {t.deleteDescAfter}</>
            : ""
        }
        confirmLabel={t.deleteConfirm}
        variant="destructive"
        onConfirm={async () => { if (deleteTarget) await handleDelete(deleteTarget.id) }}
      />
    </div>
  )
}
