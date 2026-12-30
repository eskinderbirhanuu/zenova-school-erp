"use client"

import { useMemo } from "react"
import Link from "next/link"
import { PageHeader } from "@/components/ui/page-header"
import { SectionHeader } from "@/components/ui/section-header"
import { KPICard } from "@/components/ui/kpi-card"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { useInvoiceAging } from "@/hooks/queries"
import { AlertTriangle, Clock, FileWarning, Wallet, ArrowRight } from "lucide-react"
import { FadeInUp, StaggerContainer, StaggerItem } from "@/components/3d/micro-animations"
import { formatCurrency, toNumber } from "@/lib/currency"
import { formatDualDate } from "@/lib/ethiopian-date"
import { pick, useLang } from "@/lib/i18n"

const BUCKETS = [
  { key: "current", labelKey: "notYetDue", tone: "bg-success" },
  { key: "1_30", labelKey: "days1_30", tone: "bg-warning" },
  { key: "31_60", labelKey: "days31_60", tone: "bg-warning" },
  { key: "61_90", labelKey: "days61_90", tone: "bg-destructive" },
  { key: "90_plus", labelKey: "days90Plus", tone: "bg-destructive" },
] as const

const COPY = {
  en: {
    title: "Receivables Aging",
    description: "Outstanding invoices by age bucket, as reported by the ledger.",
    totalOverdue: "Total Overdue", overdueInvoices: "Overdue Invoices", openInvoices: "Open Invoices", oldestBucket: "Oldest Bucket",
    ageingProfile: "Ageing Profile", asOf: "As of {date}",
    invoiceAgeBuckets: "Invoice Age Buckets",
    bucketsDescription: "Bucket sizes are invoice counts — the API does not break the overdue amount down per bucket.",
    noInvoices: "No outstanding invoices — nothing to age.",
    notYetDue: "Not yet due",
    days1_30: "1–30 days overdue",
    days31_60: "31–60 days overdue",
    days61_90: "61–90 days overdue",
    days90Plus: "90+ days overdue",
    bucketAria: "{label}: {count} invoice(s)",
    totalOverdueAmount: "Total overdue amount",
    payablesNote: "Payables aging lives with procurement, alongside supplier statements.",
    openApAging: "Open AP aging",
  },
  am: {
    title: "የሂሳብ መቀበያ ዕድሜ ትንተና",
    description: "ያልተከፈሉ ደረሰኝ ጥያቄዎች በዕድሜ ምድብ፣ በሂሳብ መዝገቡ እንደተመለከተው።",
    totalOverdue: "ጠቅላላ ያለፈ ክፍያ", overdueInvoices: "ያለፈ ጊዜ ያላቸው ደረሰኝ ጥያቄዎች", openInvoices: "ክፍት ደረሰኝ ጥያቄዎች", oldestBucket: "የመጨረሻው ዕድሜ ምድብ",
    ageingProfile: "የዕድሜ መገለጫ", asOf: "እስከ {date}",
    invoiceAgeBuckets: "የደረሰኝ ጥያቄ ዕድሜ ምድቦች",
    bucketsDescription: "የምድቦቹ መጠን የደረሰኝ ጥያቄዎች ቁጥር ነው — API ያለፈውን መጠን በየምድቡ አይከፋፍልም።",
    noInvoices: "ያልተከፈሉ ደረሰኝ ጥያቄዎች የሉም — ለዕድሜ ትንተና ምንም ነገር የለም።",
    notYetDue: "ጊዜው አልደረሰም",
    days1_30: "ከ1–30 ቀናት ያለፈ",
    days31_60: "ከ31–60 ቀናት ያለፈ",
    days61_90: "ከ61–90 ቀናት ያለፈ",
    days90Plus: "ከ90+ ቀናት ያለፈ",
    bucketAria: "{label}: {count} ደረሰኝ ጥያቄ(ዎች)",
    totalOverdueAmount: "ጠቅላላ ያለፈ መጠን",
    payablesNote: "የሚከፈሉ ሂሳቦች ዕድሜ ትንተና ከግዢ ክፍል ጋር፣ ከአቅራቢዎች ማረጋገጫ ጋር አብሮ ይገኛል።",
    openApAging: "የሚከፈሉ ሂሳቦች ዕድሜ ትንተና ክፈት",
  },
  om: {
    title: "Umurii Liqii Fudhatamuu",
    description: "Nagahee gaafannoo hin kaffalamne umurii isaaniitiin, akka galmee herregaa ibsutti.",
    totalOverdue: "Waliigala Yeroo Darbe", overdueInvoices: "Nagahee Gaafannoo Yeroo Darbe", openInvoices: "Nagahee Gaafannoo Banamaa", oldestBucket: "Ramaddii Umurii Dheeraa",
    ageingProfile: "Eenyummeessa Umurii", asOf: "Hanga {date}",
    invoiceAgeBuckets: "Ramaddii Umurii Nagahee Gaafannoo",
    bucketsDescription: "Hangi ramaddiiwwanii lakkoofsa nagahee gaafannooti — API'n maallaqa yeroo darbe ramaddiitti hin qoodu.",
    noInvoices: "Nagaheen gaafannoo hin kaffalamne hin jiru — umuriitti qooduuf homaa hin jiru.",
    notYetDue: "Yeroon hin ga'in",
    days1_30: "Guyyaa 1–30 darbee",
    days31_60: "Guyyaa 31–60 darbee",
    days61_90: "Guyyaa 61–90 darbee",
    days90Plus: "Guyyaa 90+ darbee",
    bucketAria: "{label}: {count} nagahee gaafannoo",
    totalOverdueAmount: "Waliigala Maallaqa Yeroo Darbe",
    payablesNote: "Umuriin kaffaltii kaffalamuu qabu qaama bittaa waliin, ragaa dhiyeessitoota waliin argama.",
    openApAging: "Umurii Kaffaltii Kaffalamuu Bani",
  },
  ti: {
    title: "ዕድሚ ሒሳብ ተቐባሊ",
    description: "ዘይተኸፍሉ ደረሰኝታት ብዕድሚ ምድቦም፣ መዝገብ ሒሳብ ከም ዝገለጾ።",
    totalOverdue: "ጠቕላላ ዝሓለፎ ግዜ", overdueInvoices: "ዝሓለፎም ደረሰኝታት", openInvoices: "ክፉታት ደረሰኝታት", oldestBucket: "ዝዓበየ ዕድሚ ምድብ",
    ageingProfile: "መግለጺ ዕድሚ", asOf: "ክሳብ {date}",
    invoiceAgeBuckets: "ምድባት ዕድሚ ደረሰኝ",
    bucketsDescription: "ዓቀን ምድባት ቍጽሪ ደረሰኝታት እዩ — API ነቲ ዝሓለፈ መጠን ብምድብ ኣይከፋፍሎን።",
    noInvoices: "ዘይተኸፍሉ ደረሰኝታት የለዉን — ንዕድሚ ዝቐርብ የለን።",
    notYetDue: "ግዜኡ ኣይበጽሐን",
    days1_30: "1–30 መዓልቲ ዝሓለፈ",
    days31_60: "31–60 መዓልቲ ዝሓለፈ",
    days61_90: "61–90 መዓልቲ ዝሓለፈ",
    days90Plus: "90+ መዓልቲ ዝሓለፈ",
    bucketAria: "{label}: {count} ደረሰኝ",
    totalOverdueAmount: "ጠቕላላ ዝሓለፈ መጠን",
    payablesNote: "ዕድሚ ተኸፋሊ ምስ ክፍሊ ዕድጊ፣ ምስ ሓሳብ ኣቕረብቲ ኣብ ሓደ ኣለዉ።",
    openApAging: "ዕድሚ ሒሳብ ተኸፋሊ ክፈት",
  },
}

