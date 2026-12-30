"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import api from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { Plus, CalendarDays, MapPin } from "lucide-react"
import { useCalendarEvents } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const EVENT_TYPES = ["general", "academic", "holiday", "sports", "meeting", "exam", "deadline"]

const COPY = {
  en: {
    heading: "School Calendar",
    allTypes: "All Types",
    cancel: "Cancel", newEvent: "New Event",
    titlePlaceholder: "Title", descriptionPlaceholder: "Description",
    type: "Type", location: "Location", startDate: "Start Date *", endDate: "End Date",
    createEvent: "Create Event", delete: "Delete", until: "until {date}",
    noEvents: "No events. Create one!",
    eventCreated: "Event created", failed: "Failed", deleted: "Deleted",
    general: "general", academic: "academic", holiday: "holiday", sports: "sports",
    meeting: "meeting", exam: "exam", deadline: "deadline",
  },
  am: {
    heading: "የትምህርት ቤት የቀን መቁጠሪያ",
    allTypes: "ሁሉም ዓይነቶች",
    cancel: "ሰርዝ", newEvent: "አዲስ ክንውን",
    titlePlaceholder: "ርዕስ", descriptionPlaceholder: "መግለጫ",
    type: "ዓይነት", location: "ቦታ", startDate: "የመጀመሪያ ቀን *", endDate: "የመጨረሻ ቀን",
    createEvent: "ክንውን ፍጠር", delete: "አጥፋ", until: "እስከ {date}",
    noEvents: "ክንውኖች የሉም። አንዱን ይፍጠሩ!",
    eventCreated: "ክንውን ተፈጥሯል", failed: "አልተሳካም", deleted: "ተሰርዟል",
    general: "አጠቃላይ", academic: "አካዳሚክ", holiday: "የበዓል ቀን", sports: "ስፖርት",
    meeting: "ስብሰባ", exam: "ፈተና", deadline: "የመጨረሻ ጊዜ",
  },
  om: {
    heading: "Kalaandara Mana Barumsaa",
    allTypes: "Gosoota Hunda",
    cancel: "Haqi", newEvent: "Taatee Haaraa",
    titlePlaceholder: "Mata-duree", descriptionPlaceholder: "Ibsa",
    type: "Gosa", location: "Bakka", startDate: "Guyyaa Jalqabaa *", endDate: "Guyyaa Xumuraa",
    createEvent: "Taatee Uumi", delete: "Balleessi", until: "hanga {date}",
    noEvents: "Taateewwan hin jiran. Tokko uumaa!",
    eventCreated: "Taateen uumameera", failed: "Hin milkoofne", deleted: "Balleeffameera",
    general: "waliigalaa", academic: "barnootaa", holiday: "ayyaana", sports: "ispoortii",
    meeting: "walga'ii", exam: "qormaata", deadline: "xumura yeroo",
  },
  ti: {
    heading: "ካላንደር ቤት ትምህርቲ",
    allTypes: "ኩሎም ዓይነታት",
    cancel: "ሰርዝ", newEvent: "ሓድሽ ፍጻመ",
    titlePlaceholder: "ኣርእስቲ", descriptionPlaceholder: "መግለጺ",
    type: "ዓይነት", location: "ቦታ", startDate: "መዓልቲ መጀመሪያ *", endDate: "መዓልቲ መወዳእታ",
    createEvent: "ፍጻመ ፍጠር", delete: "ኣጥፍእ", until: "ክሳዕ {date}",
    noEvents: "ፍጻመታት የለዉን። ሓደ ፍጠር!",
    eventCreated: "ፍጻመ ተፈጢሩ", failed: "ኣይተዓወተን", deleted: "ተሰሪዙ",
    general: "ጠቕላላ", academic: "ኣካዳሚክ", holiday: "በዓል", sports: "ስፖርት",
    meeting: "ራኸብ", exam: "ፈተና", deadline: "መወዳእታ ግዜ",
  },
}

