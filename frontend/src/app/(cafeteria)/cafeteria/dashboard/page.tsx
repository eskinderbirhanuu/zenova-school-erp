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
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    completed: "Completed",
    delivered: "Delivered",
    ready: "Ready",
    preparing: "Preparing",
    pending: "Pending",
    cancelled: "Cancelled",
    justNow: "just now",
    minAgo: "{mins} min ago",
    hourAgo: "{hours} hour ago",
    hoursAgo: "{hours} hours ago",
    dayAgo: "{days} day ago",
    daysAgo: "{days} days ago",
    customOrder: "Custom order",
    title: "Cafeteria Hub",
    description: "Sales, inventory, and order management.",
    products: "Products",
    orders: "Orders",
    recentRevenue: "Recent Revenue (5)",
    posStatus: "POS Status",
    liveOrders: "Live Orders",
    liveOrdersDesc: "Latest transactions from the point of sale",
    recentOrders: "Recent Orders",
    recentOrdersDesc: "Latest transactions",
    noOrders: "No orders yet — sales will appear here after the first checkout.",
    salesAnalytics: "Sales Analytics",
    salesAnalyticsDesc: "Daily sales trends (needs historical data)",
    revenueBreakdown: "Revenue Breakdown",
    revenueBreakdownDesc: "By product category",
    quickActions: "Quick Actions",
    quickActionsDesc: "Common cafeteria tasks",
    newOrder: "New Order",
    manageProducts: "Manage Products",
    viewReports: "View Reports",
  },
  am: {
    completed: "ተጠናቅቋል",
    delivered: "ተላክቷል",
    ready: "ዝግጁ",
    preparing: "በመዘጋጀት ላይ",
    pending: "በመጠባበቅ ላይ",
    cancelled: "ተሰርዟል",
    justNow: "አሁን",
    minAgo: "ከ{mins} ደቂቃ በፊት",
    hourAgo: "ከ{hours} ሰዓት በፊት",
    hoursAgo: "ከ{hours} ሰዓት በፊት",
    dayAgo: "ከ{days} ቀን በፊት",
    daysAgo: "ከ{days} ቀን በፊት",
    customOrder: "ብጁ ትዕዛዝ",
    title: "የካፊቴሪያ ማዕከል",
    description: "ሽያጭ፣ ንብረት ክምችት እና የትዕዛዝ አስተዳደር።",
    products: "ምርቶች",
    orders: "ትዕዛዞች",
    recentRevenue: "የቅርብ ጊዜ ገቢ (5)",
    posStatus: "የPOS ሁኔታ",
    liveOrders: "ቀጥታ ትዕዛዞች",
    liveOrdersDesc: "ከሽያጭ ነጥብ የመጡ የቅርብ ጊዜ ግብይቶች",
    recentOrders: "የቅርብ ጊዜ ትዕዛዞች",
    recentOrdersDesc: "የቅርብ ጊዜ ግብይቶች",
    noOrders: "እስካሁን ትዕዛዝ የለም — ሽያጮች ከመጀመሪያው ክፍያ በኋላ እዚህ ይታያሉ።",
    salesAnalytics: "የሽያጭ ትንተና",
    salesAnalyticsDesc: "የዕለት ተዕለት የሽያጭ አዝማሚያዎች (የታሪክ መረጃ ያስፈልጋል)",
    revenueBreakdown: "የገቢ ዝርዝር",
    revenueBreakdownDesc: "በምርት ምድብ",
    quickActions: "ፈጣን እርምጃዎች",
    quickActionsDesc: "የተለመዱ የካፊቴሪያ ተግባራት",
    newOrder: "አዲስ ትዕዛዝ",
    manageProducts: "ምርቶችን ያስተዳድሩ",
    viewReports: "ሪፖርቶችን ይመልከቱ",
  },
  om: {
    completed: "Xumurameera",
    delivered: "Dabarfameera",
    ready: "Qophaa'eera",
    preparing: "Qopheessaa jira",
    pending: "Eegaa jira",
    cancelled: "Haqameera",
    justNow: "amma",
    minAgo: "daqiiqaa {mins} dura",
    hourAgo: "sa'aatii {hours} dura",
    hoursAgo: "sa'aatii {hours} dura",
    dayAgo: "guyyaa {days} dura",
    daysAgo: "guyyaa {days} dura",
    customOrder: "Ajaja Addaa",
    title: "Giddu-gala Kafiteeriyaa",
    description: "Gurgurtaa, kuusaa qabeenyaa fi bulchiinsa ajajaa.",
    products: "Oomishaalee",
    orders: "Ajajawwan",
    recentRevenue: "Galii Dhiyoo (5)",
    posStatus: "Haala POS",
    liveOrders: "Ajajawwan Kallattii",
    liveOrdersDesc: "Daldalaawwan dhiyoo paayintii gurgurtaa irraa",
    recentOrders: "Ajajawwan Dhiyoo",
    recentOrdersDesc: "Daldalaawwan dhiyoo",
    noOrders: "Ammaaf ajajni hin jiru — gurgurtaan kaffaltii jalqabaa booda asitti mul'ata.",
    salesAnalytics: "Xiinxala Gurgurtaa",
    salesAnalyticsDesc: "Sadarkaa gurgurtaa guyyaa guyyaan (daataa seenaa barbaachisa)",
    revenueBreakdown: "Ibsa Galii",
    revenueBreakdownDesc: "Ramaddii oomishaatiin",
    quickActions: "Gochawwan Ariifataan",
    quickActionsDesc: "Hojiiwwan kafiteeriyaa baramaa",
    newOrder: "Ajaja Haaraa",
    manageProducts: "Oomishaalee Bulchi",
    viewReports: "Gabaasawwan Ilaali",
  },
  ti: {
    completed: "ተዛዚሙ",
    delivered: "ተበጸሐ",
    ready: "ተዳልዩ",
    preparing: "ኣብ ምድላው",
    pending: "ኣብ ምጽባይ",
    cancelled: "ተሰረዘ",
    justNow: "ሕጂ",
    minAgo: "ቅድሚ {mins} ደቓይቕ",
    hourAgo: "ቅድሚ {hours} ሰዓት",
    hoursAgo: "ቅድሚ {hours} ሰዓት",
    dayAgo: "ቅድሚ {days} መዓልቲ",
    daysAgo: "ቅድሚ {days} መዓልቲ",
    customOrder: "ፍሉይ ትእዛዝ",
    title: "ማእከል ካፊቴርያ",
    description: "ሽያጥ፣ ዕቃበትን ምሕደራ ትእዛዛትን።",
    products: "ምርትታት",
    orders: "ትእዛዛት",
    recentRevenue: "ቀረባ እቶት (5)",
    posStatus: "ኩነታት POS",
    liveOrders: "ቀጥታ ትእዛዛት",
    liveOrdersDesc: "ናይ ቀረባ እዋን ንግድታት ካብ ነጥቢ ሽያጥ",
    recentOrders: "ቀረባ ትእዛዛት",
    recentOrdersDesc: "ናይ ቀረባ እዋን ንግድታት",
    noOrders: "ክሳብ ሕጂ ትእዛዝ የለን — ሽያጥታት ድሕሪ ቀዳማይ ክፍሊት ኣብዚ ይራእዩ።",
    salesAnalytics: "ትንተና ሽያጥ",
    salesAnalyticsDesc: "መዓልታዊ ኣንድራት ሽያጥ (ታሪኻዊ ሓበሬታ የድልየሉ)",
    revenueBreakdown: "ዝርዝር እቶት",
    revenueBreakdownDesc: "ብምድብ ምርት",
    quickActions: "ቅልጡፍ ተግባራት",
    quickActionsDesc: "ዝልመዱ ናይ ካፊቴርያ ዕማማት",
    newOrder: "ሓድሽ ትእዛዝ",
    manageProducts: "ምርትታት ኣስተዳድር",
    viewReports: "ሪፖርትታት ርአ",
  },
}

