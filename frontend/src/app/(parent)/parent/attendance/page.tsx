"use client"

import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useAttendance } from "@/hooks/queries"
import api from "@/services/api"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Attendance", description: "View your children's attendance records",
    child: "Child", date: "Date", subject: "Subject", status: "Status",
    emptyTitle: "No attendance records",
    addNote: "Add a note",
    noteTitle: "Note for the school",
    noteHint: "The note becomes the reason on that day's attendance record, so the teacher sees it.",
    childLabel: "Child",
    dateLabel: "Date",
    noteLabel: "Note",
    notePlaceholder: "e.g. Doctor appointment",
    save: "Save note",
    saving: "Saving…",
    saved: "Note saved",
    failed: "The note could not be saved. Check the date and try again.",
    noChildren: "No children are linked to this account yet.",
  },
  am: {
    title: "መገኘት", description: "የልጆችዎን የመገኘት መዝገቦች ይመልከቱ",
    child: "ልጅ", date: "ቀን", subject: "ትምህርት አይነት", status: "ሁኔታ",
    emptyTitle: "የመገኘት መዝገቦች የለም",
    addNote: "ማስታወሻ ጨምር",
    noteTitle: "ለትምህርት ቤቱ ማስታወሻ",
    noteHint: "ማስታወሻው በዚያ ቀን የመገኘት መዝገብ ላይ እንደ ምክንያት ይመዘገባል፤ መምህሩም ያየዋል።",
    childLabel: "ልጅ",
    dateLabel: "ቀን",
    noteLabel: "ማስታወሻ",
    notePlaceholder: "ለምሳሌ፡ የዶክተር ቀጠሮ",
    save: "ማስታወሻ አስቀምጥ",
    saving: "በማስቀመጥ ላይ…",
    saved: "ማስታወሻው ተቀምጧል",
    failed: "ማስታወሻውን ማስቀመጥ አልተሳካም። ቀኑን አረጋግጠው እንደገና ይሞክሩ።",
    noChildren: "ከዚህ መለያ ጋር የተያያዘ ልጅ የለም።",
  },
  om: {
    title: "Argannaa", description: "Galmee argannaa ijoollee kee ilaali",
    child: "Ijoollu", date: "Guyyaa", subject: "Barnoota", status: "Haala",
    emptyTitle: "Galmeewwan argannaa hin jiru",
    addNote: "Yaadannoo dabali",
    noteTitle: "Yaadannoo mana barumsaaf",
    noteHint: "Yaadannoon sun sababa argannaa guyyaa sanaa ta'a; barsiisaan ni argata.",
    childLabel: "Ijoollu",
    dateLabel: "Guyyaa",
    noteLabel: "Yaadannoo",
    notePlaceholder: "fkn. Yeroo doktoraa",
    save: "Yaadannoo olkaa'i",
    saving: "Olkaa'aa jira…",
    saved: "Yaadannoon olkaa'ameera",
    failed: "Yaadannoo olkaa'uun hin milkoofne. Guyyaa mirkaneessii irra deebi'i yaali.",
    noChildren: "Ijoolli herrega kanaan walqabate hin jiru.",
  },
  ti: {
    title: "ተሓዝኦ", description: "ናይ ውሉዳትካ ተሓዝኦ መዛግብቲ ርአ",
    child: "ውሉድ", date: "ዕለት", subject: "ዓይነት ትምህርቲ", status: "ኩነታት",
    emptyTitle: "ተሓዝኦ መዛግብቲ የለን",
    addNote: "መዘክር ወስኽ",
    noteTitle: "ንቤት ትምህርቲ መዘክር",
    noteHint: "መዘክሩ ኣብቲ መዓልቲ ናይ ተሓዝኦ መዝገብ ከም ምኽንያት ይእቶ፤ መምህር ክርእዮ ይኽእል።",
    childLabel: "ውሉድ",
    dateLabel: "ዕለት",
    noteLabel: "መዘክር",
    notePlaceholder: "ኣብነት፡ ቀጠሮ ዶክተር",
    save: "መዘክር ኣቐምጥ",
    saving: "ኣብ ምቕማጥ…",
    saved: "መዘክር ተቐሚጡ",
    failed: "መዘክር ምቕማጥ ኣይተኻእለን። ዕለት ኣረጋግጽ እሞ ደግም ፈትን።",
    noChildren: "ምስዚ ሕሳብ ዝተኣሳሰረ ውሉድ የለን።",
  },
}

