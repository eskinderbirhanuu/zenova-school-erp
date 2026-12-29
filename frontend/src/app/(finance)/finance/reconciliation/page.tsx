"use client"

/**
 * Fee reconciliation — a read-only health check that invoices, payments and the
 * journal agree with each other. Drill-down lives in Ledger/Journal pages.
 */

import { useQuery } from "@tanstack/react-query"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { PageHeader } from "@/components/ui/page-header"
import { StatusBadge } from "@/components/ui/status-badge"
import { EmptyState } from "@/components/ui/empty-state"
import { Skeleton } from "@/components/ui/skeleton"
import { formatCurrency } from "@/lib/currency"
import api from "@/services/api"
import { CheckCircle2, XCircle, Scale, ArrowRight } from "lucide-react"
import Link from "next/link"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Reconciliation",
    description: "Do invoices, payments and the journal tell the same story? Read-only check — drill down in Ledger for details.",
    loadError: "Could not load reconciliation",
    loadErrorDesc: "The reconciliation service returned an error. Try again, or check the System Health page.",
    reconciled: "Books are reconciled",
    reconciledDesc: "Invoice allocations, linked payments and journal cash all agree.",
    oneMismatch: "{count} mismatch found",
    manyMismatches: "{count} mismatches found",
    mismatchesDesc: "Details below — investigate before posting corrections.",
    billing: "Billing",
    billingDesc: "Invoices issued to families",
    billedAll: "Billed (all invoices)",
    allocated: "Allocated (sum of paid_amount)",
    outstanding: "Outstanding",
    payments: "Payments",
    paymentsDesc: "Money actually received",
    totalCollected: "Total collected",
    linkedInvoice: "Linked to an invoice",
    unlinked: "Unlinked (wallets, misc.)",
    cashBooked: "Cash booked in journal",
    cashBookedHint: "Dr side of payment entries",
    journalIntegrity: "Journal integrity",
    journalDesc: "Every entry must balance",
    totalDebits: "Total debits",
    totalCredits: "Total credits",
    debitsEqual: "Debits equal credits",
    unbalanced: "Unbalanced entries detected",
    openJournal: "Open journal",
    issues: "Issues",
    issuesDesc: "Each mismatch with its exact difference",
  },
  am: {
    title: "ማስታረቅ",
    description: "ደረሰኝ ጥያቄዎች፣ ክፍያዎች እና መዝገቡ አንድ ዓይነት ታሪክ ይናገራሉ? በንባብ ብቻ የሚደረግ ፍተሻ — ዝርዝሩን በመዝገብ ውስጥ ይመልከቱ።",
    loadError: "ማስታረቁን መጫን አልተሳካም",
    loadErrorDesc: "የማስታረቅ አገልግሎቱ ስህተት መልሷል። እንደገና ይሞክሩ ወይም የስርዓት ጤና ገጹን ያረጋግጡ።",
    reconciled: "መዝገቦቹ ተስተካክለዋል",
    reconciledDesc: "የደረሰኝ ጥያቄ ምድቦች፣ የተገናኙ ክፍያዎች እና የመዝገብ ገንዘብ ሁሉም ይስማማሉ።",
    oneMismatch: "{count} አለመጣጣም ተገኝቷል",
    manyMismatches: "{count} አለመጣጣሞች ተገኝተዋል",
    mismatchesDesc: "ዝርዝሩ ከታች ነው — እርማት ከመመዝገብ በፊት መርምሩ።",
    billing: "ሂሳብ አወሳሰን",
    billingDesc: "ለቤተሰቦች የተሰጡ ደረሰኝ ጥያቄዎች",
    billedAll: "የተሰላ ሂሳብ (ሁሉም ደረሰኝ ጥያቄዎች)",
    allocated: "የተመደበ (የpaid_amount ድምር)",
    outstanding: "ያልተከፈለ",
    payments: "ክፍያዎች",
    paymentsDesc: "በትክክል የተቀበልነው ገንዘብ",
    totalCollected: "ጠቅላላ የተሰበሰበ",
    linkedInvoice: "ከደረሰኝ ጥያቄ ጋር የተገናኘ",
    unlinked: "ያልተገናኘ (ቦርሳዎች፣ ሌሎች)",
    cashBooked: "በመዝገብ የተመዘገበ ገንዘብ",
    cashBookedHint: "የክፍያ ግቤቶች ዴቢት ጎን",
    journalIntegrity: "የመዝገብ ትክክለኛነት",
    journalDesc: "እያንዳንዱ ግቤት ሚዛናዊ መሆን አለበት",
    totalDebits: "ጠቅላላ ዴቢቶች",
    totalCredits: "ጠቅላላ ክሬዲቶች",
    debitsEqual: "ዴቢቶች ከክሬዲቶች ጋር እኩል ናቸው",
    unbalanced: "ሚዛናዊ ያልሆኑ ግቤቶች ተገኝተዋል",
    openJournal: "መዝገቡን ክፈት",
    issues: "ችግሮች",
    issuesDesc: "እያንዳንዱ አለመጣጣም እና ትክክለኛ ልዩነቱ",
  },
  om: {
    title: "Walsimannaa",
    description: "Nagaheen gaafannoo, kaffaltiin fi galmeen seenaa tokko dubbisuu? Sakattaa dubbisaa qofa — bal'ina isaa galmee keessatti ilaali.",
    loadError: "Walsimannaa fe'uu hin dandeenye",
    loadErrorDesc: "Tajaajilli walsimannaa dogoggora deebiseera. Irra deebi'ii yaali, yookaan fuula Fayyaa Sirnaa ilaali.",
    reconciled: "Galmeen wal simateera",
    reconciledDesc: "Ramaddiin nagahee gaafannoo, kaffaltiin wal hidhate fi maallaqni galmee hundi wal irratti walii galu.",
    oneMismatch: "Walitti dhufeenya tokko hin taane ({count})",
    manyMismatches: "{count} walitti dhufeenya hin taane argamte",
    mismatchesDesc: "Bal'inni gadii jira — sirreeffama galmeessuu dura qorachuu.",
    billing: "Herrega",
    billingDesc: "Nagaheewwan gaafannoo maatiiwwaniif kennaman",
    billedAll: "Kan herrega'e (nagaheewwan gaafannoo hunda)",
    allocated: "Kan ramadame (waliwali paid_amount)",
    outstanding: "Kan hin kaffalamne",
    payments: "Kaffaltii",
    paymentsDesc: "Maallaqa dhugumaan fudhatame",
    totalCollected: "Waliigala walitti qabame",
    linkedInvoice: "Nagahee gaafannoo waliin hidhate",
    unlinked: "Hin hidhatne (boorsaa, kan biraa)",
    cashBooked: "Maallaqa galmee keessa galmeeffame",
    cashBookedHint: "Gara debito galmeewwan kaffaltii",
    journalIntegrity: "Sirnaan galmee",
    journalDesc: "Galmeen hundi wal madaaluu qaba",
    totalDebits: "Waliigala debito",
    totalCredits: "Waliigala kredito",
    debitsEqual: "Debiton kredito waliin wal qixa",
    unbalanced: "Galmeewwan wal hin madaalle argamaniiru",
    openJournal: "Galmee bani",
    issues: "Rakkoo",
    issuesDesc: "Walitti dhufeenya hin taane tokko tokkoo fi garaagarumsa isaa sirrii",
  },
  ti: {
    title: "ምስማማዕ",
    description: "ደረሰኝ ክፍሊት፣ ክፍሊታትን መዝገብን ተመሳሳሊ ዛንታ ይዛረቡ ዶ? ንንባብ ጥራይ ዝኾነ መመርመሪ — ዝርዝሩ ኣብ መዝገብ ርአ።",
    loadError: "ምስማማዕ ክጽዓን ኣይተኻእለን",
    loadErrorDesc: "ኣገልግሎት ምስማማዕ ጌጋ መሊሱ። እንደገና ፈትን፣ ወይ ናይ ስርዓት ጥዕና ገጽ ተመልከት።",
    reconciled: "መዝገባት ተስማሚዖም ኣለዉ",
    reconciledDesc: "ምምዳብ ደረሰኝ፣ ዝተኣሳሰሩ ክፍሊታትን ናይ መዝገብ ገንዘብን ኩሎም ይስማማዑ።",
    oneMismatch: "{count} ዘይምስማማዕ ተረኺቡ",
    manyMismatches: "{count} ዘይምስማማዕታት ተረኺቦም",
    mismatchesDesc: "ዝርዝሩ ኣብ ታሕቲ ኣሎ — እርማት ቕድሚ ምመዝጋብ መርምር።",
    billing: "ሒሳብ ደረሰኝ",
    billingDesc: "ንስድራቤታት ዝቐረቡ ደረሰኝታት",
    billedAll: "ዝተሓሰበ (ኩሎም ደረሰኝታት)",
    allocated: "ዝተመደበ (ድምር paid_amount)",
    outstanding: "ዘይተከፈለ",
    payments: "ክፍሊታት",
    paymentsDesc: "ብሓቂ ዝተቐበልናዮ ገንዘብ",
    totalCollected: "ጠቕላላ ዝተኣከበ",
    linkedInvoice: "ምስ ደረሰኝ ዝተኣሳሰረ",
    unlinked: "ዘይተኣሳሰረ (ቦርሳታት፣ ካልእ)",
    cashBooked: "ኣብ መዝገብ ዝተመዝገበ ገንዘብ",
    cashBookedHint: "ዴቢት ሸነኽ ኣታዊታት ክፍሊት",
    journalIntegrity: "ትኽክለኝነት መዝገብ",
    journalDesc: "ነፍሲ ወከፍ ኣታዊ ሚዛናዊ ክኸውን ኣለዎ",
    totalDebits: "ጠቕላላ ዴቢታት",
    totalCredits: "ጠቕላላ ክሬዲታት",
    debitsEqual: "ዴቢታት ምስ ክሬዲታት ተመሳሳሊ እዮም",
    unbalanced: "ዘይሚዛናዊ ኣታዊታት ተረኺቦም",
    openJournal: "ጆርናል ክፈት",
    issues: "ጉዳያት",
    issuesDesc: "ነፍሲ ወከፍ ዘይምስማማዕን ትኽክለኛ ፍልልዩን",
  },
}

