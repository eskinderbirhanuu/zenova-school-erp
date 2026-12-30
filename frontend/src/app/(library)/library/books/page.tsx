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
import { pick, useLang } from "@/lib/i18n"

// §10.33: category filter now selects by category_id (rows carry only the id —
// matching by name never matched anything and filtered the table to zero),
// category/copies/available columns read the real API fields, and an Add Book
// form finally wires the existing POST /library/books endpoint into the UI.
const EMPTY_FORM = { title: "", author: "", isbn: "", category_id: "", total_quantity: "", shelf_location: "" }

const COPY = {
  en: {
    books: "Books", description: "Manage library catalog",
    colTitle: "Title", colAuthor: "Author", colIsbn: "ISBN", colCategory: "Category",
    colCopies: "Copies", colAvailable: "Available",
    searchPlaceholder: "Search by title, author or ISBN...",
    emptyTitle: "No books found", addBook: "Add Book", adding: "Adding…", cancel: "Cancel",
    allCategories: "All Categories",
    titleRequired: "Title is required", added: "Book added to catalogue", addFailed: "Failed to add book",
    titlePlaceholder: "Title *", authorPlaceholder: "Author", isbnPlaceholder: "ISBN",
    categoryPlaceholder: "Category", totalCopies: "Total copies",
    shelfPlaceholder: "Shelf location (e.g. A1)",
  },
  am: {
    books: "መጻሕፍት", description: "የቤተ-መጻሕፍት ካታሎግ ያስተዳድሩ",
    colTitle: "ርዕስ", colAuthor: "ደራሲ", colIsbn: "ISBN", colCategory: "ምድብ",
    colCopies: "ቅጂዎች", colAvailable: "ያለው",
    searchPlaceholder: "በርዕስ፣ በደራሲ ወይም በISBN ፈልግ...",
    emptyTitle: "ምንም መጻሕፍት አልተገኙም", addBook: "መጽሐፍ ጨምር", adding: "በመጨመር ላይ…", cancel: "ተወው",
    allCategories: "ሁሉም ምድቦች",
    titleRequired: "ርዕስ ያስፈልጋል", added: "መጽሐፉ ወደ ካታሎግ ተጨምሯል", addFailed: "መጽሐፍ መጨመር አልተሳካም",
    titlePlaceholder: "ርዕስ *", authorPlaceholder: "ደራሲ", isbnPlaceholder: "ISBN",
    categoryPlaceholder: "ምድብ", totalCopies: "አጠቃላይ ቅጂዎች",
    shelfPlaceholder: "የመደርዴያ ቦታ (ለምሳሌ A1)",
  },
  om: {
    books: "Kitaabilee", description: "Kaataaloogii manaa kitaabaa bulchi",
    colTitle: "Mata Duree", colAuthor: "Barreessaa", colIsbn: "ISBN", colCategory: "Ramaddii",
    colCopies: "Koppiiwwan", colAvailable: "Jiru",
    searchPlaceholder: "Mata dureen, barreessaan yookaan ISBN barbaadi...",
    emptyTitle: "Kitaableen hin argamne", addBook: "Kitaaba Dabali", adding: "Dabalaa jira…", cancel: "Dhiisi",
    allCategories: "Ramaddii Hunda",
    titleRequired: "Mata dureen barbaachisa", added: "Kitaabni kaataaloogii dabalaman", addFailed: "Kitaaba dabaluu hin milkoofne",
    titlePlaceholder: "Mata Duree *", authorPlaceholder: "Barreessaa", isbnPlaceholder: "ISBN",
    categoryPlaceholder: "Ramaddii", totalCopies: "Koppiiwwan Waliigalaa",
    shelfPlaceholder: "Bakka shelves (fkn A1)",
  },
  ti: {
    books: "መጻሕፍቲ", description: "ካታሎግ ቤት መጻሕፍቲ ኣስተዳድር",
    colTitle: "ኣርእስቲ", colAuthor: "ደራሲ", colIsbn: "ISBN", colCategory: "ምድብ",
    colCopies: "ቅዳሓት", colAvailable: "ዝርከብ",
    searchPlaceholder: "ብኣርእስቲ፣ ብደራሲ ወይም ብISBN ድለ...",
    emptyTitle: "ዋላ ሓደ መጽሓፍ ኣይተረኽበን", addBook: "መጽሓፍ ወስኽ", adding: "ይውስኽ ኣሎ…", cancel: "ሰርዝ",
    allCategories: "ኩሎም ምድባት",
    titleRequired: "ኣርእስቲ ኣድላዪ እዩ", added: "መጽሓፍ ናብ ካታሎግ ተወሲኹ", addFailed: "መጽሓፍ ምውሳኽ ኣይተዓወተን",
    titlePlaceholder: "ኣርእስቲ *", authorPlaceholder: "ደራሲ", isbnPlaceholder: "ISBN",
    categoryPlaceholder: "ምድብ", totalCopies: "ጠቕላላ ቅዳሓት",
    shelfPlaceholder: "ቦታ መሰለፊያ (ንኣብነት A1)",
  },
}

