"use client"

import { useParams } from "next/navigation"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { PageHeader } from "@/components/ui/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import DashboardShell from "@/components/dashboard/dashboard-shell"
import { useParentDashboard } from "@/hooks/queries"
import { useBehaviorRecords } from "@/hooks/spine"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Child profile",
    description: "Everything this account can see about one child.",
    overview: "Overview",
    class: "Class",
    attendance: "Attendance",
    relationship: "Relationship",
    fees: "Fees",
    grades: "Grades",
    behaviour: "Behaviour",
    noFees: "No invoices for this child",
    noGrades: "No grades recorded yet",
    noBehaviour: "No behaviour points yet",
    missing: "This child is not linked to your account.",
    back: "Back to my children",
    subject: "Subject",
    score: "Score",
  },
  am: {
    title: "የልጅ መገለጫ",
    description: "ይህ መለያ ስለ አንድ ልጅ ማየት የሚችለው ሁሉ።",
    overview: "አጠቃላይ እይታ",
    class: "ክፍል",
    attendance: "መገኘት",
    relationship: "ዝምድና",
    fees: "ክፍያዎች",
    grades: "ውጤቶች",
    behaviour: "ባህርይ",
    noFees: "ለዚህ ልጅ ደረሰኝ የለም",
    noGrades: "እስካሁን ውጤት አልተመዘገበም",
    noBehaviour: "እስካሁን የባህርይ ነጥብ የለም",
    missing: "ይህ ልጅ ከመለያዎ ጋር አልተገናኘም።",
    back: "ወደ ልጆቼ ተመለስ",
    subject: "ትምህርት",
    score: "ነጥብ",
  },
  om: {
    title: "Profaayilii ijoolluu",
    description: "Waan herregni kun waa'ee ijoolluu tokkoo ilaaluu danda'u hunda.",
    overview: "Waliigala",
    class: "Kutaa",
    attendance: "Argannaa",
    relationship: "Hariiroo",
    fees: "Kaffaltiiwwan",
    grades: "Qabxiiwwan",
    behaviour: "Amala",
    noFees: "Ijoolluu kanaaf nagahee hin jiru",
    noGrades: "Ammaaf qabxii hin galmeeffamne",
    noBehaviour: "Ammaaf qabxii amalaa hin jiru",
    missing: "Ijoolluun kun herrega keetti hin hidhamne.",
    back: "Gara ijoollee kootti deebi'i",
    subject: "Barnoota",
    score: "Qabxii",
  },
} as const

interface PortalChild {
  id: string
  full_name: string
  student_id: string
  class_name: string
  relationship: string
  attendance_pct: number
  fees?: { status: string; amount: string; paid: string; due: string | null }[]
  grades?: { subject: string; score: number | null; grade?: string }[]
}

export default function ParentChildProfilePage() {
  const params = useParams<{ id: string }>()
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const dashboard = useParentDashboard()
  const behaviour = useBehaviorRecords(200)

  const child = ((dashboard.data?.children ?? []) as PortalChild[]).find((row) => row.id === params?.id)
  const records = (behaviour.data?.items ?? []).filter((record) => record.student_id === child?.id)

  return (
    <DashboardShell
      header={<PageHeader title={t.title} description={t.description} />}
      widgets={[
        dashboard.isLoading ? (
          <Skeleton key="loading" className="h-48 w-full" />
        ) : dashboard.isError ? (
          <ErrorState key="error" onRetry={() => dashboard.refetch()} />
        ) : !child ? (
          <EmptyState key="missing" title={t.missing} />
        ) : (
          <>
            <Card key="overview">
              <CardHeader>
                <CardTitle>{child.full_name}</CardTitle>
                <p className="text-sm text-muted-foreground">{child.student_id}</p>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                <Badge variant="secondary">
                  {t.class}: {child.class_name || "—"}
                </Badge>
                <Badge variant="secondary">
                  {t.attendance}: {child.attendance_pct}%
                </Badge>
                <Badge variant="secondary">
                  {t.relationship}: {child.relationship || "—"}
                </Badge>
              </CardContent>
            </Card>,

            <Card key="fees">
              <CardHeader>
                <CardTitle>{t.fees}</CardTitle>
              </CardHeader>
              <CardContent>
                {child.fees?.length ? (
                  <ul className="space-y-2 text-sm">
                    {child.fees.map((fee, index) => (
                      <li key={index} className="flex items-center justify-between gap-2 border-b pb-2 last:border-0">
                        <span className="tabular-nums">
                          {fee.amount} · {fee.status}
                        </span>
                        <span className="text-muted-foreground tabular-nums">{fee.paid}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">{t.noFees}</p>
                )}
              </CardContent>
            </Card>,

            <Card key="grades">
              <CardHeader>
                <CardTitle>{t.grades}</CardTitle>
              </CardHeader>
              <CardContent>
                {child.grades?.length ? (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="py-2">{t.subject}</th>
                        <th className="py-2">{t.score}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {child.grades.map((grade, index) => (
                        <tr key={index} className="border-b last:border-0">
                          <td className="py-2 font-medium">{grade.subject}</td>
                          <td className="py-2 tabular-nums">
                            {grade.score ?? "—"}
                            {grade.grade ? ` · ${grade.grade}` : ""}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="text-sm text-muted-foreground">{t.noGrades}</p>
                )}
              </CardContent>
            </Card>,

            <Card key="behaviour">
              <CardHeader>
                <CardTitle>{t.behaviour}</CardTitle>
              </CardHeader>
              <CardContent>
                {records.length ? (
                  <ul className="space-y-2 text-sm">
                    {records.map((record) => (
                      <li key={record.id} className="rounded-lg border px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium">{record.category}</span>
                          <span className="text-muted-foreground tabular-nums">{record.points}</span>
                        </div>
                        {record.note ? <p className="text-muted-foreground">{record.note}</p> : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">{t.noBehaviour}</p>
                )}
              </CardContent>
            </Card>,
          </>
        ),
      ]}
    />
  )
}
