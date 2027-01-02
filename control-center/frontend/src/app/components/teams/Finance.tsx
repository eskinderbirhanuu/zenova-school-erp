"use client"

import { useMemo, useState, type FormEvent } from "react"
import { Download, FileText, Plus, Receipt, Save, Wallet } from "lucide-react"
import { useT } from "@/lib/i18n"
import { useApi, useMutate } from "@/lib/session"
import { download } from "@/lib/api"
import { formatDate, formatMonth } from "@/lib/format"
import { useToast } from "@/app/components/Toast"
import { Badge, Banner, Button, Card, CardHeader, DetailRow, EmptyState, Field, Input, Modal, Select, StatCard, Tabs, Textarea, formatApiDetail, type Tone } from "@/app/components/ui"
import { ChartCard, Donut, GroupedBars, HBars, TrendArea } from "@/app/components/charts"
import { DataTable } from "@/app/components/DataTable"
import { TeamWorkspace, compact, money, pct } from "./common"

const STATUS_TONES: Record<string, Tone> = { draft: "neutral", sent: "info", partial: "warning", paid: "success", overdue: "danger", void: "neutral" }
const METHODS = ["bank", "telebirr", "cbe", "cash", "other"] as const

export function FinanceTeam() {
  const t = useT()
  const toast = useToast()
  const [tab, setTab] = useState("overview")
  const overview = useApi<any>("/workspace/finance/overview")
  const invoices = useApi<{ items: any[] }>("/workspace/finance/invoices")
  const expenses = useApi<any>("/workspace/finance/expenses")
  const reports = useApi<any>("/workspace/finance/reports")
  const taxSummary = useApi<any>("/workspace/finance/tax-summary")
  const taxSettings = useApi<any>("/workspace/finance/tax-settings")
  const schools = useApi<{ items: any[] }>("/workspace/finance/schools")
  const { pending, run } = useMutate()

  const [invOpen, setInvOpen] = useState(false)
  const [activeInv, setActiveInv] = useState<any | null>(null)
  const [expOpen, setExpOpen] = useState(false)
  const [payFor, setPayFor] = useState<any | null>(null)

  const o = overview.data
  const k = o?.kpis || {}
  const rows: any[] = invoices.data?.items || []

  function reloadAll() {
    overview.reload()
    invoices.reload()
    expenses.reload()
    reports.reload()
    taxSummary.reload()
  }

  function methodLabel(m: string): string {
    return t(`fin.method${m.charAt(0).toUpperCase()}${m.slice(1)}`) || m
  }

  function catLabel(c: string): string {
    const map: Record<string, string> = { hosting: "Hosting", salaries: "Salaries", hardware: "Hardware", marketing: "Marketing", licences_software: "Licences", travel: "Travel", other: "Other" }
    return t(`fin.cat${map[c] || "Other"}`) || c
  }

  const aging = (o?.aging || []).map((a: any) => ({ bucket: a.bucket, amount: a.amount }))

  return (
    <TeamWorkspace teamKey="finance">
      <Tabs
        className="mb-5"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "overview", label: t("fin.tabOverview") },
          { id: "invoices", label: t("fin.tabInvoices"), count: rows.length },
          { id: "payments", label: t("fin.tabPayments") },
          { id: "expenses", label: t("fin.tabExpenses"), count: expenses.data?.items?.length },
          { id: "taxes", label: t("fin.tabTaxes") },
          { id: "reports", label: t("fin.tabReports") },
          { id: "settings", label: t("fin.tabSettings") },
        ]}
      />

      {tab === "overview" ? (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label={t("fin.kpiBilled")} value={compact(k.billed)} icon={FileText} loading={overview.loading} tone="brand" />
            <StatCard label={t("fin.kpiCollected")} value={compact(k.collected)} icon={Wallet} loading={overview.loading} tone="success" hint={`${t("fin.kpiCollectionRate")}: ${pct(k.collection_rate)}`} />
            <StatCard label={t("fin.kpiOutstanding")} value={compact(k.outstanding)} icon={Receipt} loading={overview.loading} tone="warning" hint={`${t("fin.kpiOverdue")}: ${k.overdue_count ?? 0}`} />
            <StatCard label={t("fin.kpiNetProfit")} value={compact(k.net_profit)} loading={overview.loading} tone={Number(k.net_profit) >= 0 ? "success" : "danger"} />
            <StatCard label={t("fin.kpiExpenses")} value={compact(k.expenses)} loading={overview.loading} />
            <StatCard label={t("fin.kpiMrr")} value={compact(k.mrr_estimate)} loading={overview.loading} tone="gold" />
            <StatCard label={t("dash.kpi.overdue")} value={compact(k.overdue_amount)} loading={overview.loading} tone={Number(k.overdue_amount) > 0 ? "danger" : "neutral"} />
            <StatCard label={t("fin.tabInvoices")} value={k.invoice_count ?? "—"} loading={overview.loading} />
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <ChartCard title={t("fin.chartCashflow")} className="lg:col-span-2">
              <GroupedBars
                data={(o?.cashflow || []).map((c: any) => ({ month: formatMonth(c.month), inflow: c.inflow, outflow: c.outflow }))}
                xKey="month"
                series={[
                  { key: "inflow", name: t("fin.kpiCollected"), color: "#0e9384" },
                  { key: "outflow", name: t("fin.kpiExpenses"), color: "#d92d20" },
                ]}
                height={250}
              />
            </ChartCard>
            <ChartCard title={t("fin.chartAging")}>
              <HBars items={aging.map((a: any) => ({ label: `${a.bucket}`, value: a.amount }))} format={(n) => compact(n)} />
            </ChartCard>
            <ChartCard title={t("fin.chartRevenueBySchool")} className="lg:col-span-2">
              <HBars items={(o?.revenue_by_school || []).slice(0, 8).map((r: any) => ({ label: r.school, value: r.billed, hint: `${t("fin.kpiCollected")}: ${money(r.collected)} · ${t("fin.invBalance")}: ${money(r.balance)}` }))} format={(n) => compact(n)} />
            </ChartCard>
            <Card>
              <CardHeader title={t("fin.topDebtors")} />
              {(o?.top_debtors || []).length === 0 ? (
                <EmptyState title={t("common.empty")} />
              ) : (
                <ul className="divide-y divide-line">
                  {(o?.top_debtors || []).slice(0, 6).map((d: any, i: number) => (
                    <li key={i} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink">{d.school}</p>
                        <p className="text-xs text-subtle">{d.invoices} · {d.oldest_due ? formatDate(d.oldest_due) : "—"}</p>
                      </div>
                      <span className="tabular shrink-0 text-warning-700">{money(d.balance)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title={t("fin.recentPayments")} />
              {(o?.recent_payments || []).length === 0 ? (
                <EmptyState title={t("fin.emptyPayments")} />
              ) : (
                <ul className="divide-y divide-line">
                  {(o?.recent_payments || []).slice(0, 8).map((p: any) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink">{p.school}</p>
                        <p className="text-xs text-subtle">{methodLabel(p.method)} · {formatDate(p.paid_at)}</p>
                      </div>
                      <span className="tabular shrink-0 text-success-700">{money(p.amount)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card>
              <CardHeader
                title={t("fin.recentInvoices")}
                action={
                  <Button variant="secondary" size="sm" onClick={() => setTab("invoices")}>
                    {t("common.viewAll")}
                  </Button>
                }
              />
              {rows.length === 0 ? (
                <EmptyState title={t("fin.emptyInvoices")} />
              ) : (
                <ul className="divide-y divide-line">
                  {rows.slice(0, 8).map((inv) => (
                    <li key={inv.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                      <button type="button" className="min-w-0 text-left" onClick={() => setActiveInv(inv)}>
                        <p className="truncate font-medium text-brand-700 hover:underline dark:text-brand-300">{inv.number} · {inv.school}</p>
                        <p className="text-xs text-subtle">{formatDate(inv.due_at)}</p>
                      </button>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="tabular text-xs">{money(inv.amount)}</span>
                        <Badge tone={STATUS_TONES[inv.status] || "neutral"}>{t(`fin.status.${inv.status}`)}</Badge>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      ) : null}

      {tab === "invoices" ? (
        <DataTable
          rows={rows}
          rowKey={(r) => r.id}
          loading={invoices.loading}
          error={invoices.error}
          onRetry={invoices.reload}
          searchable={(r) => `${r.number} ${r.school} ${r.status}`}
          pageSize={12}
          emptyTitle={t("fin.emptyInvoices")}
          emptyAction={
            <Button size="sm" icon={Plus} onClick={() => setInvOpen(true)}>
              {t("fin.invNew")}
            </Button>
          }
          toolbar={
            <Button size="sm" icon={Plus} onClick={() => setInvOpen(true)}>
              {t("fin.invNew")}
            </Button>
          }
          onRowClick={(r) => setActiveInv(r)}
          mobileTitle={(r) => `${r.number} · ${r.school}`}
          columns={[
            { key: "number", header: t("fin.invNumber"), render: (r) => <span className="font-mono text-xs font-semibold">{r.number}</span>, sortValue: (r) => r.number },
            { key: "school", header: t("fin.invSchool"), render: (r) => r.school, sortValue: (r) => r.school },
            { key: "issued", header: t("fin.invIssued"), render: (r) => <span className="tabular text-xs">{formatDate(r.issued_at)}</span>, sortValue: (r) => r.issued_at || "" },
            { key: "due", header: t("fin.invDue"), render: (r) => <span className="tabular text-xs">{formatDate(r.due_at)}</span>, sortValue: (r) => r.due_at || "" },
            { key: "status", header: t("fin.invStatus"), render: (r) => <Badge tone={STATUS_TONES[r.status] || "neutral"} dot>{t(`fin.status.${r.status}`)}</Badge>, sortValue: (r) => r.status },
            { key: "total", header: t("fin.invTotal"), align: "right", render: (r) => <span className="tabular">{money(r.amount)}</span>, sortValue: (r) => r.amount },
            { key: "balance", header: t("fin.invBalance"), align: "right", render: (r) => <span className="tabular">{money(r.balance)}</span>, sortValue: (r) => r.balance },
          ]}
        />
      ) : null}

      {tab === "payments" ? (
        <Card>
          <CardHeader title={t("fin.tabPayments")} action={<Button variant="secondary" size="sm" icon={Download} onClick={() => download("/workspace/finance/export?kind=invoices", "invoices.csv")}>{t("common.export")}</Button>} />
          {(o?.recent_payments || []).length === 0 ? (
            <EmptyState title={t("fin.emptyPayments")} />
          ) : (
            <div className="table-wrap m-4">
              <table className="w-full">
                <thead>
                  <tr>
                    <th className="th">{t("common.date")}</th>
                    <th className="th">{t("fin.invSchool")}</th>
                    <th className="th">{t("fin.payMethod")}</th>
                    <th className="th">{t("fin.payReference")}</th>
                    <th className="th text-right">{t("fin.payAmount")}</th>
                  </tr>
                </thead>
                <tbody>
                  {(o?.recent_payments || []).map((p: any) => (
                    <tr key={p.id}>
                      <td className="td text-xs">{formatDate(p.paid_at)}</td>
                      <td className="td">{p.school}</td>
                      <td className="td">{methodLabel(p.method)}</td>
                      <td className="td font-mono text-xs">{p.reference || "—"}</td>
                      <td className="td tabular text-right font-medium">{money(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : null}

      {tab === "expenses" ? (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-3">
            <ChartCard title={t("fin.reportByCategory")} className="lg:col-span-2">
              <HBars items={(expenses.data?.by_category || []).map((c: any) => ({ label: catLabel(c.category), value: c.amount }))} format={(n) => compact(n)} />
            </ChartCard>
            <ChartCard title={t("fin.tabExpenses")}>
              <Donut data={(expenses.data?.by_category || []).map((c: any) => ({ name: catLabel(c.category), value: Number(c.amount) || 0 }))} />
            </ChartCard>
          </div>
          <DataTable
            rows={expenses.data?.items || []}
            rowKey={(r: any) => r.id}
            loading={expenses.loading}
            error={expenses.error}
            onRetry={expenses.reload}
            searchable={(r: any) => `${r.vendor} ${r.description} ${r.category} ${r.reference}`}
            pageSize={12}
            emptyTitle={t("fin.emptyExpenses")}
            toolbar={
              <Button size="sm" icon={Plus} onClick={() => setExpOpen(true)}>
                {t("fin.expNew")}
              </Button>
            }
            columns={[
              { key: "date", header: t("fin.expDate"), render: (r: any) => <span className="tabular text-xs">{formatDate(r.spent_at)}</span>, sortValue: (r: any) => r.spent_at || "" },
              { key: "category", header: t("fin.expCategory"), render: (r: any) => <Badge tone="neutral">{catLabel(r.category)}</Badge>, sortValue: (r: any) => r.category },
              {
                key: "desc",
                header: t("fin.expDescription"),
                render: (r: any) => (
                  <div>
                    <p className="text-ink">{r.description}</p>
                    <p className="text-xs text-subtle">{[r.vendor, r.reference].filter(Boolean).join(" · ") || "—"}</p>
                  </div>
                ),
                sortValue: (r: any) => r.description,
              },
              { key: "amount", header: t("fin.expAmount"), align: "right", render: (r: any) => <span className="tabular">{money(r.amount)}</span>, sortValue: (r: any) => r.amount },
              { key: "tax", header: t("fin.expTax"), align: "right", render: (r: any) => <span className="tabular">{money(r.tax_amount)}</span> },
            ]}
          />
        </div>
      ) : null}

      {tab === "taxes" ? (
        taxSummary.data ? (
          <div className="space-y-6">
            <Banner tone="info">{t("fin.taxNote")}</Banner>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label={t("fin.taxOutputVat")} value={compact(taxSummary.data.output_vat)} tone="brand" />
              <StatCard label={t("fin.taxInputVat")} value={compact(taxSummary.data.input_vat)} />
              <StatCard label={t("fin.taxVatDue")} value={compact(taxSummary.data.vat_due)} tone="warning" />
              <StatCard label={t("fin.taxWithholdEst")} value={compact(taxSummary.data.withholding_estimate)} />
              <StatCard label={t("fin.taxRevenueNet")} value={compact(taxSummary.data.revenue_net)} />
              <StatCard label={t("fin.taxExpensesNet")} value={compact(taxSummary.data.expenses_net)} />
              <StatCard label={t("fin.taxTaxableProfit")} value={compact(taxSummary.data.taxable_profit)} />
              <StatCard label={t("fin.taxIncomeEst")} value={compact(taxSummary.data.income_tax_estimate)} tone="danger" hint={`${t("fin.reportProfitAfterTax")}: ${compact(taxSummary.data.profit_after_tax)}`} />
            </div>
            <Card className="max-w-xl">
              <CardHeader title={`${t("fin.tabTaxes")} — ${taxSummary.data.year}`} subtitle={`${t("fin.invNumber")}: ${taxSummary.data.invoices} · ${t("fin.kpiCollectionRate")}: ${pct(taxSummary.data.collection_rate)}`} />
              <dl className="px-5 py-2">
                <DetailRow label={t("fin.taxVatRate")}>{pct(taxSummary.data.rates?.vat_rate)}</DetailRow>
                <DetailRow label={t("fin.taxWithholding")}>{pct(taxSummary.data.rates?.withholding_rate)}</DetailRow>
                <DetailRow label={t("fin.taxIncome")}>{pct(taxSummary.data.rates?.income_tax_rate)}</DetailRow>
                <DetailRow label={t("fin.kpiBilled")}>{money(taxSummary.data.billed)}</DetailRow>
                <DetailRow label={t("fin.kpiCollected")}>{money(taxSummary.data.collected)}</DetailRow>
              </dl>
            </Card>
          </div>
        ) : (
          <div className="skeleton h-48 w-full" />
        )
      ) : null}

      {tab === "reports" ? (
        reports.data ? (
          <div className="space-y-6">
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" icon={Download} onClick={() => download("/workspace/finance/export?kind=invoices", "invoices.csv")}>
                {t("fin.reportExportInvoices")}
              </Button>
              <Button variant="secondary" icon={Download} onClick={() => download("/workspace/finance/export?kind=expenses", "expenses.csv")}>
                {t("fin.reportExportExpenses")}
              </Button>
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader title={t("fin.reportPnl")} />
                <dl className="px-5 py-2">
                  <DetailRow label={t("fin.kpiBilled")}>{money(reports.data.pnl?.revenue_gross)}</DetailRow>
                  <DetailRow label={t("fin.taxRevenueNet")}>{money(reports.data.pnl?.revenue_net)}</DetailRow>
                  <DetailRow label={t("fin.taxExpensesNet")}>{money(reports.data.pnl?.expenses_net)}</DetailRow>
                  <DetailRow label={t("fin.kpiNetProfit")}>{money(reports.data.pnl?.net_profit)}</DetailRow>
                  <DetailRow label={t("fin.taxIncomeEst")}>{money(reports.data.pnl?.income_tax_estimate)}</DetailRow>
                  <DetailRow label={t("fin.reportProfitAfterTax")}>{money(reports.data.pnl?.profit_after_tax)}</DetailRow>
                  <DetailRow label={t("fin.reportMargin")}>{pct(reports.data.pnl?.margin_pct)}</DetailRow>
                </dl>
              </Card>
              <ChartCard title={t("fin.reportMonthly")}>
                <TrendArea
                  data={(reports.data.monthly || []).map((m: any) => ({ month: formatMonth(m.month), revenue: m.revenue, expenses: m.expenses }))}
                  xKey="month"
                  series={[
                    { key: "revenue", name: t("fin.kpiBilled") },
                    { key: "expenses", name: t("fin.kpiExpenses"), color: "#d92d20" },
                  ]}
                  height={260}
                />
              </ChartCard>
              <Card>
                <CardHeader title={t("fin.reportByPlan")} />
                <div className="p-5">
                  <HBars items={(reports.data.revenue_by_plan || []).map((p: any) => ({ label: p.plan, value: p.amount }))} format={(n) => compact(n)} />
                </div>
              </Card>
              <Card>
                <CardHeader title={t("fin.reportByCategory")} />
                <div className="p-5">
                  <HBars items={(reports.data.expense_by_category || []).map((p: any) => ({ label: catLabel(p.category), value: p.amount }))} format={(n) => compact(n)} />
                </div>
              </Card>
            </div>
          </div>
        ) : (
          <div className="skeleton h-48 w-full" />
        )
      ) : null}

      {tab === "settings" ? (
        taxSettings.data ? (
          <TaxSettingsForm
            key={taxSettings.data.updated_at || "tax"}
            initial={taxSettings.data}
            onSaved={() => {
              taxSettings.reload()
              taxSummary.reload()
              overview.reload()
            }}
          />
        ) : (
          <div className="skeleton h-48 w-full" />
        )
      ) : null}

      <NewInvoiceModal
        open={invOpen}
        onClose={() => setInvOpen(false)}
        schools={schools.data?.items || []}
        defaultVat={o?.tax?.vat_rate ?? 15}
        onDone={() => {
          setInvOpen(false)
          toast.success(t("fin.invoiceCreated"))
          reloadAll()
        }}
      />

      <NewExpenseModal
        open={expOpen}
        onClose={() => setExpOpen(false)}
        categories={expenses.data?.categories || ["hosting", "salaries", "hardware", "marketing", "licences_software", "travel", "other"]}
        onDone={() => {
          setExpOpen(false)
          toast.success(t("fin.expenseCreated"))
          reloadAll()
        }}
      />

      {/* Invoice detail drawer */}
      <Modal open={!!activeInv} onClose={() => setActiveInv(null)} title={activeInv ? `${t("fin.invDetail")} ${activeInv.number}` : ""} variant="drawer" size="lg">
        {activeInv ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-ink">{activeInv.school}</p>
                <p className="text-xs text-muted">{formatDate(activeInv.issued_at)} → {formatDate(activeInv.due_at)}</p>
              </div>
              <Badge tone={STATUS_TONES[activeInv.status] || "neutral"} dot>{t(`fin.status.${activeInv.status}`)}</Badge>
            </div>

            <div className="table-wrap">
              <table className="w-full">
                <thead>
                  <tr>
                    <th className="th">{t("fin.invDescription")}</th>
                    <th className="th">{t("fin.invKind")}</th>
                    <th className="th text-right">{t("fin.invQty")}</th>
                    <th className="th text-right">{t("fin.invPrice")}</th>
                    <th className="th text-right">{t("common.total")}</th>
                  </tr>
                </thead>
                <tbody>
                  {(activeInv.items || []).map((it: any, i: number) => (
                    <tr key={it.id ?? i}>
                      <td className="td">{it.description}</td>
                      <td className="td"><Badge tone={it.kind === "discount" ? "warning" : it.kind === "tax" ? "neutral" : "brand"}>{it.kind === "plan" ? t("fin.invKindPlan") : it.kind === "seats" ? t("fin.invKindSeats") : it.kind === "addon" ? t("fin.invKindAddon") : it.kind}</Badge></td>
                      <td className="td tabular text-right">{it.quantity}</td>
                      <td className="td tabular text-right">{money(it.unit_price)}</td>
                      <td className="td tabular text-right">{money(it.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <dl className="rounded-card border border-line px-4 py-2">
              <DetailRow label={t("fin.invSubtotal")}>{money(activeInv.subtotal)}</DetailRow>
              <DetailRow label={t("fin.invDiscount")}>{money(activeInv.discount)}</DetailRow>
              <DetailRow label={t("fin.invTax")}>{money(activeInv.tax)}</DetailRow>
              <DetailRow label={t("fin.invTotal")}><span className="font-semibold">{money(activeInv.amount)}</span></DetailRow>
              <DetailRow label={t("fin.invPaid")}><span className="text-success-700">{money(activeInv.paid)}</span></DetailRow>
              <DetailRow label={t("fin.invBalance")}><span className="font-semibold">{money(activeInv.balance)}</span></DetailRow>
            </dl>

            {activeInv.notes ? <p className="rounded-control bg-panel2 p-3 text-sm text-muted">{activeInv.notes}</p> : null}

            {activeInv.balance > 0 && activeInv.status !== "void" && activeInv.status !== "draft" ? (
              <Button icon={Wallet} onClick={() => setPayFor(activeInv)}>
                {t("fin.payRecord")}
              </Button>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <RecordPaymentModal
        invoice={payFor}
        onClose={() => setPayFor(null)}
        onDone={() => {
          setPayFor(null)
          setActiveInv(null)
          toast.success(t("fin.paymentRecorded"))
          reloadAll()
        }}
      />
    </TeamWorkspace>
  )
}

function TaxSettingsForm({ initial, onSaved }: { initial: any; onSaved: () => void }) {
  const t = useT()
  const toast = useToast()
  const { pending, run } = useMutate()
  const [form, setForm] = useState({
    vat_rate: Number(initial.vat_rate ?? 15),
    withholding_rate: Number(initial.withholding_rate ?? 2),
    income_tax_rate: Number(initial.income_tax_rate ?? 30),
    currency: initial.currency || "ETB",
  })
  const [error, setError] = useState("")

  async function save(e: FormEvent) {
    e.preventDefault()
    setError("")
    const res = await run("/workspace/finance/tax-settings", { method: "PUT", json: form })
    if (res.ok) {
      toast.success(t("fin.taxSaved"))
      onSaved()
    } else {
      setError(formatApiDetail(res.detail, t))
    }
  }

  return (
    <Card className="max-w-xl">
      <CardHeader title={t("fin.tabSettings")} subtitle={t("fin.taxNote")} />
      <form onSubmit={save} className="space-y-4 p-5">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("fin.taxVatRate")} htmlFor="vat">
            <Input id="vat" type="number" min={0} max={100} step="0.01" value={form.vat_rate} onChange={(e) => setForm({ ...form, vat_rate: Number(e.target.value) })} />
          </Field>
          <Field label={t("fin.taxWithholding")} htmlFor="withholding">
            <Input id="withholding" type="number" min={0} max={100} step="0.01" value={form.withholding_rate} onChange={(e) => setForm({ ...form, withholding_rate: Number(e.target.value) })} />
          </Field>
          <Field label={t("fin.taxIncome")} htmlFor="income">
            <Input id="income" type="number" min={0} max={100} step="0.01" value={form.income_tax_rate} onChange={(e) => setForm({ ...form, income_tax_rate: Number(e.target.value) })} />
          </Field>
          <Field label={t("set.product")} htmlFor="currency">
            <Input id="currency" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })} maxLength={3} />
          </Field>
        </div>
        <Button type="submit" icon={Save} loading={pending}>
          {t("fin.taxSave")}
        </Button>
      </form>
    </Card>
  )
}

function NewInvoiceModal({ open, onClose, schools, defaultVat, onDone }: { open: boolean; onClose: () => void; schools: any[]; defaultVat: number; onDone: () => void }) {
  const t = useT()
  const { pending, run } = useMutate()
  const [error, setError] = useState("")
  const today = new Date()
  const dueDefault = new Date(today.getTime() + 30 * 86400000).toISOString().slice(0, 10)
  const [customerId, setCustomerId] = useState("")
  const [dueAt, setDueAt] = useState(dueDefault)
  const [discount, setDiscount] = useState(0)
  const [taxRate, setTaxRate] = useState(defaultVat)
  const [notes, setNotes] = useState("")
  const [items, setItems] = useState([{ description: "Annual subscription", kind: "plan", quantity: 1, unit_price: 0 }])

  const totals = useMemo(() => {
    const sub = items.reduce((s, it) => s + Number(it.quantity || 0) * Number(it.unit_price || 0), 0)
    const afterDiscount = Math.max(0, sub - Number(discount || 0))
    const tax = (afterDiscount * Number(taxRate || 0)) / 100
    return { sub, afterDiscount, tax, total: afterDiscount + tax }
  }, [items, discount, taxRate])

  function setItem(i: number, patch: Partial<(typeof items)[number]>) {
    setItems((prev) => prev.map((it, idx) => (idx === i ? { ...it, ...patch } : it)))
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError("")
    if (!customerId) {
      setError(t("fin.selectSchool"))
      return
    }
    const res = await run("/workspace/finance/invoices", {
      method: "POST",
      json: {
        customer_id: Number(customerId),
        due_at: dueAt,
        notes,
        discount: Number(discount || 0),
        tax_rate: Number(taxRate || 0),
        items: items.map((it) => ({ description: it.description, kind: it.kind, quantity: Number(it.quantity), unit_price: Number(it.unit_price) })),
      },
    })
    if (res.ok) {
      setItems([{ description: "Annual subscription", kind: "plan", quantity: 1, unit_price: 0 }])
      setDiscount(0)
      setNotes("")
      setCustomerId("")
      onDone()
    } else {
      setError(formatApiDetail(res.detail, t))
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("fin.invNew")}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form="invoice-form" loading={pending}>
            {t("fin.invCreate")}
          </Button>
        </>
      }
    >
      <form id="invoice-form" onSubmit={submit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("fin.invSchool")} htmlFor="inv-school">
            <Select id="inv-school" value={customerId} onChange={(e) => setCustomerId(e.target.value)} required>
              <option value="">{t("fin.selectSchool")}</option>
              {schools.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.school_code})
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("fin.invDue")} htmlFor="inv-due">
            <Input id="inv-due" type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} required />
          </Field>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="label mb-0">{t("fin.invItems")}</span>
            <Button variant="secondary" size="sm" icon={Plus} onClick={() => setItems((p) => [...p, { description: "", kind: "addon", quantity: 1, unit_price: 0 }])}>
              {t("fin.invAddItem")}
            </Button>
          </div>
          <div className="space-y-2">
            {items.map((it, i) => (
              <div key={i} className="grid grid-cols-12 gap-2 rounded-control border border-line bg-panel2 p-2">
                <div className="col-span-12 sm:col-span-5">
                  <Input aria-label={t("fin.invDescription")} placeholder={t("fin.invDescription")} value={it.description} onChange={(e) => setItem(i, { description: e.target.value })} required />
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <Select aria-label={t("fin.invKind")} value={it.kind} onChange={(e) => setItem(i, { kind: e.target.value })}>
                    <option value="plan">{t("fin.invKindPlan")}</option>
                    <option value="seats">{t("fin.invKindSeats")}</option>
                    <option value="addon">{t("fin.invKindAddon")}</option>
                  </Select>
                </div>
                <div className="col-span-3 sm:col-span-2">
                  <Input aria-label={t("fin.invQty")} type="number" min={0.01} step="any" value={it.quantity} onChange={(e) => setItem(i, { quantity: Number(e.target.value) })} required />
                </div>
                <div className="col-span-5 sm:col-span-3">
                  <Input aria-label={t("fin.invPrice")} type="number" min={0} step="0.01" value={it.unit_price} onChange={(e) => setItem(i, { unit_price: Number(e.target.value) })} required />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t("fin.invDiscount")} htmlFor="inv-discount">
            <Input id="inv-discount" type="number" min={0} step="0.01" value={discount} onChange={(e) => setDiscount(Number(e.target.value))} />
          </Field>
          <Field label={t("fin.invTaxRate")} htmlFor="inv-tax">
            <Input id="inv-tax" type="number" min={0} max={100} step="0.01" value={taxRate} onChange={(e) => setTaxRate(Number(e.target.value))} />
          </Field>
          <div className="flex flex-col justify-end text-sm">
            <p className="text-xs text-muted">{t("fin.invSubtotal")}: <span className="tabular text-ink">{money(totals.sub)}</span></p>
            <p className="text-xs text-muted">{t("fin.invTax")}: <span className="tabular text-ink">{money(totals.tax)}</span></p>
            <p className="mt-0.5 font-semibold text-ink">{t("fin.invTotal")}: <span className="tabular">{money(totals.total)}</span></p>
          </div>
        </div>

        <Field label={t("fin.invNotes")} htmlFor="inv-notes">
          <Textarea id="inv-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </form>
    </Modal>
  )
}

function RecordPaymentModal({ invoice, onClose, onDone }: { invoice: any | null; onClose: () => void; onDone: () => void }) {
  const t = useT()
  const { pending, run } = useMutate()
  const [error, setError] = useState("")
  const [amount, setAmount] = useState(0)
  const [method, setMethod] = useState("bank")
  const [reference, setReference] = useState("")
  const [paidAt, setPaidAt] = useState(new Date().toISOString().slice(0, 10))

  // Reset the form when a different invoice opens.
  const key = invoice?.id
  const [lastKey, setLastKey] = useState<number | undefined>(undefined)
  if (key !== lastKey) {
    setLastKey(key)
    setError("")
    setAmount(invoice?.balance || 0)
    setMethod("bank")
    setReference("")
    setPaidAt(new Date().toISOString().slice(0, 10))
  }

  if (!invoice) return <Modal open={false} onClose={onClose} title="" />

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError("")
    if (!amount || amount <= 0) {
      setError(t("common.required"))
      return
    }
    const res = await run(`/workspace/finance/invoices/${invoice.id}/payments`, {
      method: "POST",
      json: { amount: Number(amount), method, reference, paid_at: paidAt, notes: "" },
    })
    if (res.ok) onDone()
    else setError(formatApiDetail(res.detail, t))
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={t("fin.payTitle")}
      description={`${invoice.number} · ${invoice.school} · ${t("fin.invBalance")}: ${money(invoice.balance)}`}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form="payment-form" loading={pending}>
            {t("fin.payRecord")}
          </Button>
        </>
      }
    >
      <form id="payment-form" onSubmit={submit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <Field label={t("fin.payAmount")} htmlFor="pay-amount">
          <Input id="pay-amount" type="number" min={0.01} max={invoice.balance} step="0.01" value={amount} onChange={(e) => setAmount(Number(e.target.value))} required autoFocus />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("fin.payMethod")} htmlFor="pay-method">
            <Select id="pay-method" value={method} onChange={(e) => setMethod(e.target.value)}>
              {METHODS.map((m) => (
                <option key={m} value={m}>
                  {t(`fin.method${m.charAt(0).toUpperCase()}${m.slice(1)}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("fin.payDate")} htmlFor="pay-date">
            <Input id="pay-date" type="date" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
          </Field>
        </div>
        <Field label={t("fin.payReference")} htmlFor="pay-ref">
          <Input id="pay-ref" value={reference} onChange={(e) => setReference(e.target.value)} />
        </Field>
      </form>
    </Modal>
  )
}

function NewExpenseModal({ open, onClose, categories, onDone }: { open: boolean; onClose: () => void; categories: string[]; onDone: () => void }) {
  const t = useT()
  const { pending, run } = useMutate()
  const [error, setError] = useState("")
  const [form, setForm] = useState({ category: "hosting", vendor: "", description: "", amount: 0, tax_amount: 0, spent_at: new Date().toISOString().slice(0, 10), paid_by: "", reference: "" })

  function catLabel(c: string): string {
    const map: Record<string, string> = { hosting: "Hosting", salaries: "Salaries", hardware: "Hardware", marketing: "Marketing", licences_software: "Licences", travel: "Travel", other: "Other" }
    return t(`fin.cat${map[c] || "Other"}`) || c
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError("")
    if (!form.description.trim() || !form.amount) {
      setError(t("common.required"))
      return
    }
    const res = await run("/workspace/finance/expenses", { method: "POST", json: { ...form, amount: Number(form.amount), tax_amount: Number(form.tax_amount || 0) } })
    if (res.ok) {
      setForm({ category: "hosting", vendor: "", description: "", amount: 0, tax_amount: 0, spent_at: new Date().toISOString().slice(0, 10), paid_by: "", reference: "" })
      onDone()
    } else {
      setError(formatApiDetail(res.detail, t))
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("fin.expTitle")}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form="expense-form" loading={pending}>
            {t("fin.expNew")}
          </Button>
        </>
      }
    >
      <form id="expense-form" onSubmit={submit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("fin.expCategory")} htmlFor="exp-cat">
            <Select id="exp-cat" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {catLabel(c)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("fin.expVendor")} htmlFor="exp-vendor">
            <Input id="exp-vendor" value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} />
          </Field>
          <Field label={t("fin.expDescription")} htmlFor="exp-desc" className="sm:col-span-2">
            <Input id="exp-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
          </Field>
          <Field label={t("fin.expAmount")} htmlFor="exp-amount">
            <Input id="exp-amount" type="number" min={0.01} step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} required />
          </Field>
          <Field label={t("fin.expTax")} htmlFor="exp-tax">
            <Input id="exp-tax" type="number" min={0} step="0.01" value={form.tax_amount} onChange={(e) => setForm({ ...form, tax_amount: Number(e.target.value) })} />
          </Field>
          <Field label={t("fin.expDate")} htmlFor="exp-date">
            <Input id="exp-date" type="date" value={form.spent_at} onChange={(e) => setForm({ ...form, spent_at: e.target.value })} />
          </Field>
          <Field label={t("fin.expPaidBy")} htmlFor="exp-paidby">
            <Input id="exp-paidby" value={form.paid_by} onChange={(e) => setForm({ ...form, paid_by: e.target.value })} />
          </Field>
          <Field label={t("fin.expRef")} htmlFor="exp-ref" className="sm:col-span-2">
            <Input id="exp-ref" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
          </Field>
        </div>
      </form>
    </Modal>
  )
}
