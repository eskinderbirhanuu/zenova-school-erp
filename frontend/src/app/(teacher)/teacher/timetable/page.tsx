"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useMyTimetable } from "@/hooks/queries"
import { Calendar, Loader2 } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "My Timetable",
    loading: "Loading timetable...",
    noEntries: "No timetable entries",
    noEntriesBody: "Your schedule has not been assigned yet.",
    noClasses: "No classes",
    days: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  },
  am: {
    title: "የእኔ የጊዜ ሰሌዳ",
    loading: "የጊዜ ሰሌዳ በመጫን ላይ...",
    noEntries: "የጊዜ ሰሌዳ መረጃ የለም",
    noEntriesBody: "የእርስዎ የጊዜ ሰሌዳ ገና አልተመደበም።",
    noClasses: "ክፍሎች የሉም",
    days: ["እሑድ", "ሰኞ", "ማክሰ", "ረቡዕ", "ሐሙስ", "ዓርብ", "ቅዳሜ"],
  },
  om: {
    title: "Sagantaa Yeroo Koo",
    loading: "Sagantaa yeroo fe'aa jira...",
    noEntries: "Galmeewwan sagantaa yeroo hin jiru",
    noEntriesBody: "Sagantaan keessan ammaaf hin ramadamne.",
    noClasses: "Kutaawwan hin jiru",
    days: ["Dil", "Wii", "Qib", "Roo", "Kam", "Jim", "San"],
  },
  ti: {
    title: "ሰዓት ሰንጠረዘይ",
    loading: "ሰዓት ሰንጠረዥ ይጽዓን ኣሎ...",
    noEntries: "እታወቕቲ ሰዓት ሰንጠረዥ የለዉን",
    noEntriesBody: "ሰዓት ሰንጠረዥኩም ክሳብ ሕጂ ኣይተመደበልኩምን።",
    noClasses: "ክፍልታት የለዉን",
    days: ["ሰንበት", "ሰኑይ", "ሰሉስ", "ረቡዕ", "ሓሙስ", "ዓርቢ", "ቀዳም"],
  },
}

interface TimetableEntry {
  id: string
  day_of_week: number
  start_time: string
  end_time: string
  subject_id: string
  subject_name?: string
  room?: string
  class_name?: string
  section_name?: string
}

export default function TeacherTimetable() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data, isLoading } = useMyTimetable()

  const entries = data || []
  const grouped: Record<number, TimetableEntry[]> = {}
  entries.forEach((e: any) => {
    if (!grouped[e.day_of_week]) grouped[e.day_of_week] = []
    grouped[e.day_of_week].push(e)
  })

  if (isLoading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          <span className="ml-2 text-muted-foreground">{t.loading}</span>
        </div>
      </div>
    )
  }

  if (entries.length === 0) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <Card>
          <CardContent className="flex flex-col items-center py-16">
            <Calendar className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-lg font-medium">{t.noEntries}</p>
            <p className="text-sm text-muted-foreground">{t.noEntriesBody}</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">{t.title}</h1>
      <div className="grid grid-cols-7 gap-2">
        {t.days.map((day, i) => (
          <Card key={i}>
            <CardHeader className="p-3">
              <CardTitle className="text-xs font-bold">{day}</CardTitle>
            </CardHeader>
            <CardContent className="p-2 space-y-1 min-h-[120px]">
              {!grouped[i] || grouped[i].length === 0 ? (
                <p className="text-xs text-muted-foreground p-2">{t.noClasses}</p>
              ) : (
                grouped[i]
                  .sort((a, b) => a.start_time.localeCompare(b.start_time))
                  .map((e: any) => (
                    <div key={e.id} className="rounded bg-muted p-2 text-xs">
                      <div className="font-medium">{e.subject_name || e.subject_id}</div>
                      <div className="text-[10px] text-muted-foreground">
                        {e.start_time?.substring(0, 5)}-{e.end_time?.substring(0, 5)}
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {e.class_name || ""} {e.section_name ? `(${e.section_name})` : ""}
                      </div>
                    </div>
                  ))
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
