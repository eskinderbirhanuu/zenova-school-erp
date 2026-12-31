"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { PageHeader } from "@/components/ui/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import DashboardShell from "@/components/dashboard/dashboard-shell"
import { useGradebookStatus } from "@/hooks/spine"

export default function DirectorGradebooksPage() {
  const status = useGradebookStatus()

  return (
    <DashboardShell
      header={<PageHeader title="Gradebooks" description="Exams created against results entered, per subject." />}
      widgets={[
        <Card key="gradebooks">
        <CardHeader>
          <CardTitle>Gradebook completion</CardTitle>
          <CardDescription>A subject with missing results is listed first.</CardDescription>
        </CardHeader>
        <CardContent>
          {status.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : status.data?.items.length ? (
            <ul className="space-y-2 text-sm">
              {status.data.items.map((row) => (
                <li key={row.subject_id} className="flex items-center justify-between border-b py-2 last:border-0">
                  <span className="font-medium">{row.subject}</span>
                  <span className="flex items-center gap-2 text-muted-foreground">
                    {row.results_entered}/{row.exams_total} entered
                    {row.missing > 0 ? <Badge variant="destructive">{row.missing} missing</Badge> : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No subjects yet.</p>
          )}
        </CardContent>
        </Card>,
      ]}
    />
  )
}
