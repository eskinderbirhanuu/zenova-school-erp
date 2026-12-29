"use client"

import { useState } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useCafeteriaProducts, useCreateCafeteriaProduct } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import { formatCurrency } from "@/lib/currency"
import { pick, useLang } from "@/lib/i18n"
import { Plus } from "lucide-react"

const COPY = {
  en: {
    title: "Products",
    description: "Manage cafeteria products and pricing",
    name: "Name",
    category: "Category",
    price: "Price",
    descriptionCol: "Description",
    noProducts: "No products found",
    addProduct: "Add Product",
    newProduct: "New Product",
    productName: "Product Name",
    pricePlaceholder: "Price",
    categoryPlaceholder: "Category",
    descriptionPlaceholder: "Description",
    create: "Create",
    cancel: "Cancel",
    requiredError: "Name and price are required",
    created: "Product created",
    createFailed: "Failed to create product",
  },
  am: {
    title: "ምርቶች",
    description: "የካፊቴሪያ ምርቶችንና ዋጋዎችን ያስተዳድሩ",
    name: "ስም",
    category: "ምድብ",
    price: "ዋጋ",
    descriptionCol: "መግለጫ",
    noProducts: "ምርቶች አልተገኙም",
    addProduct: "ምርት ጨምር",
    newProduct: "አዲስ ምርት",
    productName: "የምርት ስም",
    pricePlaceholder: "ዋጋ",
    categoryPlaceholder: "ምድብ",
    descriptionPlaceholder: "መግለጫ",
    create: "ፍጠር",
    cancel: "ሰርዝ",
    requiredError: "ስምና ዋጋ ያስፈልጋሉ",
    created: "ምርት ተፈጥሯል",
    createFailed: "ምርት መፍጠር አልተሳካም",
  },
  om: {
    title: "Oomishaalee",
    description: "Oomishaalee kafiteeriyaa fi gatii isaanii bulchi",
    name: "Maqaa",
    category: "Ramaddii",
    price: "Gatii",
    descriptionCol: "Ibsa",
    noProducts: "Oomishaaleen hin argamne",
    addProduct: "Oomisha dabali",
    newProduct: "Oomisha Haaraa",
    productName: "Maqaa Oomishaa",
    pricePlaceholder: "Gatii",
    categoryPlaceholder: "Ramaddii",
    descriptionPlaceholder: "Ibsa",
    create: "Uumi",
    cancel: "Haqi",
    requiredError: "Maqaan fi gatiin barbaachisu",
    created: "Oomishni uumameera",
    createFailed: "Oomisha uumuu hin milkoofne",
  },
  ti: {
    title: "ምርታት",
    description: "ናይ ካፊቴርያ ምርታትን ዋጋታትን ኣመሓድር",
    name: "ስም",
    category: "ምድብ",
    price: "ዋጋ",
    descriptionCol: "መግለጺ",
    noProducts: "ምርታት ኣይተረኽቡን",
    addProduct: "ምርቲ ወስኽ",
    newProduct: "ሓድሽ ምርቲ",
    productName: "ስም ምርቲ",
    pricePlaceholder: "ዋጋ",
    categoryPlaceholder: "ምድብ",
    descriptionPlaceholder: "መግለጺ",
    create: "ፍጠር",
    cancel: "ሰርዝ",
    requiredError: "ስምን ዋጋን ክህሉ ኣለዎም",
    created: "ምርቲ ተፈጢሩ",
    createFailed: "ምርቲ ምፍጣር ኣይሰለጠን",
  },
}

export default function CafeteriaProductsPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: products, isLoading } = useCafeteriaProducts({ limit: 100 })
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ name: "", price: "", category: "", description: "" })
  const createProductMutation = useCreateCafeteriaProduct()

  const handleCreate = async () => {
    if (!form.name || !form.price) { toast({ title: t.requiredError, variant: "destructive" }); return }
    try {
      await createProductMutation.mutateAsync({ name: form.name, price: Number(form.price), category: form.category || undefined, description: form.description || undefined } as any)
      toast({ title: t.created }); setShowForm(false); setForm({ name: "", price: "", category: "", description: "" })
    } catch { toast({ title: t.createFailed, variant: "destructive" }) }
  }

  return (
    <div className="space-y-6">
      <GenericListPage
        title={t.title} description={t.description}
        columns={[
          { key: "name", header: t.name, render: (p) => <span className="font-medium">{p.name}</span> },
          { key: "category", header: t.category, render: (p) => <span>{p.category || "\u2014"}</span> },
          { key: "price", header: t.price, render: (p: any) => <span className="font-mono tabular-nums">{formatCurrency(p.price || p.unit_price || 0)}</span> },
          { key: "desc", header: t.descriptionCol, render: (p: any) => <span className="text-muted-foreground">{p.description || "\u2014"}</span> },
        ]}
        data={products || []} keyExtractor={(p) => p.id}
        loading={isLoading} emptyTitle={t.noProducts}
        actions={<Button onClick={() => setShowForm(!showForm)}><Plus className="mr-2 h-4 w-4" />{t.addProduct}</Button>}
      />
      {showForm && (
        <Card>
          <CardHeader><CardTitle>{t.newProduct}</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Input placeholder={t.productName} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input type="number" step="0.01" placeholder={t.pricePlaceholder} value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
            <Input placeholder={t.categoryPlaceholder} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            <Input placeholder={t.descriptionPlaceholder} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <div className="sm:col-span-2 flex gap-2"><Button onClick={handleCreate}>{t.create}</Button><Button variant="outline" onClick={() => setShowForm(false)}>{t.cancel}</Button></div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
