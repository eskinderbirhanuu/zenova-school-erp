"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useTimetable, useClasses, useSections, useCreateTimetableEntry } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import { pick, useLang } from "@/lib/i18n"

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

const COPY = {
  en: {
    title: "Timetable Editor",
    allClasses: "All Classes",
    cancel: "Cancel",
    addEntry: "Add Entry",
    newEntry: "New Timetable Entry",
    classLabel: "Class",
    sectionLabel: "Section",
    subjectIdPlaceholder: "Subject ID",
    roomPlaceholder: "Room",
    add: "Add",
    timetable: "Timetable",
    colDay: "Day",
    colClass: "Class",
    colSection: "Section",
    colSubject: "Subject",
    colStart: "Start",
    colEnd: "End",
    colRoom: "Room",
    noEntries: "No entries",
    entryAdded: "Entry added",
    failed: "Failed",
    days: {
      Monday: "Monday", Tuesday: "Tuesday", Wednesday: "Wednesday",
      Thursday: "Thursday", Friday: "Friday", Saturday: "Saturday",
    },
  },
  am: {
    title: "የጊዜ ሰሌዳ አስተካካይ",
    allClasses: "ሁሉም ክፍሎች",
    cancel: "ሰርዝ",
    addEntry: "ግቤት ጨምር",
    newEntry: "አዲስ የጊዜ ሰሌዳ ግቤት",
    classLabel: "ክፍል",
    sectionLabel: "ምድብ",
    subjectIdPlaceholder: "የትምህርት አይነት መለያ",
    roomPlaceholder: "ክፍል ቁጥር",
    add: "ጨምር",
    timetable: "የጊዜ ሰሌዳ",
    colDay: "ቀን",
    colClass: "ክፍል",
    colSection: "ምድብ",
    colSubject: "ትምህርት አይነት",
    colStart: "መጀመሪያ",
    colEnd: "መጨረሻ",
    colRoom: "ክፍል ቁጥር",
    noEntries: "ግቤቶች የለም",
    entryAdded: "ግቤት ተጨምሯል",
    failed: "አልተሳካም",
    days: {
      Monday: "ሰኞ", Tuesday: "ማክሰኞ", Wednesday: "ረቡዕ",
      Thursday: "ሐሙስ", Friday: "ዓርብ", Saturday: "ቅዳሜ",
    },
  },
  om: {
    title: "Gulaalaa Sagantaa Yeroo",
    allClasses: "Kutaawwan Hunda",
    cancel: "Haqi",
    addEntry: "Galmee Dabali",
    newEntry: "Galmee Sagantaa Yeroo Haaraa",
    classLabel: "Kutaa",
    sectionLabel: "Ramaddii",
    subjectIdPlaceholder: "Eenyummaa Barnootaa",
    roomPlaceholder: "Ruumii",
    add: "Dabali",
    timetable: "Sagantaa Yeroo",
    colDay: "Guyyaa",
    colClass: "Kutaa",
    colSection: "Ramaddii",
    colSubject: "Barnoota",
    colStart: "Jalqaba",
    colEnd: "Xumura",
    colRoom: "Ruumii",
    noEntries: "Galmeewwan hin jiran",
    entryAdded: "Galmeen dabalaman",
    failed: "Hin milkoofne",
    days: {
      Monday: "Wiixata", Tuesday: "Qibxata", Wednesday: "Roobii",
      Thursday: "Kamiisa", Friday: "Jimaata", Saturday: "Sanbata",
    },
  },
  ti: {
    title: "ኣስተካካይ ሰዓት ትምህርቲ",
    allClasses: "ኩሎም ክፍልታት",
    cancel: "ሰርዝ",
    addEntry: "መዝገብ ወስኽ",
    newEntry: "ሓድሽ መዝገብ ሰዓት ትምህርቲ",
    classLabel: "ክፍሊ",
    sectionLabel: "ምድብ",
    subjectIdPlaceholder: "መለለዪ ትምህርቲ",
    roomPlaceholder: "ክፍሊ ቁጽሪ",
    add: "ወስኽ",
    timetable: "ሰዓት ትምህርቲ",
    colDay: "መዓልቲ",
    colClass: "ክፍሊ",
    colSection: "ምድብ",
    colSubject: "ትምህርቲ",
    colStart: "መጀመሪያ",
    colEnd: "መወዳእታ",
    colRoom: "ክፍሊ ቁጽሪ",
    noEntries: "መዝገባት የለዉን",
    entryAdded: "መዝገብ ተወሲኹ",
    failed: "ኣይተዓወተን",
    days: {
      Monday: "ሰኑይ", Tuesday: "ሰሉስ", Wednesday: "ረቡዕ",
      Thursday: "ሓሙስ", Friday: "ዓርቢ", Saturday: "ቀዳም",
    },
  },
}

