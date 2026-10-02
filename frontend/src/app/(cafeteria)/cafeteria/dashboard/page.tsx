"use client"

import { KPICard } from "@/components/ui/kpi-card"
import { SectionHeader } from "@/components/ui/section-header"
import { PageHeader } from "@/components/ui/page-header"
import { useCafeteriaOrders, useCafeteriaTotals } from "@/hooks/queries"
import { formatCurrency, toNumber } from "@/lib/currency"
import { Coffee, ShoppingCart, DollarSign, CheckCircle, BarChart3, Plus, ClipboardCheck, Clock, TrendingUp } from "lucide-react"

import DashboardShell from "@/components/dashboard/dashboard-shell"
import { FadeInUp, StaggerContainer, StaggerItem } from "@/components/3d/micro-animations"
import FeedCard from "@/components/dashboard/feed-card"
import PlaceholderCard from "@/components/dashboard/placeholder-card"
import QuickActionsWidget from "@/components/dashboard/widgets/quick-actions-widget"
import ChartsGrid from "@/components/dashboard/charts-grid"

const BADGE_BY_STATUS: Record<string, { text: string; variant: "success" | "warning" | "info" | "purple" | "destructive" | "default" }> = {
  completed: { text: "Completed", variant: "success" },
  delivered: { text: "Delivered", variant: "success" },
  ready: { text: "Ready", variant: "info" },
  preparing: { text: "Preparing", variant: "purple" },
  pending: { text: "Pending", variant: "warning" },
  cancelled: { text: "Cancelled", variant: "destructive" },
}

function timeAgo(iso?: string | null): string {
  if (!iso) return ""
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return ""
  const mins = Math.max(0, Math.round((Date.now() - then) / 60000))
  if (mins < 1) return "just now"
  if (mins < 60) return `${mins} min ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`
  const days = Math.floor(hours / 24)
  return `${days} day${days === 1 ? "" : "s"} ago`
}

export default function CafeteriaDashboard() {
  // `recent` is the newest 5 orders (window) returned alongside the paginated payload.
  const { data: orders } = useCafeteriaOrders({ limit: 5, recent: 1 })
  const { data: totals } = useCafeteriaTotals()

  const feedItems = (orders || []).map((o: any) => {
    const items = Array.isArray(o.items) ? o.items : []
    const summary = items.length
      ? items.map((i: any) => `${i.name || i.product_id} x${i.quantity}`).join(", ")
      : "Custom order"
    const badge = BADGE_BY_STATUS[o.status] || { text: o.status || "Pending", variant: "default" as const }
    return {
      label: summary,
      detail: formatCurrency(o.total),
      time: timeAgo(o.created_at),
      icon: Coffee,
      badge,
    }
  })

  const revenue = (orders || []).reduce((sum: number, o: any) => sum + toNumber(o.total), 0)

  return (
    <DashboardShell
      header={
        <FadeInUp>
          <PageHeader title="Cafeteria Hub" description="Sales, inventory, and order management." />
        </FadeInUp>
      }
      widgets={[
        <StaggerContainer key="kpi">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StaggerItem><KPICard title="Products" value={totals?.products ?? 0} icon={Coffee} /></StaggerItem>
            <StaggerItem><KPICard title="Orders" value={totals?.orders ?? 0} icon={ShoppingCart} /></StaggerItem>
            <StaggerItem><KPICard title="Recent Revenue (5)" value={formatCurrency(revenue)} icon={DollarSign} accentColor="bg-emerald-500" /></StaggerItem>
            <StaggerItem><KPICard title="POS Status" value="Ready" icon={CheckCircle} /></StaggerItem>
          </div>
        </StaggerContainer>,
        <FadeInUp delay={0.2} key="section"><SectionHeader title="Live Orders" description="Latest transactions from the point of sale" /></FadeInUp>,
        <ChartsGrid key="charts">
          <FeedCard
            title="Recent Orders"
            description="Latest transactions"
            items={feedItems}
            icon={ClipboardCheck}
            delay={0.4}
            emptyMessage="No orders yet — sales will appear here after the first checkout."
          />
          <PlaceholderCard title="Sales Analytics" description="Daily sales trends (needs historical data)" icon={BarChart3} />
        </ChartsGrid>,
        <ChartsGrid key="more">
          <PlaceholderCard title="Revenue Breakdown" description="By product category" icon={TrendingUp} />
          <QuickActionsWidget
            widgetId="cafeteria-quick-actions"
            title="Quick Actions"
            description="Common cafeteria tasks"
            icon={Clock}
            links={[
              { href: "/cafeteria/pos", label: "New Order", icon: Plus },
              { href: "/cafeteria/products", label: "Manage Products", icon: Coffee },
              { href: "/cafeteria/reports", label: "View Reports", icon: BarChart3 },
            ]}
          />
        </ChartsGrid>,
      ]}
    />
  )
}
