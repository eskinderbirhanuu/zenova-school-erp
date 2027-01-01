"use client"

import { useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { LoadingState } from "@/components/ui/loading-state"
import { useMyReportCards, useReportCardDetail } from "@/hooks/spine"
import type { ReportCardDetail, ReportCardSummary } from "@/services/spine"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    list: "Report cards",
    empty: "No report cards yet",
    emptyHint: "A report card appears here once the school generates one for a semester.",
    pick: "Pick a report card to read it.",
    generated: "Generated {date}",
    overall: "Overall",
    subject: "Subject",
    average: "Average",
    percentage: "Percentage",
    grade: "Grade",
    semester: "Semester",
    unnamed: "Report card",
    loadFailed: "The report card could not be loaded.",
  },
  am: {
    list: "የውጤት ካርዶች",
    empty: "እስካሁን የውጤት ካርድ የለም",
    emptyHint: "ትምህርት ቤቱ ለወቅት ካርድ ሲያዘጋጅ እዚህ ይታያል።",
    pick: "ለማንበብ የውጤት ካርድ ይምረጡ።",
    generated: "የተዘጋጀበት {date}",
    overall: "አጠቃላይ",
    subject: "ትምህርት",
    average: "አማካይ",
    percentage: "መቶኛ",
    grade: "ደረጃ",
    semester: "ወቅት",
    unnamed: "የውጤት ካርድ",
    loadFailed: "የውጤት ካርዱ ሊጫን አልቻለም።",
  },
  om: {
    list: "Kaardiiwwan bu'aa",
    empty: "Ammaaf kaardii bu'aa hin jiru",
    emptyHint: "Mana barumsaan yeroo kaardii qopheessu asitti mul'ata.",
    pick: "Dubbisuuf kaardii bu'aa filadhu.",
    generated: "Kan qophaa'e {date}",
    overall: "Waliigala",
    subject: "Barnoota",
    average: "Giddu-galeessa",
    percentage: "Dhibbeentaa",
    grade: "Sadarkaa",
    semester: "Yeroo",
    unnamed: "Kaardii bu'aa",
    loadFailed: "Kaardiin bu'aa hin fe'amne.",
  },
} as const

interface ListProps {
  cards: ReportCardSummary[]
  activeId?: string
  onSelect: (id: string) => void
  labels: { unnamed: string; generated: string; empty: string; emptyHint: string }
}

export function ReportCardList({ cards, activeId, onSelect, labels }: ListProps) {
  if (cards.length === 0) {
    return <EmptyState title={labels.empty} description={labels.emptyHint} />
  }
  return (
    <ul className="space-y-1">
      {cards.map((card) => (
        <li key={card.id}>
          <button
            type="button"
            onClick={() => onSelect(card.id)}
            className={`w-full rounded-lg border px-3 py-2 text-left transition-colors ${
              card.id === activeId ? "border-primary bg-primary/5" : "border-transparent hover:bg-muted"
            }`}
          >
            <span className="block text-sm font-medium">{labels.unnamed}</span>
            {card.generated_at && (
              <span className="block text-xs text-muted-foreground">
                {labels.generated.replace("{date}", new Date(card.generated_at).toLocaleDateString())}
              </span>
            )}
          </button>
        </li>
      ))}
    </ul>
  )
}

interface SheetProps {
  card: ReportCardDetail
  labels: {
    overall: string
    subject: string
    average: string
    percentage: string
    grade: string
    semester: string
  }
}

export function ReportCardSheet({ card, labels }: SheetProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-lg font-semibold">{card.student_name}</p>
          <p className="text-sm text-muted-foreground">
            {card.class_name} · {card.semester_name}
          </p>
        </div>
        <Badge variant="secondary">
          {labels.overall}: {card.overall_percentage}% · {card.overall_grade}
        </Badge>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="py-2 pr-3">{labels.subject}</th>
              <th className="py-2 pr-3">{labels.average}</th>
              <th className="py-2 pr-3">{labels.percentage}</th>
              <th className="py-2">{labels.grade}</th>
            </tr>
          </thead>
          <tbody>
            {card.subject_grades.map((row) => (
              <tr key={row.subject} className="border-b last:border-0">
                <td className="py-2 pr-3 font-medium">{row.subject}</td>
                <td className="py-2 pr-3">
                  {row.average} / {row.max}
                </td>
                <td className="py-2 pr-3">{row.percentage}%</td>
                <td className="py-2">{row.grade}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** The shared report-card surface: your cards on the left, the open one on the right. */
export function ReportCardPanel() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const cardsQuery = useMyReportCards()
  const cards = cardsQuery.data ?? []
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined)
  // Fall back to the first card when nothing is selected or the selection vanished.
  const activeId = cards.some((card) => card.id === selectedId) ? selectedId : cards[0]?.id

  const detail = useReportCardDetail(activeId)

  if (cardsQuery.isLoading) return <LoadingState />
  if (cardsQuery.isError) return <ErrorState onRetry={() => cardsQuery.refetch()} />

  return (
    <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
      <Card>
        <CardHeader>
          <CardTitle>{t.list}</CardTitle>
        </CardHeader>
        <CardContent>
          <ReportCardList cards={cards} activeId={activeId} onSelect={setSelectedId} labels={t} />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6">
          {!activeId ? (
            <p className="py-16 text-center text-sm text-muted-foreground">{t.pick}</p>
          ) : detail.isLoading ? (
            <LoadingState />
          ) : detail.isError ? (
            <ErrorState message={t.loadFailed} onRetry={() => detail.refetch()} />
          ) : detail.data ? (
            <ReportCardSheet card={detail.data} labels={t} />
          ) : null}
        </CardContent>
      </Card>
    </div>
  )
}