export default function TimetableEditorPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [classId, setClassId] = useState("")
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ class_id: "", section_id: "", subject_id: "", day_of_week: "Monday", start_time: "08:00", end_time: "08:45", room: "" })
  const { data: entries } = useTimetable()
  const { data: classes } = useClasses()
  const { data: sections } = useSections()
  const createMutation = useCreateTimetableEntry()

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    try { await createMutation.mutateAsync(form as any); toast({ title: t.entryAdded }); setShowForm(false) } catch { toast({ title: t.failed, variant: "destructive" }) }
  }

  const filtered = (entries || []).filter((e: any) => !classId || e.class_id === classId)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <div className="flex gap-2">
          <select value={classId} onChange={e => setClassId(e.target.value)} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm">
            <option value="">{t.allClasses}</option>
            {(classes || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <Button onClick={() => setShowForm(!showForm)}>{showForm ? t.cancel : t.addEntry}</Button>
        </div>
      </div>

      {showForm && (
        <Card>
          <CardHeader><CardTitle>{t.newEntry}</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="grid gap-4 md:grid-cols-4">
              <select value={form.class_id} onChange={e => setForm({...form, class_id: e.target.value})} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm" required>
                <option value="">{t.classLabel}</option>
                {(classes || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select value={form.section_id} onChange={e => setForm({...form, section_id: e.target.value})} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm">
                <option value="">{t.sectionLabel}</option>
                {(sections || []).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <Input placeholder={t.subjectIdPlaceholder} value={form.subject_id} onChange={e => setForm({...form, subject_id: e.target.value})} required />
              <select value={form.day_of_week} onChange={e => setForm({...form, day_of_week: e.target.value})} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm">
                {DAYS.map((d: any) => <option key={d} value={d}>{t.days[d as keyof typeof t.days]}</option>)}
              </select>
              <Input type="time" value={form.start_time} onChange={e => setForm({...form, start_time: e.target.value})} required />
              <Input type="time" value={form.end_time} onChange={e => setForm({...form, end_time: e.target.value})} required />
              <Input placeholder={t.roomPlaceholder} value={form.room} onChange={e => setForm({...form, room: e.target.value})} />
              <Button type="submit">{t.add}</Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>{t.timetable}</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="p-3 font-medium">{t.colDay}</th><th className="p-3 font-medium">{t.colClass}</th><th className="p-3 font-medium">{t.colSection}</th>
                  <th className="p-3 font-medium">{t.colSubject}</th><th className="p-3 font-medium">{t.colStart}</th><th className="p-3 font-medium">{t.colEnd}</th><th className="p-3 font-medium">{t.colRoom}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((e: any) => (
                  <tr key={e.id} className="border-b last:border-0 hover:bg-muted/50">
                    <td className="p-3">{t.days[e.day_of_week as keyof typeof t.days] || e.day_of_week}</td><td className="p-3">{e.class_name || e.class_id}</td>
                    <td className="p-3">{e.section_name || e.section_id || "—"}</td>
                    <td className="p-3">{e.subject_name || e.subject_id}</td>
                    <td className="p-3">{e.start_time}</td><td className="p-3">{e.end_time}</td><td className="p-3">{e.room || "—"}</td>
                  </tr>
                ))}
                {filtered.length === 0 && <tr><td colSpan={7} className="p-8 text-center text-muted-foreground">{t.noEntries}</td></tr>}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
