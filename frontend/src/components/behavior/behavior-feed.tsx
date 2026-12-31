"use client"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { LoadingState } from "@/components/ui/loading-state"
import { useBehaviorRecords } from "@/hooks/spine"
import type { BehaviorRecord } from "@/services/spine"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Behaviour",
    description: "Points recorded by teachers this term.",
    empty: "No behaviour points yet",
    emptyHint: "Positive and warning notes appear here as teachers record them.",
    positive: "Positive",
    neutral: "Neutral",
    warning: "Warning",
    negative: "Negative",
    points: "{points} pts",
    loadFailed: "Behaviour points could not be loaded.",
  },
  am: {
    title: "ባህርይ",
    description: "በዚህ ወቅት መምህራን የመዘገቧቸው ነጥቦች።",
    empty: "እስካሁን የባህርይ ነጥብ የለም",
    emptyHint: "መምህራን ሲመዘግቡ አዎንታዊና ማስጠንቀቂያ ማስታወሻዎች እዚህ ይታያሉ።",
    positive: "አዎንታዊ",
    neutral: "መደበኛ",
    warning: "ማስጠንቀቂያ",
    negative: "አሉታዊ",
    points: "{points} ነጥብ",
    loadFailed: "የባህርይ ነጥቦቹ ሊጫኑ አልቻሉም።",
  },
  om: {
    title: "Amala",
    description: "Qabxiiwwan barsiisotaan yeroo kana galmeeffaman.",
    empty: "Ammaaf qabxii amalaa hin jiru",
    emptyHint: "Barsiisotaan yeroo galmeessan yaadannoon gaarii fi akeekkachiisaa asitti mul'ata.",
    positive: "Gaarii",
    neutral: "Giddu-galeessa",
    warning: "Akeekkachiisa",
    negative: "Gadhee",
    points: "Qabxii {points}",
    loadFailed: "Qabxiiwwan amalaa hin fe'amne.",
  },
} as const

type Labels = {
  positive: string
  neutral: string
  warning: string
  negative: string
  points: string
  empty: string
  emptyHint: string
}

const CATEGORY_LABEL: Record<string, keyof Pick<Labels, "positive" | "neutral" | "warning" | "negative">> = {
  positive: "positive",
  neutral: "neutral",
  warning: "warning",
  negative: "negative",
}

const CATEGORY_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  positive: "default",
  neutral: "outline",
  warning: "secondary",
  negative: "destructive",
}

export function BehaviorList({ records, labels }: { records: BehaviorRecord[]; labels: Labels }) {
  if (records.length === 0) {
    return <EmptyState title={labels.empty} description={labels.emptyHint} />
  }
  return (
    <ul className="space-y-2">
      {records.map((record) => (
        <li key={record.id} className="rounded-lg border px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium">{record.student_name}</span>
            <div className="flex items-center gap-2">
              <Badge variant={CATEGORY_VARIANT[record.category] ?? "outline"}>
                {labels[CATEGORY_LABEL[record.category] ?? "neutral"]}
              </Badge>
              <span className="text-xs text-muted-foreground">
                {labels.points.replace("{points}", String(record.points))}
              </span>
            </div>
          </div>
          {record.note && <p className="mt-1 text-sm text-muted-foreground">{record.note}</p>}
        </li>
      ))}
    </ul>
  )
}

/** Behaviour points this account may read (teacher: own sections, parent: own children, student: positive only). */
export function BehaviorFeed() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const records = useBehaviorRecords(100)

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.title}</CardTitle>
        <p className="text-sm text-muted-foreground">{t.description}</p>
      </CardHeader>
      <CardContent>
        {records.isLoading ? (
          <LoadingState />
        ) : records.isError ? (
          <ErrorState message={t.loadFailed} onRetry={() => records.refetch()} />
        ) : (
          <BehaviorList records={records.data?.items ?? []} labels={t} />
        )}
      </CardContent>
    </Card>
  )
}
