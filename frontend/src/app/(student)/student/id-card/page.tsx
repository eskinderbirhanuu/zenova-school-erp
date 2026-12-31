"use client"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { PageHeader } from "@/components/ui/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import { ErrorState } from "@/components/ui/error-state"
import { DigitalCard } from "@/components/ui/digital-card"
import DashboardShell from "@/components/dashboard/dashboard-shell"
import { useStudentIdCard } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "My ID card",
    description: "Show this code to your teacher to mark attendance.",
    hint: "Your teacher scans the code on the back of this card. The code identifies you and nothing else.",
    front: "Front",
    back: "Back",
    points: "Behaviour points",
    positive: "{count} positive this term",
    loadError: "Your ID card could not be loaded.",
    backNote: "If found, return to the school office.",
    role: "Student",
  },
  am: {
    title: "የእኔ መታወቂያ ካርድ",
    description: "መገኘትዎን ለመመዝገብ ይህን ኮድ ለመምህርዎ ያሳዩ።",
    hint: "መምህርዎ በካርዱ ጀርባ ያለውን ኮድ ይቃኛል። ኮዱ እርስዎን ብቻ ይገልጻል።",
    front: "ፊት",
    back: "ጀርባ",
    points: "የባህል ነጥቦች",
    positive: "በዚህ ወቅት {count} አዎንታዊ",
    loadError: "የመታወቂያ ካርድዎ ሊጫን አልቻለም።",
    backNote: "ከተገኘ ወደ ትምህርት ቤቱ ጽ/ቤት ይመልሱት።",
    role: "ተማሪ",
  },
  om: {
    title: "Kaardii eenyummaa koo",
    description: "Arganna kee galmeessuuf koodii kana barsiisaadhaaf agarsiisi.",
    hint: "Barsiisaan kee koodii duubaan jiru iskaana. Koodiin kun si qofa ibsa.",
    front: "Fuula",
    back: "Duubaa",
    points: "Qabxii amalaa",
    positive: "Yeroo kana {count} gaarii",
    loadError: "Kaardiin eenyummaa kee hin fe'amne.",
    backNote: "Yoo argame waajjira mana barumsaatti deebisi.",
    role: "Barataa",
  },
} as const

export default function StudentIdCardPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const card = useStudentIdCard()

  return (
    <DashboardShell
      header={<PageHeader title={t.title} description={t.description} />}
      widgets={[
        card.isLoading ? (
          <Skeleton key="loading" className="h-64 w-full" />
        ) : card.isError ? (
          <ErrorState key="error" message={t.loadError} onRetry={() => card.refetch()} />
        ) : card.data ? (
          <div key="card" className="flex flex-col gap-6 lg:flex-row lg:items-start">
            <div className="flex flex-col items-center gap-2">
              <p className="text-xs font-medium text-muted-foreground">{t.front}</p>
              <DigitalCard
                schoolName={card.data.school_name ?? ""}
                holderName={card.data.student_name}
                holderRole={`${t.role}${card.data.class_name ? ` · ${card.data.class_name}` : ""}${
                  card.data.section_name ? ` ${card.data.section_name}` : ""
                }`}
                cardNumber={card.data.student_id}
                validUntil="—"
                photoUrl={card.data.photo_url}
                side="front"
              />
            </div>
            <div className="flex flex-col items-center gap-2">
              <p className="text-xs font-medium text-muted-foreground">{t.back}</p>
              <DigitalCard
                schoolName={card.data.school_name ?? ""}
                holderName={card.data.student_name}
                holderRole={`${t.role}`}
                cardNumber={card.data.student_id}
                validUntil="—"
                side="back"
                qrValue={card.data.qr_payload}
                backNote={t.backNote}
              />
            </div>
            <Card className="flex-1">
              <CardHeader>
                <CardTitle>{t.hint}</CardTitle>
                <CardDescription>{t.points}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">
                  {t.positive.replace("{count}", String(card.data.behavior.positive_count))}
                </Badge>
                <span className="font-mono text-sm">{card.data.qr_uuid}</span>
              </CardContent>
            </Card>
          </div>
        ) : null,
      ]}
    />
  )
}