export default function LibraryBooksPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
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
      toast({ title: t.titleRequired, variant: "destructive" })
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
      toast({ title: t.added })
      setForm(EMPTY_FORM)
      setShowForm(false)
    } catch (e: any) {
      toast({ title: t.addFailed, description: e?.response?.data?.detail || undefined, variant: "destructive" })
    }
  }

  return (
    <div className="space-y-6">
      <GenericListPage
        title={t.books}
        description={t.description}
        columns={[
          { key: "title", header: t.colTitle, render: (b) => <span className="font-medium">{b.title}</span> },
          { key: "author", header: t.colAuthor, render: (b) => <span>{b.author || "—"}</span> },
          { key: "isbn", header: t.colIsbn, render: (b) => <span className="font-mono text-xs">{b.isbn || "—"}</span> },
          { key: "category", header: t.colCategory, render: (b: any) => <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs">{categoryName(b.category_id)}</span> },
          { key: "copies", header: t.colCopies, render: (b: any) => <span>{toNumber(b.total_quantity)}</span> },
          {
            key: "available", header: t.colAvailable,
            render: (b: any) => {
              const avail = toNumber(b.available_quantity)
              return <span className={`font-medium ${avail > 0 ? "text-green-600" : "text-red-600"}`}>{avail}</span>
            },
          },
        ]}
        data={filtered}
        keyExtractor={(b) => b.id}
        loading={loading}
        searchPlaceholder={t.searchPlaceholder}
        onSearch={setSearch}
        emptyTitle={t.emptyTitle}
        onCreateLabel={t.addBook}
        onCreateClick={() => setShowForm(!showForm)}
        extraFilters={
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm">
            <option value="">{t.allCategories}</option>
            {(categories ?? []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        }
      />
      {showForm && (
        <Card>
          <CardHeader><CardTitle>{t.addBook}</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Input placeholder={t.titlePlaceholder} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <Input placeholder={t.authorPlaceholder} value={form.author} onChange={(e) => setForm({ ...form, author: e.target.value })} />
            <Input placeholder={t.isbnPlaceholder} value={form.isbn} onChange={(e) => setForm({ ...form, isbn: e.target.value })} />
            <Select value={form.category_id} onValueChange={(v) => setForm({ ...form, category_id: v })}>
              <SelectTrigger><SelectValue placeholder={t.categoryPlaceholder} /></SelectTrigger>
              <SelectContent>
                {(categories || []).map((c: any) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input type="number" min="1" placeholder={t.totalCopies} value={form.total_quantity} onChange={(e) => setForm({ ...form, total_quantity: e.target.value })} />
            <Input placeholder={t.shelfPlaceholder} value={form.shelf_location} onChange={(e) => setForm({ ...form, shelf_location: e.target.value })} />
            <div className="sm:col-span-2 flex gap-2">
              <Button onClick={handleCreate} disabled={createMutation.isPending}><Plus className="mr-2 h-4 w-4" />{createMutation.isPending ? t.adding : t.addBook}</Button>
              <Button variant="outline" onClick={() => setShowForm(false)}>{t.cancel}</Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