export default function ParentAttendance() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: records, isLoading } = useAttendance({ limit: 200 })

  const rows: AttendanceRow[] = ((records as any[]) || [])
    .filter((r: any) => r.student_id)
    .map((r: any) => ({
      student_id: r.student_id,
      child: r.student_name || r.child_name || r.child || "—",
    }))

  const normalized = ((records as any[]) || []).map((r: any) => ({
    id: r.id,
    child: r.student_name || r.child_name || r.child || "—",
    date: r.date || r.attendance_date || "—",
    subject: r.subject_name || r.class_name || "—",
    status: r.status || r.attendance_status || "unknown",
  }))

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "child", header: t.child, render: (r) => <span className="font-medium">{r.child}</span> },
        { key: "date", header: t.date, render: (r) => <span className="text-muted-foreground">{r.date}</span> },
        { key: "subject", header: t.subject, render: (r) => <span>{r.subject}</span> },
        { key: "status", header: t.status, render: (r) => <StatusBadge status={r.status} /> },
      ]}
      data={normalized} keyExtractor={(r) => r.id}
      loading={isLoading} emptyTitle={t.emptyTitle}
      actions={<AttendanceNoteDialog rows={rows} />}
    />
  )
}

interface AttendanceRow {
  student_id: string
  child: string
}

function AttendanceNoteDialog({ rows }: { rows: AttendanceRow[] }) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [studentId, setStudentId] = useState("")
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [note, setNote] = useState("")
  const [error, setError] = useState("")
  const [saved, setSaved] = useState(false)

  const children = rows.filter(
    (row, index) => row.student_id && rows.findIndex((other) => other.student_id === row.student_id) === index,
  )

  const save = useMutation({
    mutationFn: () =>
      api.post("/parent-portal/attendance-comment", {
        student_id: studentId || children[0]?.student_id,
        date,
        note: note.trim(),
      }),
    onSuccess: () => {
      setSaved(true)
      setNote("")
      setError("")
      queryClient.invalidateQueries({ queryKey: ["attendance"] })
    },
    onError: () => setError(t.failed),
  })

  return (
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); setSaved(false); setError("") }}>
      <DialogTrigger asChild>
        <Button variant="outline">{t.addNote}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t.noteTitle}</DialogTitle>
        </DialogHeader>
        {children.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.noChildren}</p>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{t.noteHint}</p>
            <div>
              <Label htmlFor="note-child">{t.childLabel}</Label>
              <select
                id="note-child"
                value={studentId || children[0].student_id}
                onChange={(event) => setStudentId(event.target.value)}
                className="w-full rounded-md border px-3 py-2 text-sm"
              >
                {children.map((child) => (
                  <option key={child.student_id} value={child.student_id}>
                    {child.child}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="note-date">{t.dateLabel}</Label>
              <input
                id="note-date"
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className="w-full rounded-md border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <Label htmlFor="note-text">{t.noteLabel}</Label>
              <Textarea
                id="note-text"
                rows={3}
                value={note}
                placeholder={t.notePlaceholder}
                onChange={(event) => setNote(event.target.value)}
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            {saved && <p className="text-sm text-muted-foreground">{t.saved}</p>}
            <Button type="button" onClick={() => save.mutate()} disabled={save.isPending || !note.trim()}>
              {save.isPending ? t.saving : t.save}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
