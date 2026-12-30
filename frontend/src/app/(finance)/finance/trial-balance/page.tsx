"use client"

import { useMemo, useState } from "react"
import { PageHeader } from "@/components/ui/page-header"
import { SectionHeader } from "@/components/ui/section-header"
import { KPICard } from "@/components/ui/kpi-card"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { useTrialBalance } from "@/hooks/queries"
import { Scale, TrendingDown, TrendingUp, Search, BookOpen } from "lucide-react"
import { FadeInUp, StaggerContainer, StaggerItem } from "@/components/3d/micro-animations"
import { formatCurrency, toNumber } from "@/lib/currency"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Trial Balance",
    description: "Debit and credit totals for every active account, computed from posted journal lines.",
    totalDebit: "Total Debit",
    totalCredit: "Total Credit",
    accounts: "Accounts",
    books: "Books",
    balanced: "Balanced",
    outOfBalance: "Out of balance",
    loadingTotals: "Loading ledger totals…",
    shownOne: "{shown} of {total} account shown",
    shownMany: "{shown} of {total} accounts shown",
    accountBalances: "Account Balances",
    ledgerNote: "Every row is a real account total from the ledger.",
    filterPlaceholder: "Filter by account name or number",
    filterAria: "Filter accounts",
    noActivity: "No journal activity yet — this report fills in as entries are posted.",
    tableAria: "Trial balance by account",
    account: "Account",
    debit: "Debit",
    credit: "Credit",
    balance: "Balance",
    totals: "Totals",
    noMatch: "No accounts match your filter.",
  },
  am: {
    title: "የሙከራ ሒሳብ ሚዛን",
    description: "ለእያንዳንዱ ንቁ ሒሳብ የዴቢት እና የክሬዲት ድምር፣ ከተመዘገቡ የጆርናል መስመሮች የተሰላ።",
    totalDebit: "ጠቅላላ ዴቢት",
    totalCredit: "ጠቅላላ ክሬዲት",
    accounts: "ሒሳቦች",
    books: "መዝገቦች",
    balanced: "ሚዛናዊ",
    outOfBalance: "ሚዛን ያልተመጣጠነ",
    loadingTotals: "የመዝገብ ድምሮች በመጫን ላይ…",
    shownOne: "ከ{total} ሒሳብ {shown} ታይቷል",
    shownMany: "ከ{total} ሒሳቦች {shown} ታይተዋል",
    accountBalances: "የሒሳብ ሚዛኖች",
    ledgerNote: "እያንዳንዱ ረድፍ ከመዝገቡ የመጣ እውነተኛ የሒሳብ ድምር ነው።",
    filterPlaceholder: "በሒሳብ ስም ወይም ቁጥር ማጣራት",
    filterAria: "ሒሳቦችን ማጣራት",
    noActivity: "እስካሁን የጆርናል እንቅስቃሴ የለም — ግቤቶች ሲመዘገቡ ይህ ሪፖርት ይሞላል።",
    tableAria: "በሒሳብ የሙከራ ሒሳብ ሚዛን",
    account: "ሒሳብ",
    debit: "ዴቢት",
    credit: "ክሬዲት",
    balance: "ሚዛን",
    totals: "ድምሮች",
    noMatch: "ከማጣሪያዎ ጋር የሚመሳሰል ሒሳብ የለም።",
  },
  om: {
    title: "Madaallii Herregaa",
    description: "Ida'ama dibeetii fi kireeditii herrega sochii qabu hundaaf, sarara joornalii galmaa'an irraa shallagame.",
    totalDebit: "Dibeetii Waliigalaa",
    totalCredit: "Kireeditii Waliigalaa",
    accounts: "Herregaawwan",
    books: "Galmeewwan",
    balanced: "Madaalawaa",
    outOfBalance: "Madaallii hin qabne",
    loadingTotals: "Ida'ama galmee fe'aa jira…",
    shownOne: "Herrega {total} keessaa {shown} agarsiisameera",
    shownMany: "Herregaawwan {total} keessaa {shown} agarsiisameera",
    accountBalances: "Madaallii Herregaa",
    ledgerNote: "Tarreen tokko tokko ida'ama herrega dhugaa galmee irraa dhufe dha.",
    filterPlaceholder: "Maqaa yookaan lakkoofsa herregaan filtr",
    filterAria: "Herregaawwan filtr godhi",
    noActivity: "Ammaaf sochiin joornalii hin jiru — galmeewwan yeroo galmaa'an gabaasni kun ni guutama.",
    tableAria: "Madaallii herregaa herregaan",
    account: "Herrega",
    debit: "Dibeetii",
    credit: "Kireeditii",
    balance: "Madaallii",
    totals: "Ida'ama",
    noMatch: "Filtarii keetiin herregawni wal simu hin jiru.",
  },
  ti: {
    title: "መጽናዕቲ ሚዛን",
    description: "ንኹሉ ንጡፍ ሒሳብ ዴቢትን ክሬዲትን ጠቅላላ ድምር፡ ካብ ዝተመዝገቡ መስመራት ጆርናል ዝተሓሰበ።",
    totalDebit: "ጠቅላላ ዴቢት",
    totalCredit: "ጠቅላላ ክሬዲት",
    accounts: "ሒሳባት",
    books: "መዝገባት",
    balanced: "ሚዛናዊ",
    outOfBalance: "ሚዛን ዘይተመጣጠነ",
    loadingTotals: "ጠቅላላ ድምር መዝገብ ይጽዕን ኣሎ…",
    shownOne: "{shown} ካብ {total} ሒሳብ ተራእዩ",
    shownMany: "{shown} ካብ {total} ሒሳባት ተራእዮም",
    accountBalances: "ሚዛን ሒሳባት",
    ledgerNote: "ነፍሲ ወከፍ ረድፊ ካብ መዝገብ ዝመጸ ናይ ሓቂ ጠቅላላ ሒሳብ እዩ።",
    filterPlaceholder: "ብስም ወይ ብቑጽሪ ሒሳብ ኣጻርይ",
    filterAria: "ሒሳባት ኣጻርይ",
    noActivity: "ክሳብ ሕጂ ናይ ጆርናል ንግደት የለን — ምዝገባታት ክመዝገቡ እንከለዉ እዚ ጸብጻብ ይመልኣ።",
    tableAria: "መጽናዕቲ ሚዛን ብሒሳብ",
    account: "ሒሳብ",
    debit: "ዴቢት",
    credit: "ክሬዲት",
    balance: "ሚዛን",
    totals: "ድምራት",
    noMatch: "ምስ ማጣሪያኻ ዝሰማማዕ ሒሳብ የለን።",
  },
}

