"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Package, AlertTriangle, CheckCircle, Loader2 } from "lucide-react"
import { useInventoryItems, useInventoryCategories } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    overview: "Inventory Overview",
    totalItems: "Total Items", lowStock: "Low Stock", outOfStock: "Out of Stock", categories: "Categories",
    lowStockItems: "Low Stock Items",
    item: "Item", category: "Category", currentStock: "Current Stock", minStock: "Min Stock", status: "Status",
    allStocked: "All items well stocked",
    critical: "Critical", low: "Low",
  },
  am: {
    overview: "የንብረት ክምችት አጠቃላይ እይታ",
    totalItems: "ጠቅላላ እቃዎች", lowStock: "አነስተኛ ክምችት", outOfStock: "ክምችት አልቀረም", categories: "ምድቦች",
    lowStockItems: "አነስተኛ ክምችት ያላቸው እቃዎች",
    item: "እቃ", category: "ምድብ", currentStock: "የአሁን ክምችት", minStock: "አነስተኛ ክምችት", status: "ሁኔታ",
    allStocked: "ሁሉም እቃዎች በቂ ክምችት አላቸው",
    critical: "አስቸኳይ", low: "ዝቅተኛ",
  },
  om: {
    overview: "Ilaalcha Kuusaa Qabeenyaa",
    totalItems: "Qabeenyota Waliigalaa", lowStock: "Kuusaa Gad Aanaa", outOfStock: "Kuusaa Dhabame", categories: "Ramaddiiwwan",
    lowStockItems: "Qabeenyota Kuusaa Gad Aanaa",
    item: "Qabeenya", category: "Ramaddii", currentStock: "Kuusaa Ammaa", minStock: "Kuusaa Xiqqaa", status: "Haala",
    allStocked: "Qabeenyonni hundi kuusaa gaarii qabu",
    critical: "Baay'ee Gad Aanaa", low: "Gad Aanaa",
  },
  ti: {
    overview: "ኣጠቃላይ ትዕይንቲ ክምችት",
    totalItems: "ጠቕላላ ኣቕሑ", lowStock: "ትሑት ክምችት", outOfStock: "ክምችት የለን", categories: "ምድባት",
    lowStockItems: "ትሑት ክምችት ዘለዎም ኣቕሑ",
    item: "ኣቕሓ", category: "ምድብ", currentStock: "ህሉው ክምችት", minStock: "ትሑት ክምችት", status: "ኩነታት",
    allStocked: "ኩሎም ኣቕሑ ኣብ ጽቡቕ ክምችት ኣለዉ",
    critical: "ወሳኒ", low: "ትሑት",
  },
}

export default function DirectorInventory() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: items, isLoading: itemsLoading } = useInventoryItems({ limit: 200 } as any)
  const { data: categories, isLoading: catsLoading } = useInventoryCategories()

  const loading = itemsLoading || catsLoading

  const itemsList = items || []
  const categoriesList = categories || []

  const lowStock = itemsList.filter((i: any) => i.quantity !== undefined && i.min_stock !== undefined && i.quantity <= i.min_stock)
  const outOfStock = itemsList.filter((i: any) => i.quantity === 0)

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold">{t.overview}</h1>
        <div className="flex items-center justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">{t.overview}</h1>
      <div className="grid gap-4 md:grid-cols-4">
        <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium">{t.totalItems}</CardTitle><Package className="h-4 w-4 text-blue-600" /></CardHeader><CardContent><div className="text-2xl font-bold">{itemsList.length}</div></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium">{t.lowStock}</CardTitle><AlertTriangle className="h-4 w-4 text-orange-600" /></CardHeader><CardContent><div className="text-2xl font-bold">{lowStock.length}</div></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium">{t.outOfStock}</CardTitle><Package className="h-4 w-4 text-red-600" /></CardHeader><CardContent><div className="text-2xl font-bold">{outOfStock.length}</div></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium">{t.categories}</CardTitle><CheckCircle className="h-4 w-4 text-green-600" /></CardHeader><CardContent><div className="text-2xl font-bold">{categoriesList.length}</div></CardContent></Card>
      </div>
      <Card>
        <CardHeader><CardTitle className="text-lg">{t.lowStockItems}</CardTitle></CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="p-4 font-medium">{t.item}</th>
                <th className="p-4 font-medium">{t.category}</th>
                <th className="p-4 font-medium">{t.currentStock}</th>
                <th className="p-4 font-medium">{t.minStock}</th>
                <th className="p-4 font-medium">{t.status}</th>
              </tr>
            </thead>
            <tbody>
              {lowStock.length === 0 ? (
                <tr><td colSpan={5} className="p-4 text-center text-muted-foreground">{t.allStocked}</td></tr>
              ) : lowStock.slice(0, 5).map((i: any, idx: number) => (
                <tr key={idx} className="border-b last:border-0 hover:bg-muted/50">
                  <td className="p-4 font-medium">{i.name || t.item}</td>
                  <td className="p-4 text-muted-foreground">{i.category_name || i.category_id || "—"}</td>
                  <td className="p-4">{i.quantity}</td>
                  <td className="p-4">{i.min_stock}</td>
                  <td className="p-4"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${i.quantity === 0 ? "bg-red-100 text-red-700" : "bg-orange-100 text-orange-700"}`}>{i.quantity === 0 ? t.critical : t.low}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