interface Reconciliation {
  billed: number
  allocated: number
  collected_total: number
  collected_with_invoice: number
  collected_without_invoice: number
  cash_booked: number
  journal: { total_debit: number; total_credit: number; balanced: boolean }
  invoice_status_counts: Record<string, number>
  unallocated: number
  issues: { code: string; detail: string; difference: number }[]
  is_reconciled: boolean
}

function Row({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <div>
        <p className="text-sm">{label}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <p className="font-mono text-sm font-semibold tabular-nums">{value}</p>
    </div>
  )
}

export default function ReconciliationPage() {
  const { data, isLoading, error } = useQuery<Reconciliation>({
    queryKey: ["finance", "reconciliation"],
    queryFn: async () => {
      const res = await api.get("/finance/reconciliation")
      return res.data
    },
  })
  const [lang] = useLang()
  const t = pick(COPY, lang)

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.title}
        description={t.description}
      />

      {isLoading && (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      )}

      {error && (
        <EmptyState
          variant="error"
          title={t.loadError}
          description={t.loadErrorDesc}
        />
      )}

      {data && (
        <>
          <Card>
            <CardContent className="flex items-center gap-4 p-6">
              {data.is_reconciled ? (
                <>
                  <CheckCircle2 className="h-10 w-10 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <p className="text-lg font-semibold">{t.reconciled}</p>
                    <p className="text-sm text-muted-foreground">
                      {t.reconciledDesc}
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <XCircle className="h-10 w-10 text-red-600 dark:text-red-400" />
                  <div>
                    <p className="text-lg font-semibold">{(data.issues.length > 1 ? t.manyMismatches : t.oneMismatch).replace("{count}", String(data.issues.length))}</p>
                    <p className="text-sm text-muted-foreground">
                      {t.mismatchesDesc}
                    </p>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Scale className="h-5 w-5" /> {t.billing}</CardTitle>
                <CardDescription>{t.billingDesc}</CardDescription>
              </CardHeader>
              <CardContent className="divide-y">
                <Row label={t.billedAll} value={formatCurrency(data.billed)} />
                <Row label={t.allocated} value={formatCurrency(data.allocated)} />
                <Row label={t.outstanding} value={formatCurrency(data.unallocated)} />
                <div className="flex flex-wrap gap-1.5 pt-3">
                  {Object.entries(data.invoice_status_counts).map(([s, n]) => (
                    <span key={s} className="inline-flex items-center gap-1">
                      <StatusBadge status={s} />
                      <span className="text-xs text-muted-foreground tabular-nums">×{n}</span>
                    </span>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t.payments}</CardTitle>
                <CardDescription>{t.paymentsDesc}</CardDescription>
              </CardHeader>
              <CardContent className="divide-y">
                <Row label={t.totalCollected} value={formatCurrency(data.collected_total)} />
                <Row label={t.linkedInvoice} value={formatCurrency(data.collected_with_invoice)} />
                <Row label={t.unlinked} value={formatCurrency(data.collected_without_invoice)} />
                <Row label={t.cashBooked} value={formatCurrency(data.cash_booked)} hint={t.cashBookedHint} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t.journalIntegrity}</CardTitle>
                <CardDescription>{t.journalDesc}</CardDescription>
              </CardHeader>
              <CardContent className="divide-y">
                <Row label={t.totalDebits} value={formatCurrency(data.journal.total_debit)} />
                <Row label={t.totalCredits} value={formatCurrency(data.journal.total_credit)} />
                <div className="pt-3">
                  <StatusBadge status={data.journal.balanced ? "completed" : "error"} />
                  <span className="ml-2 text-xs text-muted-foreground">
                    {data.journal.balanced ? t.debitsEqual : t.unbalanced}
                  </span>
                </div>
                <div className="pt-3">
                  <Link href="/finance/journal" className="text-xs text-primary hover:underline inline-flex items-center gap-1">
                    {t.openJournal} <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </CardContent>
            </Card>
          </div>

          {data.issues.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>{t.issues}</CardTitle>
                <CardDescription>{t.issuesDesc}</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="space-y-3">
                  {data.issues.map((issue) => (
                    <li key={issue.code} className="rounded-lg border p-3">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-medium">{issue.detail}</p>
                        <span className="font-mono text-sm font-semibold text-red-700 dark:text-red-400 tabular-nums">
                          {formatCurrency(issue.difference)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground font-mono">{issue.code}</p>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  )
}