/**
 * Accounts-receivable aging straight from /invoices/aging. The endpoint reports
 * invoice COUNTS per bucket plus the total overdue amount — so this page shows
 * counts per bucket and never splits the overdue total into per-bucket amounts,
 * which the API does not provide.
 */
export default function ArAgingPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data, isLoading } = useInvoiceAging()

  const buckets = (data?.buckets ?? {}) as Record<string, number>
  const totalOverdue = toNumber(data?.total_overdue)

  const counts = useMemo(() => BUCKETS.map((b) => ({ ...b, label: t[b.labelKey], count: buckets[b.key] ?? 0 })), [buckets, t])
  const overdueInvoices = counts.filter((c) => c.key !== "current").reduce((s, c) => s + c.count, 0)
  const totalInvoices = counts.reduce((s, c) => s + c.count, 0)
  const max = Math.max(1, ...counts.map((c) => c.count))

  return (
    <div className="space-y-8">
      <FadeInUp>
        <PageHeader
          title={t.title}
          description={t.description}
        />
      </FadeInUp>

      <StaggerContainer>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <StaggerItem>
            <KPICard title={t.totalOverdue} value={isLoading ? "—" : formatCurrency(totalOverdue)} icon={Wallet} iconColor="text-destructive" />
          </StaggerItem>
          <StaggerItem>
            <KPICard title={t.overdueInvoices} value={isLoading ? "—" : overdueInvoices} icon={FileWarning} />
          </StaggerItem>
          <StaggerItem>
            <KPICard title={t.openInvoices} value={isLoading ? "—" : totalInvoices} icon={Clock} />
          </StaggerItem>
          <StaggerItem>
            <KPICard
              title={t.oldestBucket}
              value={isLoading ? "—" : `${counts[counts.length - 1].count}`}
              icon={AlertTriangle}
              iconColor={counts[counts.length - 1].count > 0 ? "text-destructive" : "text-success"}
            />
          </StaggerItem>
        </div>
      </StaggerContainer>

      <FadeInUp delay={0.2}>
        <SectionHeader title={t.ageingProfile} description={t.asOf.replace("{date}", formatDualDate(new Date()))} />
      </FadeInUp>

      <FadeInUp delay={0.25}>
        <Card shadow="colored">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Clock className="h-4 w-4 text-primary" /> {t.invoiceAgeBuckets}
            </CardTitle>
            <CardDescription>
              {t.bucketsDescription}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {isLoading ? (
              <div className="space-y-2">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-12 animate-pulse rounded-lg bg-muted/40" />
                ))}
              </div>
            ) : totalInvoices === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {t.noInvoices}
              </p>
            ) : (
              <>
                {counts.map((b) => (
                  <div key={b.key} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-muted-foreground">{b.label}</span>
                      <span className="font-semibold tabular-nums">{b.count}</span>
                    </div>
                    <div
                      className="h-3 overflow-hidden rounded-full bg-muted/30"
                      role="meter"
                      aria-valuenow={b.count}
                      aria-valuemin={0}
                      aria-valuemax={max}
                      aria-label={t.bucketAria.replace("{label}", b.label).replace("{count}", String(b.count))}
                    >
                      <div
                        className={`h-full rounded-full ${b.tone} transition-all duration-700 ease-out`}
                        style={{ width: `${(b.count / max) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
                <div className="flex items-center justify-between border-t border-border/50 pt-3 text-sm">
                  <span className="font-semibold">{t.totalOverdueAmount}</span>
                  <span className="text-lg font-bold tabular-nums text-destructive">{formatCurrency(totalOverdue)}</span>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </FadeInUp>

      <FadeInUp delay={0.3}>
        <Card>
          <CardContent className="flex items-center justify-between gap-4 py-4">
            <p className="text-sm text-muted-foreground">
              {t.payablesNote}
            </p>
            <Link href="/finance/ap-aging" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              {t.openApAging} <ArrowRight className="h-4 w-4" />
            </Link>
          </CardContent>
        </Card>
      </FadeInUp>
    </div>
  )
}
