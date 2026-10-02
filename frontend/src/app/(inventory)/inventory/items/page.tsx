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

const EMPTY_FORM = { sku: "", name: "", category_id: "", unit: "", quantity: "", min_quantity: "", unit_price: "" }

function statusBadge(item: any) {
  if (toNumber(item.quantity) <= 0) return <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-700">Out of Stock</span>
  if (toNumber(item.quantity) <= toNumber(item.min_quantity)) return <span className="rounded-full bg-yellow-100 px-2 py-0.5 text-xs text-yellow-700">Low Stock</span>
  return <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-700">In Stock</span>
}

export default function InventoryItemsPage() {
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
      toast({ title: "SKU and name are required", variant: "destructive" })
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
      toast({ title: "Item created" })
      setForm(EMPTY_FORM)
      setShowForm(false)
    } catch (e: any) {
      toast({ title: "Failed to create item", description: e?.response?.data?.detail, variant: "destructive" })
    }
  }

  return (
    <div className="space-y-6">
      <GenericListPage
        title="Items" description="Manage inventory stock and supplies"
        columns={[
          { key: "name", header: "Name", render: (i) => <span className="font-medium">{i.name}</span> },
          { key: "sku", header: "SKU", render: (i: any) => <span className="font-mono text-xs text-muted-foreground">{i.sku}</span> },
          { key: "category", header: "Category", render: (i: any) => <span>{categoryName(i.category_id)}</span> },
          { key: "qty", header: "Quantity", render: (i: any) => <span>{toNumber(i.quantity)} {i.unit || ""}</span> },
          { key: "min", header: "Min Stock", render: (i: any) => <span>{toNumber(i.min_quantity)}</span> },
          { key: "value", header: "Unit Price", render: (i: any) => <span className="font-mono">{formatCurrency(i.unit_price)}</span> },
          { key: "status", header: "Status", render: (i: any) => statusBadge(i) },
        ]}
        data={filtered} keyExtractor={(i) => i.id}
        loading={isLoading} searchPlaceholder="Search by name or SKU..." onSearch={setSearch}
        onCreateLabel="Add Item" onCreateClick={() => setShowForm(!showForm)}
        emptyTitle="No items found"
      />
      {showForm && (
        <Card>
          <CardHeader><CardTitle>New Inventory Item</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Input placeholder="SKU" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
            <Input placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Select value={form.category_id} onValueChange={(v) => setForm({ ...form, category_id: v })}>
              <SelectTrigger><SelectValue placeholder="Category" /></SelectTrigger>
              <SelectContent>
                {(categories || []).map((c: any) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input placeholder="Unit (e.g. piece, ream)" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
            <Input type="number" placeholder="Quantity" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
            <Input type="number" placeholder="Min Stock" value={form.min_quantity} onChange={(e) => setForm({ ...form, min_quantity: e.target.value })} />
            <Input type="number" step="0.01" placeholder="Unit Price (ETB)" value={form.unit_price} onChange={(e) => setForm({ ...form, unit_price: e.target.value })} />
            <div className="sm:col-span-2 flex gap-2">
              <Button onClick={handleCreate}><Plus className="mr-2 h-4 w-4" />Create</Button>
              <Button variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
