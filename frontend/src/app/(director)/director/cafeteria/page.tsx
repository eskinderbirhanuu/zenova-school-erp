"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Coffee, DollarSign, ShoppingCart, Loader2 } from "lucide-react"
import { useCafeteriaOrders, useCafeteriaTotals, useCafeteriaProducts } from "@/hooks/queries"
import { formatCurrency, toNumber } from "@/lib/currency"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "Cafeteria Overview", totalOrders: "Total Orders",
    revenue: "Revenue", products: "Products",
  },
  am: {
    heading: "የካፊቴሪያ አጠቃላይ እይታ", totalOrders: "ጠቅላላ ትዕዛዞች",
    revenue: "ገቢ", products: "ምርቶች",
  },
  om: {
    heading: "Ilaalcha Kafiteeriyaa", totalOrders: "Ajaja Waliigalaa",
    revenue: "Galii", products: "Oomishaalee",
  },
  ti: {
    heading: "ሓፈሻዊ ትርኢት ካፊቴሪያ", totalOrders: "ጠቅላላ ትእዛዛት",
    revenue: "ኣታዊ", products: "ፍርያት",
  },
}

export default function DirectorCafeteria() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: products, isLoading: productsLoading } = useCafeteriaProducts({ limit: 100 } as any)
  const { data: orders, isLoading: ordersLoading } = useCafeteriaOrders({ limit: 100 } as any)
  const { data: totals, isLoading: totalsLoading } = useCafeteriaTotals()

  const loading = productsLoading || ordersLoading || totalsLoading

  const productsList = products || []
  const ordersList = orders || []

  const totalRevenue = ordersList.reduce((s: number, o: any) => s + toNumber(o.total), 0)

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold">{t.heading}</h1>
        <div className="flex items-center justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">{t.heading}</h1>
      <div className="grid gap-4 md:grid-cols-3">
        <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium">{t.totalOrders}</CardTitle><ShoppingCart className="h-4 w-4 text-blue-600" /></CardHeader><CardContent><div className="text-2xl font-bold">{totals?.orders ?? ordersList.length}</div></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium">{t.revenue}</CardTitle><DollarSign className="h-4 w-4 text-green-600" /></CardHeader><CardContent><div className="text-2xl font-bold">{formatCurrency(totalRevenue)}</div></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium">{t.products}</CardTitle><Coffee className="h-4 w-4 text-purple-600" /></CardHeader><CardContent><div className="text-2xl font-bold">{totals?.products ?? productsList.length}</div></CardContent></Card>
      </div>
    </div>
  )
}
