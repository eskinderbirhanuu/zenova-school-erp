"use client"

import { useMemo } from "react"
import { PageHeader } from "@/components/ui/page-header"
import { SectionHeader } from "@/components/ui/section-header"
import { KPICard } from "@/components/ui/kpi-card"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { useInvoices, useStudents } from "@/hooks/queries"
import { AlertTriangle, Coins, PiggyBank, TrendingUp, Wallet } from "lucide-react"
import { FadeInUp, StaggerContainer, StaggerItem } from "@/components/3d/micro-animations"
import { formatCurrency, toNumber } from "@/lib/currency"
import { formatDualDate } from "@/lib/ethiopian-date"
import type { Invoice, Student } from "@/types/api"
import { pick, useLang } from "@/lib/i18n"

const LIMIT = 200

const COPY = {
  en: {
    pageTitle: "Fee Collection",
    pageDesc: "Invoiced, collected and outstanding fees by grade.",
    invoiced: "Invoiced",
    collected: "Collected",
    outstanding: "Outstanding",
    collectionRate: "Collection Rate",
    byGrade: "By Grade",
    asOf: "As of {date}",
    collectionByGrade: "Collection by Grade",
    aggregatedOne: "Aggregated from the {count} most recently loaded invoice.",
    aggregatedMany: "Aggregated from the {count} most recently loaded invoices.",
    truncatedPrefix: "The fetch hit its {limit}-record limit, so these figures may be partial. An exact, server-side collection report needs the",
    truncatedSuffix: "aggregate.",
    noInvoices: "No invoices yet — collection figures appear once fees are billed.",
    tableLabel: "Fee collection by grade",
    grade: "Grade",
    invoices: "Invoices",
    invoicedCol: "Invoiced",
    collectedCol: "Collected",
    outstandingCol: "Outstanding",
    rate: "Rate",
    gradeRateLabel: "{grade} collection rate",
    total: "Total",
    unassigned: "Unassigned",
  },
  am: {
    pageTitle: "የክፍያ መሰብሰብ",
    pageDesc: "በክፍል ደረጃ የተደረሰነ፣ የተሰበሰበ እና ያልተከፈለ ክፍያ።",
    invoiced: "የተጠየቀ",
    collected: "የተሰበሰበ",
    outstanding: "ያልተከፈለ",
    collectionRate: "የመሰብሰብ ምጣኔ",
    byGrade: "በክፍል ደረጃ",
    asOf: "እስከ {date}",
    collectionByGrade: "በክፍል ደረጃ መሰብሰብ",
    aggregatedOne: "ከቅርብ ጊዜ ከተጫነው {count} ደረሰኝ ጥያቄ የተጠቃለለ።",
    aggregatedMany: "ከቅርብ ጊዜ ከተጫኑት {count} ደረሰኝ ጥያቄዎች የተጠቃለለ።",
    truncatedPrefix: "ጭነቱ የ{limit} መዝገብ ገደቡን ደርሷል፣ ስለዚህ እነዚህ አኃዞች ከፊል ሊሆኑ ይችላሉ። ትክክለኛ የአገልጋይ ጎን የመሰብሰቢያ ሪፖርት",
    truncatedSuffix: "የሚለውን አጠቃላይ ነጥብ ይፈልጋል።",
    noInvoices: "እስካሁን ደረሰኝ ጥያቄ የለም — ክፍያዎች ሲደረሰኑ የመሰብሰቢያ አኃዞች ይታያሉ።",
    tableLabel: "በክፍል ደረጃ የክፍያ መሰብሰብ",
    grade: "ክፍል",
    invoices: "ደረሰኝ ጥያቄዎች",
    invoicedCol: "የተጠየቀ",
    collectedCol: "የተሰበሰበ",
    outstandingCol: "ያልተከፈለ",
    rate: "ምጣኔ",
    gradeRateLabel: "የ{grade} የመሰብሰብ ምጣኔ",
    total: "ጠቅላላ",
    unassigned: "ያልተመደበ",
  },
  om: {
    pageTitle: "Walitti Qabuu Kaffaltii",
    pageDesc: "Kaffaltii gaafatame, walitti qabame fi hafe sadarkaa kutaa irratti.",
    invoiced: "Gaafatame",
    collected: "Walitti qabame",
    outstanding: "Hafe",
    collectionRate: "Madaallii Walitti Qabuu",
    byGrade: "Sadarkaa Kutaan",
    asOf: "Hanga {date}",
    collectionByGrade: "Walitti Qabuu Sadarkaa Kutaan",
    aggregatedOne: "Nagahee gaafannoo {count} dhiyeenyaan fe'ame irraa walitti qabame.",
    aggregatedMany: "Nagaheewwan gaafannoo {count} dhiyeenyaan fe'aman irraa walitti qabame.",
    truncatedPrefix: "Argachuun daangaa galmee {limit} ga'eera, kanaaf lakkoofsi kun gartokkee ta'uu danda'a. Gabaasni walitti qabaa ogeessa serverii sirrii ta'e",
    truncatedSuffix: "walitti qabaa barbaada.",
    noInvoices: "Ammaaf nagaheen gaafannoo hin jiru — kaffaltiin yeroo gaafatamu lakkoofsi walitti qabuu mul'ata.",
    tableLabel: "Walitti qabuu kaffaltii sadarkaa kutaan",
    grade: "Sadarkaa",
    invoices: "Gaafannoo",
    invoicedCol: "Gaafatame",
    collectedCol: "Walitti qabame",
    outstandingCol: "Hafe",
    rate: "Madaallii",
    gradeRateLabel: "Madaallii walitti qabuu {grade}",
    total: "Waliigala",
    unassigned: "Hin ramadamne",
  },
  ti: {
    pageTitle: "ክፍሊት ምእካብ",
    pageDesc: "ብክፍሊ ዝተሓሰበ፣ ዝተኣከበን ዘይተከፈለን ክፍሊት።",
    invoiced: "ዝተሓሰበ",
    collected: "ዝተኣከበ",
    outstanding: "ዘይተከፈለ",
    collectionRate: "ምጣኔ ምእካብ",
    byGrade: "ብክፍሊ",
    asOf: "ክሳብ {date}",
    collectionByGrade: "ምእካብ ብክፍሊ",
    aggregatedOne: "ካብቲ ብቐረባ ዝተጻዕነ {count} ደረሰኝ ዝተጠቓለለ።",
    aggregatedMany: "ካብቶም ብቐረባ ዝተጻዕኑ {count} ደረሰኝታት ዝተጠቓለለ።",
    truncatedPrefix: "እቲ ምጽዓን ናብ ዕዳ {limit} መዝገብ በጺሑ፣ ስለዚህ እዞም ኣሃዛት ከፊል ክኾኑ ይኽእሉ። ትኽክለኛ ናይ ኣገልጋሊ ሸነኽ ጸብጻብ ምእካብ",
    truncatedSuffix: "ዝብል ሓፈሻዊ ይደልይ።",
    noInvoices: "ክሳብ ሕጂ ደረሰኝ የለን — ክፍሊት ምስ ተሓሰበ ኣሃዛት ምእካብ ይረአ።",
    tableLabel: "ክፍሊት ምእካብ ብክፍሊ",
    grade: "ክፍሊ",
    invoices: "ደረሰኝታት",
    invoicedCol: "ዝተሓሰበ",
    collectedCol: "ዝተኣከበ",
    outstandingCol: "ዘይተከፈለ",
    rate: "ምጣኔ",
    gradeRateLabel: "ምጣኔ ምእካብ {grade}",
    total: "ጠቕላላ",
    unassigned: "ዘይተመደበ",
  },
}

