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
import { pick, useLang, type Lang } from "@/lib/i18n"

const COPY = {
  en: {
    justNow: "just now",
    minAgo: "{m} min ago",
    hourAgo: "{hours} hour ago",
    hoursAgo: "{hours} hours ago",
    dayAgo: "{days} day ago",
    daysAgo: "{days} days ago",
    uncategorised: "Uncategorised",
    item: "Item",
    stockReceived: "Stock received",
    stockIssued: "Stock issued",
    in: "In",
    out: "Out",
    title: "Inventory Hub",
    description: "Stock levels, suppliers, and asset management.",
    totalItems: "Total Items",
    lowStockItems: "Low Stock Items",
    suppliers: "Suppliers",
    stockValue: "Stock Value",
    analytics: "Stock Analytics",
    analyticsDesc: "Inventory levels and recent activity",
    stockByCategory: "Stock by Category",
    unitsPerCategory: "Units in stock per category",
    units: "Units",
    recentActivity: "Recent Activity",
    latestMovements: "Latest stock movements",
    emptyMovements: "No stock movements yet — record one from the Transfers page.",
    movementsDetail: "Stock Movements Detail",
    movementsDetailDesc: "See Transfers for the full movement history",
    quickActions: "Quick Actions",
    quickActionsDesc: "Common inventory tasks",
    manageItems: "Manage Items",
    manageSuppliers: "Manage Suppliers",
    viewReports: "View Reports",
  },
  am: {
    justNow: "አሁን",
    minAgo: "ከ{m} ደቂቃ በፊት",
    hourAgo: "ከ{hours} ሰዓት በፊት",
    hoursAgo: "ከ{hours} ሰዓት በፊት",
    dayAgo: "ከ{days} ቀን በፊት",
    daysAgo: "ከ{days} ቀን በፊት",
    uncategorised: "ያልተመደበ",
    item: "ዕቃ",
    stockReceived: "ክምችት ተቀብሏል",
    stockIssued: "ክምችት ተለቋል",
    in: "ገቢ",
    out: "ወጪ",
    title: "የንብረት ክምችት ማዕከል",
    description: "የክምችት መጠናት፣ አቅራቢዎች እና የንብረት አስተዳደር።",
    totalItems: "ጠቅላላ ዕቃዎች",
    lowStockItems: "በትንሽ መጠን ያሉ ዕቃዎች",
    suppliers: "አቅራቢዎች",
    stockValue: "የክምችት ዋጋ",
    analytics: "የክምችት ትንተና",
    analyticsDesc: "የክምችት መጠናት እና የቅርብ ጊዜ እንቅስቃሴ",
    stockByCategory: "ክምችት በምድብ",
    unitsPerCategory: "በእያንዳንዱ ምድብ ያሉ ክፍሎች",
    units: "ክፍሎች",
    recentActivity: "የቅርብ ጊዜ እንቅስቃሴ",
    latestMovements: "የቅርብ ጊዜ የክምችት እንቅስቃሴዎች",
    emptyMovements: "እስካሁን የክምችት እንቅስቃሴ የለም — በማስተላለፍ ገጽ ላይ ይመዝግቡ።",
    movementsDetail: "የክምችት እንቅስቃሴ ዝርዝር",
    movementsDetailDesc: "ሙሉ የእንቅስቃሴ ታሪክ ለማየት ማስተላለፍን ይመልከቱ",
    quickActions: "ፈጣን ተግባራት",
    quickActionsDesc: "የተለመዱ የክምችት ተግባራት",
    manageItems: "ዕቃዎችን አስተዳድር",
    manageSuppliers: "አቅራቢዎችን አስተዳድር",
    viewReports: "ሪፖርቶችን ተመልከት",
  },
  om: {
    justNow: "amma",
    minAgo: "daqiiqaa {m} dura",
    hourAgo: "sa'aatii {hours} dura",
    hoursAgo: "sa'aatii {hours} dura",
    dayAgo: "guyyaa {days} dura",
    daysAgo: "guyyaa {days} dura",
    uncategorised: "Ramaddii hin qabne",
    item: "Meessaa",
    stockReceived: "Kuusaan fudhatameera",
    stockIssued: "Kuusaan ba'eera",
    in: "Seenaa",
    out: "Ba'aa",
    title: "Giddu-gala Kuusaa Qabeenyaa",
    description: "Hamma kuusaa, dhiyeessitoota fi bulchiinsa qabeenyaa.",
    totalItems: "Meessoota Waliigalaa",
    lowStockItems: "Meessoota Kuusaa Xiqqaa",
    suppliers: "Dhiyeessitoota",
    stockValue: "Gatii Kuusaa",
    analytics: "Xiinxala Kuusaa",
    analyticsDesc: "Hamma kuusaa fi sochii dhiyoo",
    stockByCategory: "Kuusaa Ramaddiidhaan",
    unitsPerCategory: "Ramaddii tokkoon tokkoon isaa keessatti yuunitiiwwan",
    units: "Yuunitii",
    recentActivity: "Sochii Dhiyoo",
    latestMovements: "Sochiiwwan kuusaa dhiyoo",
    emptyMovements: "Ammaaf sochiin kuusaa hin jiru — fuula Dabarsaa irraa tokko galmeessi.",
    movementsDetail: "Bal'ina Sochii Kuusaa",
    movementsDetailDesc: "Seenaa sochii guutuu ilaaluuf Dabarsaa ilaali",
    quickActions: "Hojiiwwan Saffisaa",
    quickActionsDesc: "Hojiiwwan kuusaa yeroo baay'ee fayyadamu",
    manageItems: "Meessoota Bulchi",
    manageSuppliers: "Dhiyeessitoota Bulchi",
    viewReports: "Gabaasaa Ilaali",
  },
  ti: {
    justNow: "ሕጂ",
    minAgo: "ቅድሚ {m} ደቃይቅ",
    hourAgo: "ቅድሚ {hours} ሰዓት",
    hoursAgo: "ቅድሚ {hours} ሰዓት",
    dayAgo: "ቅድሚ {days} መዓልቲ",
    daysAgo: "ቅድሚ {days} መዓልቲ",
    uncategorised: "ዘይተመደደበ",
    item: "ኣቅሓ",
    stockReceived: "ክምብት ተቀቢሉ",
    stockIssued: "ክምብት ተዋሂቡ",
    in: "እታው",
    out: "ወጻኢ",
    title: "ማዕከል ክምብት",
    description: "ደረጃ ክምብት፣ ኣቅርቲ ከምንኡውን ኣመሓዳሪ ንብረት።",
    totalItems: "ጠቅላላ ኣቅሑ",
    lowStockItems: "ትሡላሕት ክምብት ዘለዊውም ኣቅሑ",
    suppliers: "ኣቅርቲ",
    stockValue: "ዋዊ ክምብት",
    analytics: "ትንተና ክምብት",
    analyticsDesc: "ደረጃ ክምብትን ናይ ቀረባ እዋን ተግባርን",
    stockByCategory: "ክምብት ብምድብ",
    unitsPerCategory: "ኣብ ነፍሲ ወከፍ ምድብ ዘለዉ ኣሃዱታት",
    units: "ኣሃዱታት",
    recentActivity: "ናይ ቀረባ እዋን ተግባር",
    latestMovements: "እተን ናይ መወዳእታ ናይ ክምብት ምንቅስቃሳት",
    emptyMovements: "ክስእ ሕጂ ናይ ክምብት ምንቅስቃስ የለን — ካብ ገጽ ምትሃልላፍ መዝግብ።",
    movementsDetail: "ዝርዝር ናይ ክምብት ምንቅስቃሳት",
    movementsDetailDesc: "ንምሉእ ታሪክ ምንቅስቃስ ርአ ምትሃልላፍ",
    quickActions: "ቅልጡፊታት ተግባራታት",
    quickActionsDesc: "ልሙዳት ተግባራርታት ክምብት",
    manageItems: "ኣመሓድር ኣቅሑ",
    manageSuppliers: "ኣመሓድር ኣቅርቲ",
    viewReports: "ርአ ጸብጻባት",
  },
}

