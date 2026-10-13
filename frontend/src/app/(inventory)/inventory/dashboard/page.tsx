"use client"

import { KPICard } from "@/components/ui/kpi-card"
import { SectionHeader } from "@/components/ui/section-header"
import { PageHeader } from "@/components/ui/page-header"
import { useInventoryItems, useInventoryCategories, useStockMovements, useSuppliers } from "@/hooks/queries"
import { Package, AlertTriangle, Truck, DollarSign, BarChart3, ClipboardCheck, ListChecks, Warehouse } from "lucide-react"

import DashboardShell from "@/components/dashboard/dashboard-shell"
import { FadeInUp, StaggerContainer, StaggerItem } from "@/components/3d/micro-animations"
import { formatCurrency, toNumber } from "@/lib/currency"
import BarChartCard from "@/components/dashboard/bar-chart-card"
import FeedCard from "@/components/dashboard/feed-card"
import PlaceholderCard from "@/components/dashboard/placeholder-card"
import QuickActionsWidget from "@/components/dashboard/widgets/quick-actions-widget"
import ChartsGrid from "@/components/dashboard/charts-grid"

function timeAgo(iso?: string | null): string {
  if (!iso) return ""
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return ""
  const mins = Math.max(0, Math.round((Date.now() - then) / 60000))
  if (mins < 1) return "just now"
  if (mins < 60) return `${mins} min ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`
  return `${Math.floor(hours / 24)} day${Math.floor(hours / 24) === 1 ? "" : "s"} ago`
}

export default function InventoryDashboard() {
  const { data: items } = useInventoryItems({ limit: 200 })
  const { data: categories } = useInventoryCategories()
  const { data: movements } = useStockMovements({ limit: 5 })
  const { data: suppliersData } = useSuppliers()

  const itemArr = items || []
  const totalItems = itemArr.length
  const lowStock = itemArr.filter((i: any) => toNumber(i.quantity) <= toNumber(i.min_quantity)).length
  const stockValue = itemArr.reduce((sum: number, i: any) => sum + toNumber(i.quantity) * toNumber(i.unit_price), 0)
  const suppliers = Array.isArray(suppliersData) ? suppliersData.length : 0

  const catName = (id?: string | null) => (categories || []).find((c: any) => c.id === id)?.name || "Uncategorised"
  const byCategory = Object.entries(
    itemArr.reduce((acc: Record<string, number>, i: any) => {
      const key = catName(i.category_id)
      acc[key] = (acc[key] || 0) + toNumber(i.quantity)
      return acc
    }, {})
  ).map(([category, qty]) => ({ category, qty }))

  const itemName = (id?: string | null) => (itemArr || []).find((i: any) => i.id === id)?.name || id?.slice(0, 8) || "Item"
  const activityItems = (movements || []).map((m: any) => {
    const isIn = m.movement_type === "in" || m.movement_type === "return" || m.movement_type === "adjustment_up"
    return {
      label: isIn ? "Stock received" : "Stock issued",
      detail: `${itemName(m.item_id)} x${toNumber(m.quantity)}${m.reference ? ` — ${m.reference}` : ""}`,
      time: timeAgo(m.created_at),
      icon: Package,
      badge: { text: isIn ? "In" : "Out", variant: isIn ? ("success" as const) : ("warning" as const) },
    }
  })

  return (
    <DashboardShell
      header={
        <FadeInUp>
          <PageHeader title="Inventory Hub" description="Stock levels, suppliers, and asset management." />
        </FadeInUp>
      }
      widgets={[
        <StaggerContainer key="kpi">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StaggerItem><KPICard title="Total Items" value={totalItems} icon={Package} /></StaggerItem>
            <StaggerItem><KPICard title="Low Stock Items" value={lowStock} icon={AlertTriangle} iconColor="text-destructive" /></StaggerItem>
            <StaggerItem><KPICard title="Suppliers" value={suppliers} icon={Truck} /></StaggerItem>
            <StaggerItem><KPICard title="Stock Value" value={formatCurrency(stockValue)} icon={DollarSign} iconColor="text-success" /></StaggerItem>
          </div>
        </StaggerContainer>,
        <FadeInUp delay={0.2} key="section"><SectionHeader title="Stock Analytics" description="Inventory levels and recent activity" /></FadeInUp>,
        <ChartsGrid key="charts">
          <BarChartCard
            title="Stock by Category"
            description="Units in stock per category"
            data={byCategory} xKey="category" dataKey="qty" name="Units" delay={0.3} icon={BarChart3}
          />
          <FeedCard
            title="Recent Activity"
            description="Latest stock movements"
            items={activityItems}
            icon={ListChecks}
            delay={0.4}
            emptyMessage="No stock movements yet — record one from the Transfers page."
          />
        </ChartsGrid>,
        <ChartsGrid key="more">
          <PlaceholderCard title="Stock Movements Detail" description="See Transfers for the full movement history" icon={Warehouse} />
          <QuickActionsWidget
            widgetId="inventory-quick-actions"
            title="Quick Actions"
            description="Common inventory tasks"
            icon={ClipboardCheck}
            links={[
              { href: "/inventory/items", label: "Manage Items", icon: Package },
              { href: "/inventory/suppliers", label: "Manage Suppliers", icon: Truck },
              { href: "/inventory/reports", label: "View Reports", icon: BarChart3 },
            ]}
          />
        </ChartsGrid>,
      ]}
    />
  )
}
