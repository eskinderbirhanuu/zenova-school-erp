"use client"

import { useState } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useInventoryCategories, useCreateInventoryCategory } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import { Plus } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "Inventory Categories",
    cancel: "Cancel",
    newCategory: "New Category",
    namePlaceholder: "Category name",
    descriptionPlaceholder: "Description (optional)",
    create: "Create",
    name: "Name",
    description: "Description",
    loading: "Loading...",
    noCategories: "No categories",
    categoryCreated: "Category created",
    failed: "Failed",
  },
  am: {
    heading: "የንብረት ክምችት ምድቦች",
    cancel: "ሰርዝ",
    newCategory: "አዲስ ምድብ",
    namePlaceholder: "የምድብ ስም",
    descriptionPlaceholder: "መግለጫ (አማራጭ)",
    create: "ፍጠር",
    name: "ስም",
    description: "መግለጫ",
    loading: "በመጫን ላይ...",
    noCategories: "ምድቦች የሉም",
    categoryCreated: "ምድብ ተፈጥሯል",
    failed: "አልተሳካም",
  },
  om: {
    heading: "Ramaddiiwwan Kuusaa Qabeenyaa",
    cancel: "Haqi",
    newCategory: "Ramaddii Haaraa",
    namePlaceholder: "Maqaa ramaddii",
    descriptionPlaceholder: "Ibsa (filannoo)",
    create: "Uumi",
    name: "Maqaa",
    description: "Ibsa",
    loading: "Fe'aa jira...",
    noCategories: "Ramaddiiwwan hin jiru",
    categoryCreated: "Ramaddiin uumameera",
    failed: "Hin milkoofne",
  },
  ti: {
    heading: "ምድባት ክምችት ንብረት",
    cancel: "ሰርዝ",
    newCategory: "ሓድሽ ምድብ",
    namePlaceholder: "ስም ምድብ",
    descriptionPlaceholder: "መግለጺ (ኣማራጺ)",
    create: "ፍጠር",
    name: "ስም",
    description: "መግለጺ",
    loading: "ይጽዕን ኣሎ...",
    noCategories: "ምድባት የለዉን",
    categoryCreated: "ምድብ ተፈጢሩ",
    failed: "ኣይተዓወተን",
  },
}

export default function InventoryCategoriesPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ name: "", description: "" })
  const { data: categories, isLoading } = useInventoryCategories()
  const createMutation = useCreateInventoryCategory()

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    try { await createMutation.mutateAsync(form as any); toast({ title: t.categoryCreated }); setShowForm(false); setForm({ name: "", description: "" }) } catch { toast({ title: t.failed, variant: "destructive" }) }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">{t.heading}</h1>
        <Button onClick={() => setShowForm(!showForm)}><Plus className="mr-1 h-4 w-4" />{showForm ? t.cancel : t.newCategory}</Button>
      </div>
      {showForm && (
        <Card>
          <CardContent className="pt-6">
            <form onSubmit={handleCreate} className="flex gap-4">
              <Input placeholder={t.namePlaceholder} value={form.name} onChange={e => setForm({...form, name: e.target.value})} required className="max-w-xs" />
              <Input placeholder={t.descriptionPlaceholder} value={form.description} onChange={e => setForm({...form, description: e.target.value})} className="max-w-sm" />
              <Button type="submit">{t.create}</Button>
            </form>
          </CardContent>
        </Card>
      )}
      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="p-4 font-medium">{t.name}</th><th className="p-4 font-medium">{t.description}</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && <tr><td colSpan={2} className="p-8 text-center">{t.loading}</td></tr>}
              {!isLoading && (categories || []).map((c: any) => (
                <tr key={c.id} className="border-b last:border-0 hover:bg-muted/50">
                  <td className="p-4 font-medium">{c.name}</td><td className="p-4 text-muted-foreground">{c.description || "—"}</td>
                </tr>
              ))}
              {!isLoading && (categories || []).length === 0 && <tr><td colSpan={2} className="p-8 text-center text-muted-foreground">{t.noCategories}</td></tr>}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
