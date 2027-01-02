"use client"

import { BadgeCheck, Plus, TriangleAlert } from "lucide-react"
import { useT } from "@/lib/i18n"
import { AppShell } from "@/app/components/AppShell"
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, Field, Input, PageHeader, Segmented, Select, StatCard, Textarea } from "@/app/components/ui"
import { ChartCard, Donut, GroupedBars, HBars, TrendArea } from "@/app/components/charts"
import { DataTable } from "@/app/components/DataTable"
import { formatMoney } from "@/lib/format"
import { useState } from "react"

const trend = [
  { month: "Aug", billed: 182000, collected: 150000 },
  { month: "Sep", billed: 205000, collected: 190000 },
  { month: "Oct", billed: 198000, collected: 176000 },
  { month: "Nov", billed: 236000, collected: 214000 },
  { month: "Dec", billed: 254000, collected: 240000 },
  { month: "Jan", billed: 271000, collected: 231000 },
]

const rows = [
  { id: 1, school: "Alpha Academy", plan: "standard", status: "active", amount: 48200 },
  { id: 2, school: "Bright Future School", plan: "premium", status: "expiring", amount: 73500 },
  { id: 3, school: "Nile Valley Secondary", plan: "basic", status: "suspended", amount: 12800 },
]

/** Living style guide: tokens + components in the current theme and language. */
export default function DesignPage() {
  const t = useT()
  const [seg, setSeg] = useState<"a" | "b" | "c">("a")
  return (
    <AppShell>
      <PageHeader title={t("design.title")} subtitle={t("design.subtitle")} />

      <div className="space-y-6">
        <Card>
          <CardHeader title={t("design.typography")} />
          <div className="space-y-2 p-5">
            <p className="text-3xl font-semibold tracking-tight text-ink">Aa — ZENOVA Control Center</p>
            <p className="text-sm text-muted">{t("app.tagline")}</p>
            <p className="tabular text-sm text-ink">{formatMoney(48200)} · {formatMoney(1234567.5)}</p>
            <p className="text-sm text-ink">ጥዑም ስራሕ · ኣገልግሎት · Afaan Oromoo · Hojii gaarii</p>
          </div>
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title={t("design.buttons")} />
            <div className="flex flex-wrap items-center gap-2.5 p-5">
              <Button icon={Plus}>{t("common.create")}</Button>
              <Button variant="secondary">{t("common.cancel")}</Button>
              <Button variant="ghost">{t("common.viewAll")}</Button>
              <Button variant="gold" icon={BadgeCheck}>{t("common.confirm")}</Button>
              <Button variant="danger" icon={TriangleAlert}>{t("common.delete")}</Button>
              <Button loading>{t("common.saving")}</Button>
              <Button size="sm">{t("common.save")}</Button>
              <Button variant="secondary" size="sm" disabled>{t("common.retry")}</Button>
            </div>
          </Card>

          <Card>
            <CardHeader title={t("design.badges")} />
            <div className="flex flex-wrap items-center gap-2 p-5">
              <Badge>{t("common.none")}</Badge>
              <Badge tone="brand" dot>{t("lic.status.active")}</Badge>
              <Badge tone="success" dot>{t("fin.status.paid")}</Badge>
              <Badge tone="warning" dot>{t("fin.status.partial")}</Badge>
              <Badge tone="danger" dot>{t("fin.status.overdue")}</Badge>
              <Badge tone="info" dot>{t("sup.status.in_progress")}</Badge>
              <Badge tone="gold">{t("nav.owner")}</Badge>
            </div>
          </Card>

          <Card>
            <CardHeader title={t("design.inputs")} />
            <div className="grid gap-3 p-5 sm:grid-cols-2">
              <Field label={t("common.name")} htmlFor="d-name">
                <Input id="d-name" placeholder={t("schools.search")} />
              </Field>
              <Field label={t("common.status")} htmlFor="d-status">
                <Select id="d-status" defaultValue="active">
                  <option value="active">{t("lic.status.active")}</option>
                  <option value="expired">{t("lic.status.expired")}</option>
                </Select>
              </Field>
              <Field label={t("common.notes")} htmlFor="d-notes" className="sm:col-span-2" hint={t("schools.domainHint")}>
                <Textarea id="d-notes" rows={2} />
              </Field>
              <div className="sm:col-span-2">
                <Segmented
                  value={seg}
                  onChange={setSeg}
                  options={[
                    { id: "a", label: t("common.light") },
                    { id: "b", label: t("common.dark") },
                    { id: "c", label: t("common.system") },
                  ]}
                />
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-2 gap-3">
            <StatCard label={t("fin.kpiCollected")} value={formatMoney(231400)} hint={t("common.thisMonth")} tone="success" icon={BadgeCheck} />
            <StatCard label={t("fin.kpiOutstanding")} value={formatMoney(39800)} hint={t("fin.status.overdue")} tone="warning" icon={TriangleAlert} />
            <div className="col-span-2">
              <ErrorState message={t("common.errorBody")} onRetry={() => undefined} />
            </div>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <ChartCard title={t("fin.chartRevenueTrend")}>
            <GroupedBars
              data={trend}
              xKey="month"
              series={[
                { key: "billed", name: t("dash.kpi.billed") },
                { key: "collected", name: t("dash.kpi.collected"), color: "#0e9384" },
              ]}
              height={220}
            />
          </ChartCard>
          <ChartCard title={t("dash.chart.growth")}>
            <TrendArea data={trend.map((r, i) => ({ month: r.month, schools: 12 + i * 3 }))} xKey="month" series={[{ key: "schools", name: t("dash.kpi.schools") }]} height={220} />
          </ChartCard>
          <ChartCard title={t("dash.chart.licenceMix")}>
            <Donut
              data={[
                { name: t("lic.status.active"), value: 14 },
                { name: t("lic.status.expired"), value: 3 },
                { name: t("lic.status.suspended"), value: 1 },
              ]}
              height={220}
            />
          </ChartCard>
          <Card>
            <CardHeader title={t("fin.reportByPlan")} />
            <div className="p-5">
              <HBars
                items={[
                  { label: "Premium", value: 142000 },
                  { label: "Standard", value: 88000 },
                  { label: "Basic", value: 41000 },
                ]}
                format={(n) => formatMoney(n)}
              />
            </div>
          </Card>
        </div>

        <div>
          <h2 className="mb-2 text-sm font-semibold text-ink">{t("design.table")}</h2>
          <DataTable
            columns={[
              { key: "school", header: t("common.school"), render: (r) => r.school, sortValue: (r) => r.school },
              { key: "plan", header: t("lic.plan"), render: (r) => r.plan },
              {
                key: "status",
                header: t("common.status"),
                render: (r) => <Badge tone={r.status === "active" ? "success" : r.status === "expiring" ? "warning" : "danger"}>{r.status}</Badge>,
              },
              { key: "amount", header: t("common.amount"), align: "right", render: (r) => formatMoney(r.amount), sortValue: (r) => r.amount },
            ]}
            rows={rows}
            rowKey={(r) => r.id}
            searchable={(r) => r.school}
            pageSize={5}
          />
        </div>

        <Card>
          <CardHeader title={t("design.states")} />
          <EmptyState title={t("common.empty")} body={t("print.emptyBody")} action={<Button size="sm" icon={Plus}>{t("common.add")}</Button>} />
        </Card>
      </div>
    </AppShell>
  )
}
