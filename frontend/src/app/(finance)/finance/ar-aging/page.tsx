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

const BUCKETS = [
  { key: "current", label: "Not yet due", tone: "bg-success" },
  { key: "1_30", label: "1–30 days overdue", tone: "bg-warning" },
  { key: "31_60", label: "31–60 days overdue", tone: "bg-warning" },
  { key: "61_90", label: "61–90 days overdue", tone: "bg-destructive" },
  { key: "90_plus", label: "90+ days overdue", tone: "bg-destructive" },
] as const

/**
 * Accounts-receivable aging straight from /invoices/aging. The endpoint reports
 * invoice COUNTS per bucket plus the total overdue amount — so this page shows
 * counts per bucket and never splits the overdue total into per-bucket amounts,
 * which the API does not provide.
 */
export default function ArAgingPage() {
  const { data, isLoading } = useInvoiceAging()

  const buckets = (data?.buckets ?? {}) as Record<string, number>
  const totalOverdue = toNumber(data?.total_overdue)

  const counts = useMemo(() => BUCKETS.map((b) => ({ ...b, count: buckets[b.key] ?? 0 })), [buckets])
  const overdueInvoices = counts.filter((c) => c.key !== "current").reduce((s, c) => s + c.count, 0)
  const totalInvoices = counts.reduce((s, c) => s + c.count, 0)
  const max = Math.max(1, ...counts.map((c) => c.count))

  return (
    <div className="space-y-8">
      <FadeInUp>
        <PageHeader
          title="Receivables Aging"
          description="Outstanding invoices by age bucket, as reported by the ledger."
        />
      </FadeInUp>

      <StaggerContainer>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <StaggerItem>
            <KPICard title="Total Overdue" value={isLoading ? "—" : formatCurrency(totalOverdue)} icon={Wallet} iconColor="text-destructive" />
          </StaggerItem>
          <StaggerItem>
            <KPICard title="Overdue Invoices" value={isLoading ? "—" : overdueInvoices} icon={FileWarning} />
          </StaggerItem>
          <StaggerItem>
            <KPICard title="Open Invoices" value={isLoading ? "—" : totalInvoices} icon={Clock} />
          </StaggerItem>
          <StaggerItem>
            <KPICard
              title="Oldest Bucket"
              value={isLoading ? "—" : `${counts[counts.length - 1].count}`}
              icon={AlertTriangle}
              iconColor={counts[counts.length - 1].count > 0 ? "text-destructive" : "text-success"}
            />
          </StaggerItem>
        </div>
      </StaggerContainer>

      <FadeInUp delay={0.2}>
        <SectionHeader title="Ageing Profile" description={`As of ${formatDualDate(new Date())}`} />
      </FadeInUp>

      <FadeInUp delay={0.25}>
        <Card shadow="colored">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Clock className="h-4 w-4 text-primary" /> Invoice Age Buckets
            </CardTitle>
            <CardDescription>
              Bucket sizes are invoice counts — the API does not break the overdue amount down per bucket.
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
                No outstanding invoices — nothing to age.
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
                      aria-label={`${b.label}: ${b.count} invoice(s)`}
                    >
                      <div
                        className={`h-full rounded-full ${b.tone} transition-all duration-700 ease-out`}
                        style={{ width: `${(b.count / max) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
                <div className="flex items-center justify-between border-t border-border/50 pt-3 text-sm">
                  <span className="font-semibold">Total overdue amount</span>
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
              Payables aging lives with procurement, alongside supplier statements.
            </p>
            <Link href="/finance/ap-aging" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              Open AP aging <ArrowRight className="h-4 w-4" />
            </Link>
          </CardContent>
        </Card>
      </FadeInUp>
    </div>
  )
}
