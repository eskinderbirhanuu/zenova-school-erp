"use client"

import { useMemo } from "react"
import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Users, UserRound } from "lucide-react"
import { useMyStudents } from "@/hooks/queries"
import { FadeInUp } from "@/components/3d/micro-animations"

/**
 * The teacher's own students from /teachers/me/students, grouped by the section
 * the API reports. The endpoint returns [] when the teacher has no grade
 * assignments, which is surfaced as an explicit empty state.
 */
export default function MyRosterCard({ delay = 0.5, preview = 5 }: { delay?: number; preview?: number }) {
  const { data: students, isLoading } = useMyStudents()
  const list = students ?? []

  const sections = useMemo(() => {
    const map = new Map<string, number>()
    for (const s of list) {
      const key = s.section_name || s.grade_name || "Unassigned"
      map.set(key, (map.get(key) ?? 0) + 1)
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1])
  }, [list])

  return (
    <FadeInUp delay={delay}>
      <Card shadow="colored">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-primary" /> My Students
          </CardTitle>
          <CardDescription>
            {list.length} student{list.length !== 1 ? "s" : ""} across {sections.length} group
            {sections.length !== 1 ? "s" : ""}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading ? (
            <div className="h-24 animate-pulse rounded-xl bg-muted/40" />
          ) : list.length === 0 ? (
            <p className="text-sm text-muted-foreground">No students assigned to your grades yet.</p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {sections.slice(0, 4).map(([name, count]) => (
                  <span key={name} className="rounded-full border border-border/50 bg-muted/30 px-3 py-1 text-xs font-medium">
                    {name} · {count}
                  </span>
                ))}
                {sections.length > 4 && (
                  <span className="rounded-full border border-border/50 bg-muted/30 px-3 py-1 text-xs font-medium">
                    +{sections.length - 4} more
                  </span>
                )}
              </div>
              <div className="space-y-2">
                {list.slice(0, preview).map((s) => (
                  <div key={s.id} className="flex items-center gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <UserRound className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {[s.first_name, s.last_name].filter(Boolean).join(" ")}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {[s.student_id, s.section_name || s.grade_name].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              <Link href="/teacher/students" className="inline-block text-xs font-medium text-primary hover:underline">
                View full roster
              </Link>
            </>
          )}
        </CardContent>
      </Card>
    </FadeInUp>
  )
}
