"use client"

import { useState } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useInventoryItems, useInventoryCategories, useCreateInventoryItem } from "@/hooks/queries"
import { formatCurrency, toNumber } from "@/lib/currency"
import { toast } from "@/hooks/use-toast"
import { Plus } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const EMPTY_FORM = { sku: "", name: "", category_id: "", unit: "", quantity: "", min_quantity: "", unit_price: "" }

const COPY = {
  en: {
    title: "Items", description: "Manage inventory stock and supplies",
    name: "Name", sku: "SKU", category: "Category", quantity: "Quantity", minStock: "Min Stock",
    unitPrice: "Unit Price", status: "Status",
    outOfStock: "Out of Stock", lowStock: "Low Stock", inStock: "In Stock",
    searchPlaceholder: "Search by name or SKU...", addItem: "Add Item", noItems: "No items found",
    newItem: "New Inventory Item", skuAndNameRequired: "SKU and name are required",
    itemCreated: "Item created", failedToCreate: "Failed to create item",
    categoryPlaceholder: "Category", unitPlaceholder: "Unit (e.g. piece, ream)",
    quantityPlaceholder: "Quantity", minStockPlaceholder: "Min Stock",
    unitPricePlaceholder: "Unit Price (ETB)", create: "Create", cancel: "Cancel",
  },
  am: {
    title: "እቃዎች", description: "የንብረት ክምችትንና አቅርቦቶችን ያስተዳድሩ",
    name: "ስም", sku: "SKU", category: "ምድብ", quantity: "ብዛት", minStock: "ዝቅተኛ ክምችት",
    unitPrice: "የአንድ እቃ ዋጋ", status: "ሁኔታ",
    outOfStock: "ከክምችት ውጪ", lowStock: "ዝቅተኛ ክምችት", inStock: "በክምችት ውስጥ",
    searchPlaceholder: "በስም ወይም በSKU ፈልግ...", addItem: "እቃ ጨምር", noItems: "ምንም እቃዎች አልተገኙም",
    newItem: "አዲስ የክምችት እቃ", skuAndNameRequired: "SKU እና ስም ያስፈልጋሉ",
    itemCreated: "እቃ ተፈጥሯል", failedToCreate: "እቃ መፍጠር አልተሳካም",
    categoryPlaceholder: "ምድብ", unitPlaceholder: "አሃድ (ለምሳሌ ቁራጭ፣ ሪም)",
    quantityPlaceholder: "ብዛት", minStockPlaceholder: "ዝቅተኛ ክምችት",
    unitPricePlaceholder: "የአንድ እቃ ዋጋ (ብር)", create: "ፍጠር", cancel: "ሰርዝ",
  },
  om: {
    title: "Meeshaalee", description: "Kuusaa qabeenyaa fi dhiyeessii bulchi",
    name: "Maqaa", sku: "SKU", category: "Ramaddii", quantity: "Baay'ina", minStock: "Kuusaa Xiqqaa",
    unitPrice: "Gatii Tokkoo", status: "Haala",
    outOfStock: "Kuusaa irraa bahaa", lowStock: "Kuusaa xiqqaa", inStock: "Kuusaa keessa jira",
    searchPlaceholder: "Maqaa yookaan SKU'n barbaadi...", addItem: "Meeshaa Dabali", noItems: "Meeshaalee hin argamne",
    newItem: "Meeshaa Kuusaa Haaraa", skuAndNameRequired: "SKU fi maqaan barbaachisu",
    itemCreated: "Meeshaan uumameera", failedToCreate: "Meeshaa uumuu hin dandeenye",
    categoryPlaceholder: "Ramaddii", unitPlaceholder: "Unka (fkn. citaa, reemii)",
    quantityPlaceholder: "Baay'ina", minStockPlaceholder: "Kuusaa Xiqqaa",
    unitPricePlaceholder: "Gatii Tokkoo (ETB)", create: "Uumi", cancel: "Haqi",
  },
  ti: {
    title: "እቃታት", description: "ክምችትን ኣቕርቦታትን ኣስተዳድር",
    name: "ስም", sku: "SKU", category: "ምድብ", quantity: "ብዝሒ", minStock: "ትሑት ክምችት",
    unitPrice: "ዋጋ ኣሃድ", status: "ኩነታት",
    outOfStock: "ካብ ክምችት ወጻኢ", lowStock: "ትሑት ክምችት", inStock: "ኣብ ክምችት ኣሎ",
    searchPlaceholder: "ብስም ወይ ብSKU ድለ...", addItem: "እቃ ደምር", noItems: "እቃታት ኣይተረኽቡን",
    newItem: "ሓድሽ እቃ ክምችት", skuAndNameRequired: "SKUን ስምን የድለዩ",
    itemCreated: "እቃ ተፈጢሩ", failedToCreate: "እቃ ምፍጣር ኣይተዓወተን",
    categoryPlaceholder: "ምድብ", unitPlaceholder: "ኣሃድ (ንኣብነት፡ ቁራጽ፣ ሪም)",
    quantityPlaceholder: "ብዝሒ", minStockPlaceholder: "ትሑት ክምችት",
    unitPricePlaceholder: "ዋጋ ኣሃድ (ETB)", create: "ፍጠር", cancel: "ሰርዝ",
  },
}

