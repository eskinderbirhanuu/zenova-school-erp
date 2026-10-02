"use client"

import { useState } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useCafeteriaProducts, useCreateCafeteriaProduct, useUpdateCafeteriaProduct } from "@/hooks/queries"
import { formatCurrency, toNumber } from "@/lib/currency"
import { toast } from "@/hooks/use-toast"
import { Plus, Pencil } from "lucide-react"

const EMPTY_FORM = { name: "", price: "", category: "", description: "", stock: "" }

export default function CafeteriaProductsPage() {
  const { data: products, isLoading } = useCafeteriaProducts({ limit: 100 })
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const createProductMutation = useCreateCafeteriaProduct()
  const updateProductMutation = useUpdateCafeteriaProduct()

  const startEdit = (p: any) => {
    setEditingId(p.id)
    setShowForm(true)
    setForm({
      name: p.name || "",
      price: String(toNumber(p.price)),
      category: p.category || "",
      description: p.description || "",
      stock: p.stock != null ? String(p.stock) : "",
    })
  }

  const resetForm = () => {
    setShowForm(false)
    setEditingId(null)
    setForm(EMPTY_FORM)
  }

  const handleSave = async () => {
    if (!form.name || !form.price) {
      toast({ title: "Name and price are required", variant: "destructive" })
      return
    }
    const payload: any = {
      name: form.name,
      price: Number(form.price),
      category: form.category || undefined,
      stock: form.stock !== "" ? Number(form.stock) : undefined,
    }
    try {
      if (editingId) {
        await updateProductMutation.mutateAsync({ id: editingId, ...payload })
        toast({ title: "Product updated" })
      } else {
        await createProductMutation.mutateAsync(payload)
        toast({ title: "Product created" })
      }
      resetForm()
    } catch {
      toast({ title: editingId ? "Failed to update product" : "Failed to create product", variant: "destructive" })
    }
  }

  return (
    <div className="space-y-6">
      <GenericListPage
        title="Products" description="Manage cafeteria products and pricing"
        columns={[
          { key: "name", header: "Name", render: (p) => <span className="font-medium">{p.name}</span> },
          { key: "category", header: "Category", render: (p) => <span>{p.category || "\u2014"}</span> },
          { key: "price", header: "Price", render: (p: any) => <span className="font-mono">{formatCurrency(p.price)}</span> },
          { key: "stock", header: "Stock", render: (p: any) => (
            <span className={toNumber(p.stock) <= 5 ? "text-red-600 font-medium" : ""}>{p.stock ?? 0}</span>
          ) },
          { key: "actions", header: "", render: (p: any) => (
            <Button variant="ghost" size="sm" onClick={() => startEdit(p)}><Pencil className="h-3 w-3" /> Edit</Button>
          ) },
        ]}
        data={products || []} keyExtractor={(p) => p.id}
        loading={isLoading} emptyTitle="No products found"
        actions={<Button onClick={() => { resetForm(); setShowForm(true) }}><Plus className="mr-2 h-4 w-4" />Add Product</Button>}
      />
      {showForm && (
        <Card>
          <CardHeader><CardTitle>{editingId ? "Edit Product" : "New Product"}</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Input placeholder="Product Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input type="number" step="0.01" placeholder="Price (ETB)" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
            <Input placeholder="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            <Input type="number" placeholder="Stock" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} />
            <div className="sm:col-span-2 flex gap-2"><Button onClick={handleSave}>{editingId ? "Save Changes" : "Create"}</Button><Button variant="outline" onClick={resetForm}>Cancel</Button></div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
