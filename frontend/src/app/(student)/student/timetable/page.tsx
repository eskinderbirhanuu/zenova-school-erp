"use client"

import { useMemo } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { useMe, useTimetable } from "@/hooks/queries"
import { Calendar, Loader2 } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "My Timetable",
    loading: "Loading timetable...",
    noEntries: "No timetable entries",
    noEntriesBody: "Your class schedule has not been assigned yet.",
    time: "Time",
    room: "Room",
    days: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  },
  am: {
    title: "የእኔ የጊዜ ሰሌዳ",
    loading: "የጊዜ ሰሌዳ በመጫን ላይ...",
    noEntries: "የጊዜ ሰሌዳ መረጃ የለም",
    noEntriesBody: "የክፍልዎ የጊዜ ሰሌዳ ገና አልተመደበም።",
    time: "ሰዓት",
    room: "ክፍል",
    days: ["እሑድ", "ሰኞ", "ማክሰ", "ረቡዕ", "ሐሙስ", "ዓርብ", "ቅዳሜ"],
  },
  om: {
    title: "Sagantaa Yeroo Koo",
    loading: "Sagantaa yeroo fe'aa jira...",
    noEntries: "Galmeewwan sagantaa yeroo hin jiru",
    noEntriesBody: "Sagantaan yeroo kutaa keessanii ammaaf hin ramadamne.",
    time: "Yeroo",
    room: "Kutaa",
    days: ["Dil", "Wii", "Qib", "Roo", "Kam", "Jim", "San"],
  },
  ti: {
    title: "ሰዓት መደብየይ",
    loading: "ሰዓት መደብ ይጽዐን ኣሎ...",
    noEntries: "ኣታወቕቲ ሰዓት መደብ የለን",
    noEntriesBody: "ሰዓት መደብ ክፍልኹም ክሳብ ሕጂ ኣይተመደበን።",
    time: "ሰዓት",
    room: "ክፍሊ",
    days: ["ሰንበት", "ሰኑይ", "ሰሉስ", "ረቡዕ", "ሓሙስ", "ዓርቢ", "ቀዳም"],
  },
}

const HOURS = Array.from({ length: 11 }, (_, i) => `${String(i + 7).padStart(2, "0")}:00`)

export default function StudentTimetable() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: me } = useMe()
  const user = me as any

  const timetableParams = useMemo(() => {
    if (!user) return undefined
    if (user.student?.section_id) return { section_id: user.student.section_id }
    if (user.student_id) return { student_id: user.student_id }
    return undefined
  }, [user])

  const { data: entries, isLoading } = useTimetable(timetableParams)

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

  if (!entries || entries.length === 0) {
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

  const getEntry = (day: number, hourStr: string) => {
    const h = parseInt(hourStr)
    return (entries || []).find((e: any) => e.day_of_week === day && parseInt(e.start_time) <= h && parseInt(e.end_time) > h
    )
  }

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">{t.title}</h1>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th className="p-2 border bg-gray-50 text-left text-gray-600 w-16">{t.time}</th>
              {t.days.map((d) => (
                <th key={d} className="p-2 border bg-gray-50 text-center text-gray-600 w-28">{d}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {HOURS.map((hour) => (
              <tr key={hour}>
                <td className="p-2 border text-gray-500 text-xs font-mono">{hour}</td>
                {t.days.map((_, di) => {
                  const entry = getEntry(di, hour)
                  return (
                    <td key={di} className="p-1 border align-top text-center text-xs min-h-[48px]">
                      {entry && (
                        <div className="rounded bg-blue-50 border border-blue-200 p-1.5">
                          <div className="font-medium text-blue-800">{(entry as any).subject_name || entry.subject_id || "—"}</div>
                          <div className="text-blue-600">
                            {entry.start_time?.substring(0, 5)}-{entry.end_time?.substring(0, 5)}
                          </div>
                          {(entry as any).teacher_name && <div className="text-blue-500">{(entry as any).teacher_name}</div>}
                          {(entry as any).classroom_id && <div className="text-blue-400">{t.room} {(entry as any).classroom_id}</div>}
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
    </div>
  )
}
