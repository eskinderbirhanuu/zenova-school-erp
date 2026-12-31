"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { PageHeader } from "@/components/ui/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import DashboardShell from "@/components/dashboard/dashboard-shell"
import { useUpcomingEvents } from "@/hooks/spine"

export default function DirectorCalendarPage() {
  const events = useUpcomingEvents(90)

  return (
    <DashboardShell
      header={<PageHeader title="School calendar" description="Upcoming events for the whole school." />}
      widgets={[
        <Card key="calendar">
        <CardHeader>
          <CardTitle>Next 90 days</CardTitle>
        </CardHeader>
        <CardContent>
          {events.isLoading ? (
            <Skeleton className="h-40 w-full" />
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
            <p className="text-sm text-muted-foreground">No upcoming events.</p>
          )}
        </CardContent>
        </Card>,
      ]}
    />
  )
}
