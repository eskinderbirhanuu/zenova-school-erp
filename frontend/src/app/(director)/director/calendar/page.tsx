"use client"

import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PageHeader } from "@/components/ui/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import DashboardShell from "@/components/dashboard/dashboard-shell"
import { useUpcomingEvents } from "@/hooks/spine"
import { spineService } from "@/services/spine"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "School calendar",
    description: "Upcoming events for the whole school.",
    window: "Next 90 days",
    empty: "No upcoming events",
    emptyHint: "Add the first event and it shows on every dashboard.",
    addTitle: "Add an event",
    eventTitle: "Title",
    date: "Date and time",
    location: "Location",
    type: "Type",
    descriptionLabel: "Description",
    save: "Add to calendar",
    saving: "Adding…",
    saved: "Event added",
    failed: "The event could not be added. Check the title and date.",
    required: "A title and a date are required",
  },
  am: {
    title: "የትምህርት ቤት ካላንደር",
    description: "ለመላው ትምህርት ቤት መጪ ዝግጅቶች።",
    window: "በሚቀጥሉት 90 ቀናት",
    empty: "መጪ ዝግጅት የለም",
    emptyHint: "የመጀመሪያውን ዝግጅት ይጨምሩ፤ በሁሉም ዳሽቦርዶች ይታያል።",
    addTitle: "ዝግጅት ጨምር",
    eventTitle: "ርዕስ",
    date: "ቀንና ሰዓት",
    location: "ቦታ",
    type: "አይነት",
    descriptionLabel: "መግለጫ",
    save: "ወደ ካላንደር ጨምር",
    saving: "በመጨመር ላይ…",
    saved: "ዝግጅቱ ተጨምሯል",
    failed: "ዝግጅቱን መጨመር አልተሳካም። ርዕሱንና ቀኑን ያረጋግጡ።",
    required: "ርዕስና ቀን ያስፈልጋሉ",
  },
  om: {
    title: "Kalandarii mana barumsaa",
    description: "Taateewwan dhufan mana barumsaa guutuuaf.",
    window: "Guyyoota 90 dhufan keessatti",
    empty: "Taatee dhufu hin jiru",
    emptyHint: "Taatee jalqabaa dabali; dashboard hunda irratti mul'ata.",
    addTitle: "Taatee dabali",
    eventTitle: "Mata-duree",
    date: "Guyyaa fi sa'aatii",
    location: "Bakka",
    type: "Gosa",
    descriptionLabel: "Ibsa",
    save: "Kalandarii irratti dabali",
    saving: "Dabalaa jira…",
    saved: "Taateen dabalameera",
    failed: "Taatee dabaluun hin milkoofne. Mata-duree fi guyyaa mirkaneessi.",
    required: "Mata-duree fi guyyaan barbaachisa",
  },
} as const

const EVENT_TYPES = ["general", "exam", "holiday", "meeting", "activity"] as const

export default function DirectorCalendarPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const queryClient = useQueryClient()
  const events = useUpcomingEvents(90)

  const [title, setTitle] = useState("")
  const [eventDate, setEventDate] = useState("")
  const [location, setLocation] = useState("")
  const [eventType, setEventType] = useState<string>("general")
  const [description, setDescription] = useState("")
  const [formError, setFormError] = useState("")
  const [saved, setSaved] = useState(false)

  const create = useMutation({
    mutationFn: () =>
      spineService.createEvent({
        title: title.trim(),
        event_date: new Date(eventDate).toISOString(),
        location: location.trim() || undefined,
        description: description.trim() || undefined,
        event_type: eventType,
      }),
    onSuccess: () => {
      setTitle("")
      setEventDate("")
      setLocation("")
      setDescription("")
      setEventType("general")
      setFormError("")
      setSaved(true)
      queryClient.invalidateQueries({ queryKey: ["spine", "events"] })
    },
    onError: () => setFormError(t.failed),
  })

  const submit = () => {
    setSaved(false)
    if (!title.trim() || !eventDate) {
      setFormError(t.required)
      return
    }
    setFormError("")
    create.mutate()
  }

  return (
    <DashboardShell
      header={<PageHeader title={t.title} description={t.description} />}
      widgets={[
        <Card key="calendar">
          <CardHeader>
            <CardTitle>{t.window}</CardTitle>
          </CardHeader>
          <CardContent>
            {events.isLoading ? (
              <Skeleton className="h-40 w-full" />
            ) : events.isError ? (
              <ErrorState onRetry={() => events.refetch()} />
            ) : events.data?.items.length ? (
              <ul className="space-y-3 text-sm">
                {events.data.items.map((event) => (
                  <li key={event.id} className="border-b pb-3 last:border-0">
                    <p className="font-semibold">{event.title}</p>
                    <p className="text-muted-foreground">
                      {[event.event_date?.replace("T", " ").slice(0, 16), event.location].filter(Boolean).join(" · ")}
                    </p>
                    {event.description ? <p className="text-muted-foreground">{event.description}</p> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title={t.empty} description={t.emptyHint} />
            )}
          </CardContent>
        </Card>,

        <Card key="create">
          <CardHeader>
            <CardTitle>{t.addTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="event-title">{t.eventTitle}</Label>
                <Input id="event-title" value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="event-date">{t.date}</Label>
                <Input
                  id="event-date"
                  type="datetime-local"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="event-location">{t.location}</Label>
                <Input id="event-location" value={location} onChange={(e) => setLocation(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="event-type">{t.type}</Label>
                <select
                  id="event-type"
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value)}
                  className="w-full rounded-md border px-3 py-2 text-sm"
                >
                  {EVENT_TYPES.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <Label htmlFor="event-description">{t.descriptionLabel}</Label>
              <Textarea
                id="event-description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            {formError && <p className="text-sm text-destructive">{formError}</p>}
            {saved && <p className="text-sm text-muted-foreground">{t.saved}</p>}
            <Button type="button" onClick={submit} disabled={create.isPending}>
              <Plus className="h-4 w-4" />
              <span className="ml-2">{create.isPending ? t.saving : t.save}</span>
            </Button>
          </CardContent>
        </Card>,
      ]}
    />
  )
}