const BADGE_BY_STATUS: Record<string, { label: keyof typeof COPY.en; variant: "success" | "warning" | "info" | "purple" | "destructive" | "default" }> = {
  completed: { label: "completed", variant: "success" },
  delivered: { label: "delivered", variant: "success" },
  ready: { label: "ready", variant: "info" },
  preparing: { label: "preparing", variant: "purple" },
  pending: { label: "pending", variant: "warning" },
  cancelled: { label: "cancelled", variant: "destructive" },
}

function timeAgo(iso: string | null | undefined, t: typeof COPY.en): string {
  if (!iso) return ""
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return ""
  const mins = Math.max(0, Math.round((Date.now() - then) / 60000))
  if (mins < 1) return t.justNow
  if (mins < 60) return t.minAgo.replace("{mins}", String(mins))
  const hours = Math.floor(mins / 60)
  if (hours < 24) return (hours === 1 ? t.hourAgo : t.hoursAgo).replace("{hours}", String(hours))
  const days = Math.floor(hours / 24)
  return (days === 1 ? t.dayAgo : t.daysAgo).replace("{days}", String(days))
}

export default function CafeteriaDashboard() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  // `recent` is the newest 5 orders (window) returned alongside the paginated payload.
  const { data: orders } = useCafeteriaOrders({ limit: 5, recent: 1 })
  const { data: totals } = useCafeteriaTotals()

  const feedItems = (orders || []).map((o: any) => {
    const items = Array.isArray(o.items) ? o.items : []
    const summary = items.length
      ? items.map((i: any) => `${i.name || i.product_id} x${i.quantity}`).join(", ")
      : t.customOrder
    const known = BADGE_BY_STATUS[o.status]
    const badge = known
      ? { text: t[known.label], variant: known.variant }
      : { text: o.status || t.pending, variant: "default" as const }
    return {
      label: summary,
      detail: formatCurrency(o.total),
      time: timeAgo(o.created_at, t),
      icon: Coffee,
      badge,
    }
  })

  const revenue = (orders || []).reduce((sum: number, o: any) => sum + toNumber(o.total), 0)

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
            <StaggerItem><KPICard title={t.products} value={totals?.products ?? 0} icon={Coffee} /></StaggerItem>
            <StaggerItem><KPICard title={t.orders} value={totals?.orders ?? 0} icon={ShoppingCart} /></StaggerItem>
            <StaggerItem><KPICard title={t.recentRevenue} value={formatCurrency(revenue)} icon={DollarSign} iconColor="text-success" /></StaggerItem>
            <StaggerItem><KPICard title={t.posStatus} value={t.ready} icon={CheckCircle} /></StaggerItem>
          </div>
        </StaggerContainer>,
        <FadeInUp delay={0.2} key="section"><SectionHeader title={t.liveOrders} description={t.liveOrdersDesc} /></FadeInUp>,
        <ChartsGrid key="charts">
          <FeedCard
            title={t.recentOrders}
            description={t.recentOrdersDesc}
            items={feedItems}
            icon={ClipboardCheck}
            delay={0.4}
            emptyMessage={t.noOrders}
          />
          <PlaceholderCard title={t.salesAnalytics} description={t.salesAnalyticsDesc} icon={BarChart3} />
        </ChartsGrid>,
        <ChartsGrid key="more">
          <PlaceholderCard title={t.revenueBreakdown} description={t.revenueBreakdownDesc} icon={TrendingUp} />
          <QuickActionsWidget
            widgetId="cafeteria-quick-actions"
            title={t.quickActions}
            description={t.quickActionsDesc}
            icon={Clock}
            links={[
              { href: "/cafeteria/pos", label: t.newOrder, icon: Plus },
              { href: "/cafeteria/products", label: t.manageProducts, icon: Coffee },
              { href: "/cafeteria/reports", label: t.viewReports, icon: BarChart3 },
            ]}
          />
        </ChartsGrid>,
      ]}
    />
  )
}
