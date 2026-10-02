"use client"

import { useMemo, useState } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useBooks, useLibraryCategories, useCreateBook } from "@/hooks/queries"
import { toNumber } from "@/lib/currency"
import { toast } from "@/hooks/use-toast"
import { Plus } from "lucide-react"

// §10.33: category filter now selects by category_id (rows carry only the id —
// matching by name never matched anything and filtered the table to zero),
// category/copies/available columns read the real API fields, and an Add Book
// form finally wires the existing POST /library/books endpoint into the UI.
const EMPTY_FORM = { title: "", author: "", isbn: "", category_id: "", total_quantity: "", shelf_location: "" }

export default function LibraryBooksPage() {
  const [search, setSearch] = useState("")
  const [categoryFilter, setCategoryFilter] = useState("")
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const { data: books, isLoading: loading } = useBooks({ limit: 100 })
  const { data: categories } = useLibraryCategories()
  const createMutation = useCreateBook()

  const categoryName = useMemo(() => {
    const map = new Map((categories || []).map((c: any) => [c.id, c.name]))
    return (id?: string | null) => (id ? map.get(id) || "—" : "—")
  }, [categories])

  const filtered = (books ?? []).filter((b: any) => {
    const matchSearch =
      !search ||
      b.title?.toLowerCase().includes(search.toLowerCase()) ||
      b.author?.toLowerCase().includes(search.toLowerCase()) ||
      b.isbn?.includes(search)
    const matchCategory = !categoryFilter || b.category_id === categoryFilter
    return matchSearch && matchCategory
  }) as any[]

  const handleCreate = async () => {
    if (!form.title) {
      toast({ title: "Title is required", variant: "destructive" })
      return
    }
    try {
      await createMutation.mutateAsync({
        title: form.title,
        author: form.author || undefined,
        isbn: form.isbn || undefined,
        category_id: form.category_id || undefined,
        total_quantity: form.total_quantity === "" ? 1 : Number(form.total_quantity),
        shelf_location: form.shelf_location || undefined,
      } as any)
      toast({ title: "Book added to catalogue" })
      setForm(EMPTY_FORM)
      setShowForm(false)
    } catch (e: any) {
      toast({ title: "Failed to add book", description: e?.response?.data?.detail || undefined, variant: "destructive" })
    }
  }

  return (
    <div className="space-y-6">
      <GenericListPage
        title="Books"
        description="Manage library catalog"
        columns={[
          { key: "title", header: "Title", render: (b) => <span className="font-medium">{b.title}</span> },
          { key: "author", header: "Author", render: (b) => <span>{b.author || "—"}</span> },
          { key: "isbn", header: "ISBN", render: (b) => <span className="font-mono text-xs">{b.isbn || "—"}</span> },
          { key: "category", header: "Category", render: (b: any) => <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs">{categoryName(b.category_id)}</span> },
          { key: "copies", header: "Copies", render: (b: any) => <span>{toNumber(b.total_quantity)}</span> },
          {
            key: "available", header: "Available",
            render: (b: any) => {
              const avail = toNumber(b.available_quantity)
              return <span className={`font-medium ${avail > 0 ? "text-green-600" : "text-red-600"}`}>{avail}</span>
            },
          },
        ]}
        data={filtered}
        keyExtractor={(b) => b.id}
        loading={loading}
        searchPlaceholder="Search by title, author or ISBN..."
        onSearch={setSearch}
        emptyTitle="No books found"
        onCreateLabel="Add Book"
        onCreateClick={() => setShowForm(!showForm)}
        extraFilters={
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm">
            <option value="">All Categories</option>
            {(categories ?? []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        }
      />
      {showForm && (
        <Card>
          <CardHeader><CardTitle>Add Book</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Input placeholder="Title *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <Input placeholder="Author" value={form.author} onChange={(e) => setForm({ ...form, author: e.target.value })} />
            <Input placeholder="ISBN" value={form.isbn} onChange={(e) => setForm({ ...form, isbn: e.target.value })} />
            <Select value={form.category_id} onValueChange={(v) => setForm({ ...form, category_id: v })}>
              <SelectTrigger><SelectValue placeholder="Category" /></SelectTrigger>
              <SelectContent>
                {(categories || []).map((c: any) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input type="number" min="1" placeholder="Total copies" value={form.total_quantity} onChange={(e) => setForm({ ...form, total_quantity: e.target.value })} />
            <Input placeholder="Shelf location (e.g. A1)" value={form.shelf_location} onChange={(e) => setForm({ ...form, shelf_location: e.target.value })} />
            <div className="sm:col-span-2 flex gap-2">
              <Button onClick={handleCreate} disabled={createMutation.isPending}><Plus className="mr-2 h-4 w-4" />{createMutation.isPending ? "Adding…" : "Add Book"}</Button>
              <Button variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
