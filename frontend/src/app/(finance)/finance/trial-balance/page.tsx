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
          title="Trial Balance"
          description="Debit and credit totals for every active account, computed from posted journal lines."
        />
      </FadeInUp>

      <StaggerContainer>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <StaggerItem>
            <KPICard title="Total Debit" value={isLoading ? "—" : formatCurrency(totalDebit)} icon={TrendingDown} />
          </StaggerItem>
          <StaggerItem>
            <KPICard title="Total Credit" value={isLoading ? "—" : formatCurrency(totalCredit)} icon={TrendingUp} iconColor="text-success" />
          </StaggerItem>
          <StaggerItem>
            <KPICard title="Accounts" value={isLoading ? "—" : rows.length} icon={BookOpen} />
          </StaggerItem>
          <StaggerItem>
            <KPICard
              title="Books"
              value={isLoading ? "—" : balanced ? "Balanced" : "Out of balance"}
              icon={Scale}
              iconColor={balanced ? "text-success" : "text-destructive"}
              trend={isLoading || balanced ? undefined : { value: formatCurrency(difference), positive: false }}
            />
          </StaggerItem>
        </div>
      </StaggerContainer>

      <FadeInUp delay={0.2}>
        <SectionHeader
          title="Accounts"
          description={
            isLoading
              ? "Loading ledger totals…"
              : `${filtered.length} of ${rows.length} account${rows.length !== 1 ? "s" : ""} shown`
          }
        />
      </FadeInUp>

      <FadeInUp delay={0.25}>
        <Card shadow="colored">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Scale className="h-4 w-4 text-primary" /> Account Balances
            </CardTitle>
            <CardDescription>Every row is a real account total from the ledger.</CardDescription>
            <div className="relative mt-2 max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by account name or number"
                aria-label="Filter accounts"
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
                No journal activity yet — this report fills in as entries are posted.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm" aria-label="Trial balance by account">
                  <thead>
                    <tr className="border-b border-border/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <th scope="col" className="py-2 pr-4 font-medium">Account</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">Debit</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">Credit</th>
                      <th scope="col" className="py-2 text-right font-medium">Balance</th>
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
                      <td className="py-2.5 pr-4">Totals</td>
                      <td className="py-2.5 pr-4 text-right tabular-nums">{formatCurrency(totalDebit)}</td>
                      <td className="py-2.5 pr-4 text-right tabular-nums">{formatCurrency(totalCredit)}</td>
                      <td className={`py-2.5 text-right tabular-nums ${balanced ? "text-success" : "text-destructive"}`}>
                        {balanced ? "Balanced" : formatCurrency(difference)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
                {filtered.length === 0 && (
                  <p className="py-4 text-center text-sm text-muted-foreground">No accounts match your filter.</p>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </FadeInUp>
    </div>
  )
}