function timeAgo(iso: string | null | undefined, lang: Lang): string {
  if (!iso) return ""
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return ""
  const t = pick(COPY, lang)
  const mins = Math.max(0, Math.round((Date.now() - then) / 60000))
  if (mins < 1) return t.justNow
  if (mins < 60) return t.minAgo.replace("{m}", String(mins))
  const hours = Math.floor(mins / 60)
  if (hours < 24) return (hours === 1 ? t.hourAgo : t.hoursAgo).replace("{hours}", String(hours))
  const days = Math.floor(hours / 24)
  return (days === 1 ? t.dayAgo : t.daysAgo).replace("{days}", String(days))
}

export default function InventoryDashboard() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: items } = useInventoryItems({ limit: 200 })
  const { data: categories } = useInventoryCategories()
  const { data: movements } = useStockMovements({ limit: 5 })
  const { data: suppliersData } = useSuppliers()

  const itemArr = items || []
  const totalItems = itemArr.length
  const lowStock = itemArr.filter((i: any) => toNumber(i.quantity) <= toNumber(i.min_quantity)).length
  const stockValue = itemArr.reduce((sum: number, i: any) => sum + toNumber(i.quantity) * toNumber(i.unit_price), 0)
  const suppliers = Array.isArray(suppliersData) ? suppliersData.length : 0

  const catName = (id?: string | null) => (categories || []).find((c: any) => c.id === id)?.name || t.uncategorised
  const byCategory = Object.entries(
    itemArr.reduce((acc: Record<string, number>, i: any) => {
      const key = catName(i.category_id)
      acc[key] = (acc[key] || 0) + toNumber(i.quantity)
      return acc
    }, {})
  ).map(([category, qty]) => ({ category, qty }))

  const itemName = (id?: string | null) => (itemArr || []).find((i: any) => i.id === id)?.name || id?.slice(0, 8) || t.item
  const activityItems = (movements || []).map((m: any) => {
    const isIn = m.movement_type === "in" || m.movement_type === "return" || m.movement_type === "adjustment_up"
    return {
      label: isIn ? t.stockReceived : t.stockIssued,
      detail: `${itemName(m.item_id)} x${toNumber(m.quantity)}${m.reference ? ` — ${m.reference}` : ""}`,
      time: timeAgo(m.created_at, lang),
      icon: Package,
      badge: { text: isIn ? t.in : t.out, variant: isIn ? ("success" as const) : ("warning" as const) },
    }
  })

  return (
    <DashboardShell
      header={
        <FadeInUp>
          <PageHeader title={t.title} description={t.description} />
        </FadeInUp>
      }
      widgets={[
        <StaggerContainer key="kpi">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StaggerItem><KPICard title={t.totalItems} value={totalItems} icon={Package} /></StaggerItem>
            <StaggerItem><KPICard title={t.lowStockItems} value={lowStock} icon={AlertTriangle} iconColor="text-destructive" /></StaggerItem>
            <StaggerItem><KPICard title={t.suppliers} value={suppliers} icon={Truck} /></StaggerItem>
            <StaggerItem><KPICard title={t.stockValue} value={formatCurrency(stockValue)} icon={DollarSign} iconColor="text-success" /></StaggerItem>
          </div>
        </StaggerContainer>,
        <FadeInUp delay={0.2} key="section"><SectionHeader title={t.analytics} description={t.analyticsDesc} /></FadeInUp>,
        <ChartsGrid key="charts">
          <BarChartCard
            title={t.stockByCategory}
            description={t.unitsPerCategory}
            data={byCategory} xKey="category" dataKey="qty" name={t.units} delay={0.3} icon={BarChart3}
          />
          <FeedCard
            title={t.recentActivity}
            description={t.latestMovements}
            items={activityItems}
            icon={ListChecks}
            delay={0.4}
            emptyMessage={t.emptyMovements}
          />
        </ChartsGrid>,
        <ChartsGrid key="more">
          <PlaceholderCard title={t.movementsDetail} description={t.movementsDetailDesc} icon={Warehouse} />
          <QuickActionsWidget
            widgetId="inventory-quick-actions"
            title={t.quickActions}
            description={t.quickActionsDesc}
            icon={ClipboardCheck}
            links={[
              { href: "/inventory/items", label: t.manageItems, icon: Package },
              { href: "/inventory/suppliers", label: t.manageSuppliers, icon: Truck },
              { href: "/inventory/reports", label: t.viewReports, icon: BarChart3 },
            ]}
          />
        </ChartsGrid>,
      ]}
    />
  )
}
