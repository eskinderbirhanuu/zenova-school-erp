"use client"

import { useMemo } from "react"
import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Users, UserRound } from "lucide-react"
import { useMyStudents } from "@/hooks/queries"
import { FadeInUp } from "@/components/3d/micro-animations"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "My Students",
    descOneOne: "{s} student across {g} group",
    descOneMany: "{s} student across {g} groups",
    descManyOne: "{s} students across {g} group",
    descManyMany: "{s} students across {g} groups",
    empty: "No students assigned to your grades yet.",
    unassigned: "Unassigned",
    more: "+{n} more",
    viewRoster: "View full roster",
  },
  am: {
    title: "የእኔ ተማሪዎች",
    descOneOne: "{s} ተማሪ በ{g} ቡድን ውስጥ",
    descOneMany: "{s} ተማሪ በ{g} ቡድኖች ውስጥ",
    descManyOne: "{s} ተማሪ በ{g} ቡድን ውስጥ",
    descManyMany: "{s} ተማሪ በ{g} ቡድኖች ውስጥ",
    empty: "እስካሁን ለእርስዎ ክፍሎች የተመደበ ተማሪ የለም።",
    unassigned: "ያልተመደበ",
    more: "+{n} ተጨማሪ",
    viewRoster: "ሙሉ ዝርዝር ተመልከት",
  },
  om: {
    title: "Barattoota Koo",
    descOneOne: "Barataan {s} garee {g} keessatti",
    descOneMany: "Barataan {s} gareewwan {g} keessatti",
    descManyOne: "Barattoonni {s} garee {g} keessatti",
    descManyMany: "Barattoonni {s} gareewwan {g} keessatti",
    empty: "Ammaaf kutaa keessaniif barataan hin ramadamne.",
    unassigned: "Kan hin ramadamne",
    more: "+{n} dabalataa",
    viewRoster: "Galmee guutuu ilaali",
  },
  ti: {
    title: "ተማሃሮተይ",
    descOneOne: "{s} ተማሃራይ ኣብ {g} ቡድን",
    descOneMany: "{s} ተማሃራይ ኣብ {g} ቡድናት",
    descManyOne: "{s} ተማሃሮ ኣብ {g} ቡድን",
    descManyMany: "{s} ተማሃሮ ኣብ {g} ቡድናት",
    empty: "ክሳብ ሕጂ ንክፍልታትካ ዝተመደበ ተማሃራይ የለን።",
    unassigned: "ዘይተመደበ",
    more: "+{n} ተወሳኺ",
    viewRoster: "ምሉእ ዝርዝር ርአ",
  },
}

/**
 * The teacher's own students from /teachers/me/students, grouped by the section
 * the API reports. The endpoint returns [] when the teacher has no grade
 * assignments, which is surfaced as an explicit empty state.
 */
export default function MyRosterCard({ delay = 0.5, preview = 5 }: { delay?: number; preview?: number }) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: students, isLoading } = useMyStudents()
  const list = students ?? []

  const sections = useMemo(() => {
    const map = new Map<string, number>()
    for (const s of list) {
      const key = s.section_name || s.grade_name || t.unassigned
      map.set(key, (map.get(key) ?? 0) + 1)
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1])
  }, [list, t])

  const desc = (list.length === 1
    ? sections.length === 1 ? t.descOneOne : t.descOneMany
    : sections.length === 1 ? t.descManyOne : t.descManyMany)
    .replace("{s}", String(list.length))
    .replace("{g}", String(sections.length))

  return (
    <FadeInUp delay={delay}>
      <Card shadow="colored">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-primary" /> {t.title}
          </CardTitle>
          <CardDescription>
            {desc}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading ? (
            <div className="h-24 animate-pulse rounded-xl bg-muted/40" />
          ) : list.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.empty}</p>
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
                    {t.more.replace("{n}", String(sections.length - 4))}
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
                {t.viewRoster}
              </Link>
            </>
          )}
        </CardContent>
      </Card>
    </FadeInUp>
  )
}