function statusBadge(item: any, t: { outOfStock: string; lowStock: string; inStock: string }) {
  if (toNumber(item.quantity) <= 0) return <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-700">{t.outOfStock}</span>
  if (toNumber(item.quantity) <= toNumber(item.min_quantity)) return <span className="rounded-full bg-yellow-100 px-2 py-0.5 text-xs text-yellow-700">{t.lowStock}</span>
  return <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-700">{t.inStock}</span>
}

export default function InventoryItemsPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [search, setSearch] = useState("")
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const { data: items, isLoading } = useInventoryItems({ limit: 100 })
  const { data: categories } = useInventoryCategories()
  const createMutation = useCreateInventoryItem()

  const categoryName = (id?: string | null) =>
    (categories || []).find((c: any) => c.id === id)?.name || "—"

  const filtered = (items || []).filter((i: any) => !search || i.name?.toLowerCase().includes(search.toLowerCase()) || i.sku?.toLowerCase().includes(search.toLowerCase()))

  const handleCreate = async () => {
    if (!form.sku || !form.name) {
      toast({ title: t.skuAndNameRequired, variant: "destructive" })
      return
    }
    try {
      await createMutation.mutateAsync({
        sku: form.sku,
        name: form.name,
        category_id: form.category_id || undefined,
        unit: form.unit || undefined,
        quantity: form.quantity === "" ? 0 : Number(form.quantity),
        min_quantity: form.min_quantity === "" ? 0 : Number(form.min_quantity),
        unit_price: form.unit_price === "" ? 0 : Number(form.unit_price),
      } as any)
      toast({ title: t.itemCreated })
      setForm(EMPTY_FORM)
      setShowForm(false)
    } catch (e: any) {
      toast({ title: t.failedToCreate, description: e?.response?.data?.detail, variant: "destructive" })
    }
  }

  return (
    <div className="space-y-6">
      <GenericListPage
        title={t.title} description={t.description}
        columns={[
          { key: "name", header: t.name, render: (i) => <span className="font-medium">{i.name}</span> },
          { key: "sku", header: t.sku, render: (i: any) => <span className="font-mono text-xs text-muted-foreground">{i.sku}</span> },
          { key: "category", header: t.category, render: (i: any) => <span>{categoryName(i.category_id)}</span> },
          { key: "qty", header: t.quantity, render: (i: any) => <span>{toNumber(i.quantity)} {i.unit || ""}</span> },
          { key: "min", header: t.minStock, render: (i: any) => <span>{toNumber(i.min_quantity)}</span> },
          { key: "value", header: t.unitPrice, render: (i: any) => <span className="font-mono">{formatCurrency(i.unit_price)}</span> },
          { key: "status", header: t.status, render: (i: any) => statusBadge(i, t) },
        ]}
        data={filtered} keyExtractor={(i) => i.id}
        loading={isLoading} searchPlaceholder={t.searchPlaceholder} onSearch={setSearch}
        onCreateLabel={t.addItem} onCreateClick={() => setShowForm(!showForm)}
        emptyTitle={t.noItems}
      />
      {showForm && (
        <Card>
          <CardHeader><CardTitle>{t.newItem}</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Input placeholder={t.sku} value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
            <Input placeholder={t.name} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Select value={form.category_id} onValueChange={(v) => setForm({ ...form, category_id: v })}>
              <SelectTrigger><SelectValue placeholder={t.categoryPlaceholder} /></SelectTrigger>
              <SelectContent>
                {(categories || []).map((c: any) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input placeholder={t.unitPlaceholder} value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
            <Input type="number" placeholder={t.quantityPlaceholder} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
            <Input type="number" placeholder={t.minStockPlaceholder} value={form.min_quantity} onChange={(e) => setForm({ ...form, min_quantity: e.target.value })} />
            <Input type="number" step="0.01" placeholder={t.unitPricePlaceholder} value={form.unit_price} onChange={(e) => setForm({ ...form, unit_price: e.target.value })} />
            <div className="sm:col-span-2 flex gap-2">
              <Button onClick={handleCreate}><Plus className="mr-2 h-4 w-4" />{t.create}</Button>
              <Button variant="outline" onClick={() => setShowForm(false)}>{t.cancel}</Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