interface GradeRow {
  grade: string
  invoices: number
  invoiced: number
  collected: number
  outstanding: number
  rate: number
}

/**
 * Fee collection by grade. Invoices are aggregated client-side over the most
 * recent page of records, and the page SAYS SO (plus warns when the page is
 * full) rather than presenting partial figures as institution-wide totals — an
 * exact report needs the GET /finance/analytics/collection aggregate endpoint.
 */
export default function FeeCollectionPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: invoices, isLoading: loadingInvoices } = useInvoices({ limit: LIMIT } as Record<string, unknown>)
  const { data: students, isLoading: loadingStudents } = useStudents({ limit: LIMIT } as Record<string, unknown>)

  const isLoading = loadingInvoices || loadingStudents
  const invoiceList = (invoices ?? []) as Invoice[]
  const studentList = (students ?? []) as Student[]
  const mayBeTruncated = invoiceList.length >= LIMIT || studentList.length >= LIMIT

  const { rows, totals } = useMemo(() => {
    const unassigned = t.unassigned
    const gradeByStudent = new Map<string, string>()
    for (const s of studentList) gradeByStudent.set(s.id, s.grade_name || unassigned)

    const map = new Map<string, GradeRow>()
    let invoiced = 0
    let collected = 0

    for (const inv of invoiceList) {
      const grade = (inv.student_id && gradeByStudent.get(inv.student_id)) || unassigned
      const total = toNumber(inv.total_amount ?? inv.amount)
      const paid = toNumber(inv.paid_amount)
      invoiced += total
      collected += paid

      const row = map.get(grade) ?? { grade, invoices: 0, invoiced: 0, collected: 0, outstanding: 0, rate: 0 }
      row.invoices += 1
      row.invoiced += total
      row.collected += paid
      map.set(grade, row)
    }

    const rows = [...map.values()]
      .map((r) => ({ ...r, outstanding: r.invoiced - r.collected, rate: r.invoiced > 0 ? (r.collected / r.invoiced) * 100 : 0 }))
      .sort((a, b) => b.invoiced - a.invoiced)

    return {
      rows,
      totals: {
        invoiced,
        collected,
        outstanding: invoiced - collected,
        rate: invoiced > 0 ? (collected / invoiced) * 100 : 0,
      },
    }
  }, [invoiceList, studentList, t])

  return (
    <div className="space-y-8">
      <FadeInUp>
        <PageHeader
          title={t.pageTitle}
          description={t.pageDesc}
        />
      </FadeInUp>

      <StaggerContainer>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <StaggerItem>
            <KPICard title={t.invoiced} value={isLoading ? "—" : formatCurrency(totals.invoiced)} icon={Coins} />
          </StaggerItem>
          <StaggerItem>
            <KPICard title={t.collected} value={isLoading ? "—" : formatCurrency(totals.collected)} icon={PiggyBank} iconColor="text-success" />
          </StaggerItem>
          <StaggerItem>
            <KPICard title={t.outstanding} value={isLoading ? "—" : formatCurrency(totals.outstanding)} icon={Wallet} iconColor="text-destructive" />
          </StaggerItem>
          <StaggerItem>
            <KPICard title={t.collectionRate} value={isLoading ? "—" : `${totals.rate.toFixed(1)}%`} icon={TrendingUp} />
          </StaggerItem>
        </div>
      </StaggerContainer>

      <FadeInUp delay={0.15}>
        <SectionHeader title={t.byGrade} description={t.asOf.replace("{date}", formatDualDate(new Date()))} />
      </FadeInUp>

      <FadeInUp delay={0.2}>
        <Card shadow="colored">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Coins className="h-4 w-4 text-primary" /> {t.collectionByGrade}
            </CardTitle>
            <CardDescription>
              {(invoiceList.length === 1 ? t.aggregatedOne : t.aggregatedMany).replace("{count}", String(invoiceList.length))}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {mayBeTruncated && (
              <div className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning/5 p-4">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
                <p className="text-xs text-muted-foreground">
                  {t.truncatedPrefix.replace("{limit}", String(LIMIT))}{" "}
                  <code>GET /finance/analytics/collection</code>{" "}
                  {t.truncatedSuffix}
                </p>
              </div>
            )}

            {isLoading ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-12 animate-pulse rounded-lg bg-muted/40" />
                ))}
              </div>
            ) : rows.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {t.noInvoices}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm" aria-label={t.tableLabel}>
                  <thead>
                    <tr className="border-b border-border/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <th scope="col" className="py-2 pr-4 font-medium">{t.grade}</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">{t.invoices}</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">{t.invoicedCol}</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">{t.collectedCol}</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">{t.outstandingCol}</th>
                      <th scope="col" className="py-2 text-right font-medium">{t.rate}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.grade} className="border-b border-border/30 last:border-0">
                        <td className="py-2.5 pr-4 font-medium">{r.grade}</td>
                        <td className="py-2.5 pr-4 text-right tabular-nums">{r.invoices}</td>
                        <td className="py-2.5 pr-4 text-right tabular-nums">{formatCurrency(r.invoiced)}</td>
                        <td className="py-2.5 pr-4 text-right tabular-nums text-success">{formatCurrency(r.collected)}</td>
                        <td className="py-2.5 pr-4 text-right tabular-nums text-destructive">{formatCurrency(r.outstanding)}</td>
                        <td className="py-2.5 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <div
                              className="h-2 w-16 overflow-hidden rounded-full bg-muted/40"
                              role="meter"
                              aria-valuenow={Math.round(r.rate)}
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-label={t.gradeRateLabel.replace("{grade}", r.grade)}
                            >
                              <div className="h-full rounded-full bg-success" style={{ width: `${Math.min(100, Math.max(0, r.rate))}%` }} />
              
                            </div>
                            <span className="w-12 tabular-nums">{r.rate.toFixed(1)}%</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-border/60 font-semibold">
                      <td className="py-2.5 pr-4">{t.total}</td>
                      <td className="py-2.5 pr-4 text-right tabular-nums">{invoiceList.length}</td>
                      <td className="py-2.5 pr-4 text-right tabular-nums">{formatCurrency(totals.invoiced)}</td>
                      <td className="py-2.5 pr-4 text-right tabular-nums text-success">{formatCurrency(totals.collected)}</td>
                      <td className="py-2.5 pr-4 text-right tabular-nums text-destructive">{formatCurrency(totals.outstanding)}</td>
                      <td className="py-2.5 text-right tabular-nums">{totals.rate.toFixed(1)}%</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </FadeInUp>
    </div>
  )
}