export default function CalendarPage() {
  const [showForm, setShowForm] = useState(false)
  const [filter, setFilter] = useState("")
  const [form, setForm] = useState({ title: "", description: "", event_type: "general", event_date: "", end_date: "", location: "" })
  const { data: events, isLoading: loading, refetch } = useCalendarEvents(filter ? { event_type: filter } : {})
  const [lang] = useLang()
  const t = pick(COPY, lang)

  const typeLabel: Record<string, string> = {
    general: t.general, academic: t.academic, holiday: t.holiday, sports: t.sports,
    meeting: t.meeting, exam: t.exam, deadline: t.deadline,
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await api.post("/events", {
        ...form,
        event_date: new Date(form.event_date).toISOString(),
        end_date: form.end_date ? new Date(form.end_date).toISOString() : null,
      })
      toast({ title: t.eventCreated }); setShowForm(false)
      setForm({ title: "", description: "", event_type: "general", event_date: "", end_date: "", location: "" })
      refetch()
    } catch { toast({ title: t.failed, variant: "destructive" }) }
  }

  const handleDelete = async (id: string) => {
    try { await api.delete(`/events/${id}`); toast({ title: t.deleted }); refetch() } catch { toast({ title: t.failed, variant: "destructive" }) }
  }

  const typeColors: Record<string, string> = {
    general: "bg-blue-100 text-blue-700", academic: "bg-purple-100 text-purple-700",
    holiday: "bg-green-100 text-green-700", sports: "bg-orange-100 text-orange-700",
    meeting: "bg-pink-100 text-pink-700", exam: "bg-red-100 text-red-700",
    deadline: "bg-yellow-100 text-yellow-700",
  }

  const groupedByDate = (events ?? []).reduce((acc: Record<string, any[]>, ev: any) => {
    const d = ev.event_date?.substring(0, 10) || "unknown"
    if (!acc[d]) acc[d] = []
    acc[d].push(ev)
    return acc
  }, {} as Record<string, any[]>)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">{t.heading}</h1>
        <div className="flex gap-2">
          <select value={filter} onChange={e => setFilter(e.target.value)} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm">
            <option value="">{t.allTypes}</option>
            {EVENT_TYPES.map((type: any) => <option key={type} value={type}>{typeLabel[type] || type}</option>)}
          </select>
          <Button onClick={() => setShowForm(!showForm)}><Plus className="mr-1 h-4 w-4" />{showForm ? t.cancel : t.newEvent}</Button>
        </div>
      </div>

      {showForm && (
        <Card>
          <CardHeader><CardTitle>{t.newEvent}</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="grid gap-4 md:grid-cols-2">
              <Input placeholder={t.titlePlaceholder} value={form.title} onChange={e => setForm({...form, title: e.target.value})} required className="md:col-span-2" />
              <Input placeholder={t.descriptionPlaceholder} value={form.description} onChange={e => setForm({...form, description: e.target.value})} className="md:col-span-2" />
              <div className="flex flex-col gap-1.5"><label className="text-xs text-muted-foreground">{t.type}</label>
                <select value={form.event_type} onChange={e => setForm({...form, event_type: e.target.value})} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm">
                  {EVENT_TYPES.map((type: any) => <option key={type} value={type}>{typeLabel[type] || type}</option>)}
                </select></div>
              <div className="flex flex-col gap-1.5"><label className="text-xs text-muted-foreground">{t.location}</label>
                <Input value={form.location} onChange={e => setForm({...form, location: e.target.value})} /></div>
              <div className="flex flex-col gap-1.5"><label className="text-xs text-muted-foreground">{t.startDate}</label>
                <Input type="date" value={form.event_date} onChange={e => setForm({...form, event_date: e.target.value})} required /></div>
              <div className="flex flex-col gap-1.5"><label className="text-xs text-muted-foreground">{t.endDate}</label>
                <Input type="date" value={form.end_date} onChange={e => setForm({...form, end_date: e.target.value})} /></div>
              <Button type="submit" className="md:col-span-2">{t.createEvent}</Button>
            </form>
          </CardContent>
        </Card>
      )}

      {Object.entries(groupedByDate).sort(([a], [b]) => b.localeCompare(a)).map(([date, dayEvents]) => (
        <div key={date}>
          <h2 className="mb-3 text-lg font-semibold">
            <CalendarDays className="mr-2 inline h-4 w-4 text-muted-foreground" />
            {new Date(date + "T00:00:00").toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
          </h2>
          <div className="space-y-2">
            {dayEvents.map((ev: any) => (
              <Card key={ev.id} className="hover:bg-muted/30 transition-colors">
                <CardContent className="flex items-center justify-between p-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full px-2 py-0.5 text-xs ${typeColors[ev.event_type] || typeColors.general}`}>{typeLabel[ev.event_type] || ev.event_type}</span>
                      <h3 className="font-semibold">{ev.title}</h3>
                    </div>
                    {ev.description && <p className="text-sm text-muted-foreground">{ev.description}</p>}
                    {ev.location && <p className="flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3" />{ev.location}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    {ev.end_date && <span className="text-xs text-muted-foreground">{t.until.replace("{date}", ev.end_date.substring(0, 10))}</span>}
                    <Button variant="ghost" size="sm" className="text-red-500 hover:text-red-700" onClick={() => handleDelete(ev.id)}>{t.delete}</Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ))}
      {!loading && (events ?? []).length === 0 && <p className="text-center text-muted-foreground py-12">{t.noEvents}</p>}
    </div>
  )
}
