"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useClasses, useSections } from "@/hooks/queries"
import { academicService } from "@/services/api"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Timetable", selectClass: "Select Class", selectSection: "Select Section",
    days: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  },
  am: {
    title: "የጊዜ ሰሌዳ", selectClass: "ክፍል ይምረጡ", selectSection: "ምድብ ይምረጡ",
    days: ["እሑድ", "ሰኞ", "ማክሰኞ", "ረቡዕ", "ሐሙስ", "ዓርብ", "ቅዳሜ"],
  },
  om: {
    title: "Sagantaa Yeroo", selectClass: "Kutaa Filadhu", selectSection: "Ramaddii Filadhu",
    days: ["Dilbata", "Wiixata", "Qibxata", "Roobii", "Kamiisa", "Jimaata", "Sanbata"],
  },
  ti: {
    title: "ሰዓት ትምህርቲ", selectClass: "ክፍሊ ምረጽ", selectSection: "ምድብ ምረጽ",
    days: ["ሰንበት", "ሰኑይ", "ሰሉስ", "ረቡዕ", "ሓሙስ", "ዓርቢ", "ቀዳም"],
  },
}

export default function TimetablePage() {
  const [classId, setClassId] = useState("")
  const [sectionId, setSectionId] = useState("")
  const [entries, setEntries] = useState<any[]>([])
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const days = t.days

  const { data: classes } = useClasses()
  const { data: sections } = useSections(classId ? { class_id: classId } as any : undefined)

  useEffect(() => {
    if (sectionId) {
      academicService.timetable.list({ section_id: sectionId })
        .then((r) => setEntries(r.data as any[]))
        .catch(() => {})
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionId])

  const grouped: Record<number, any[]> = {}
  entries.forEach((e: any) => {
    if (!grouped[e.day_of_week]) grouped[e.day_of_week] = []
    grouped[e.day_of_week].push(e)
  })

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">{t.title}</h1>
      <div className="flex gap-4">
        <select value={classId} onChange={(e) => setClassId(e.target.value)} className="flex h-9 rounded-md border border-input bg-transparent px-3 text-sm">
          <option value="">{t.selectClass}</option>
          {(classes || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select value={sectionId} onChange={(e) => setSectionId(e.target.value)} className="flex h-9 rounded-md border border-input bg-transparent px-3 text-sm">
          <option value="">{t.selectSection}</option>
          {(sections || []).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
      <div className="grid grid-cols-7 gap-2">
        {days.map((day, i) => (
          <Card key={i}>
            <CardHeader className="p-3"><CardTitle className="text-xs">{day.substring(0, 3)}</CardTitle></CardHeader>
            <CardContent className="p-2 space-y-1">
              {(grouped[i] || []).map((e: any) => (
                <div key={e.id} className="rounded bg-muted p-1.5 text-xs">
                  <div className="font-medium">{e.subject_id?.substring(0, 8) || "—"}</div>
                  <div className="text-muted-foreground">{e.start_time?.substring(0, 5)}-{e.end_time?.substring(0, 5)}</div>
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