interface TrialBalanceRow {
  account_id: string
  account_number?: string
  account_name: string
  total_debit: number
  total_credit: number
  balance: number
}

/**
 * Trial balance — per-account debit/credit totals computed by the backend from
 * posted journal lines (/finance/reports/trial-balance). No client-side
 * accounting: the page presents what the ledger reports and states plainly when
 * the books are out of balance instead of hiding the difference.
 */
export default function TrialBalancePage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data, isLoading } = useTrialBalance()
  const [search, setSearch] = useState("")

  const rows = useMemo(() => ((data?.rows ?? []) as TrialBalanceRow[]), [data])
  const totalDebit = toNumber(data?.total_debit)
  const totalCredit = toNumber(data?.total_credit)
  const difference = Math.abs(totalDebit - totalCredit)
  const balanced = difference < 0.01

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(
      (r) =>
        (r.account_name || "").toLowerCase().includes(q) ||
        (r.account_number || "").toLowerCase().includes(q),
    )
  }, [rows, search])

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
            <KPICard title={t.totalDebit} value={isLoading ? "—" : formatCurrency(totalDebit)} icon={TrendingDown} />
          </StaggerItem>
          <StaggerItem>
            <KPICard title={t.totalCredit} value={isLoading ? "—" : formatCurrency(totalCredit)} icon={TrendingUp} iconColor="text-success" />
          </StaggerItem>
          <StaggerItem>
            <KPICard title={t.accounts} value={isLoading ? "—" : rows.length} icon={BookOpen} />
          </StaggerItem>
          <StaggerItem>
            <KPICard
              title={t.books}
              value={isLoading ? "—" : balanced ? t.balanced : t.outOfBalance}
              icon={Scale}
              iconColor={balanced ? "text-success" : "text-destructive"}
              trend={isLoading || balanced ? undefined : { value: formatCurrency(difference), positive: false }}
            />
          </StaggerItem>
        </div>
      </StaggerContainer>

      <FadeInUp delay={0.2}>
        <SectionHeader
          title={t.accounts}
          description={
            isLoading
              ? t.loadingTotals
              : (rows.length !== 1 ? t.shownMany : t.shownOne)
                  .replace("{shown}", String(filtered.length))
                  .replace("{total}", String(rows.length))
          }
        />
      </FadeInUp>

      <FadeInUp delay={0.25}>
        <Card shadow="colored">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Scale className="h-4 w-4 text-primary" /> {t.accountBalances}
            </CardTitle>
            <CardDescription>{t.ledgerNote}</CardDescription>
            <div className="relative mt-2 max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.filterPlaceholder}
                aria-label={t.filterAria}
                className="h-9 w-full rounded-lg border border-border/60 bg-background pl-9 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              />
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-2">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-10 animate-pulse rounded-lg bg-muted/40" />
                ))}
              </div>
            ) : rows.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {t.noActivity}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm" aria-label={t.tableAria}>
                  <thead>
                    <tr className="border-b border-border/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <th scope="col" className="py-2 pr-4 font-medium">{t.account}</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">{t.debit}</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">{t.credit}</th>
                      <th scope="col" className="py-2 text-right font-medium">{t.balance}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((r) => (
                      <tr key={r.account_id} className="border-b border-border/30 last:border-0">
                        <td className="py-2.5 pr-4">
                          <span className="font-medium">{r.account_name}</span>
                          {r.account_number ? (
                            <span className="ml-2 text-xs text-muted-foreground">{r.account_number}</span>
                          ) : null}
                        </td>
                        <td className="py-2.5 pr-4 text-right tabular-nums">{formatCurrency(r.total_debit)}</td>
                        <td className="py-2.5 pr-4 text-right tabular-nums">{formatCurrency(r.total_credit)}</td>
                        <td className="py-2.5 text-right font-medium tabular-nums">{formatCurrency(r.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-border/60 font-semibold">
                      <td className="py-2.5 pr-4">{t.totals}</td>
                      <td className="py-2.5 pr-4 text-right tabular-nums">{formatCurrency(totalDebit)}</td>
                      <td className="py-2.5 pr-4 text-right tabular-nums">{formatCurrency(totalCredit)}</td>
                      <td className={`py-2.5 text-right tabular-nums ${balanced ? "text-success" : "text-destructive"}`}>
                        {balanced ? t.balanced : formatCurrency(difference)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
                {filtered.length === 0 && (
                  <p className="py-4 text-center text-sm text-muted-foreground">{t.noMatch}</p>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </FadeInUp>
    </div>
  )
}
