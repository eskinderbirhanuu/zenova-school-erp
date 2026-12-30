"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { BookOpen, BookCheck, Loader2 } from "lucide-react"
import { useBooks, useBorrowings } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "Library Overview",
    totalBooks: "Total Books",
    borrowed: "Borrowed",
    available: "Available",
    recent: "Recent Borrowings",
    book: "Book",
    borrower: "Borrower",
    borrowDate: "Borrow Date",
    dueDate: "Due Date",
    status: "Status",
    noBorrowings: "No borrowings yet",
    unknown: "Unknown",
    stBorrowed: "borrowed",
    stOverdue: "overdue",
    stReturned: "returned",
  },
  am: {
    heading: "የቤተ መጻሕፍት አጠቃላይ እይታ",
    totalBooks: "ጠቅላላ መጻሕፍት",
    borrowed: "የተወሰዱ",
    available: "ያሉ",
    recent: "የቅርብ ጊዜ ውሰቶች",
    book: "መጽሐፍ",
    borrower: "ተወሳኝ",
    borrowDate: "የውሰት ቀን",
    dueDate: "የመመለሻ ቀን",
    status: "ሁኔታ",
    noBorrowings: "እስካሁን ውሰት የለም",
    unknown: "ያልታወቀ",
    stBorrowed: "ተውስቷል",
    stOverdue: "ጊዜው አልፏል",
    stReturned: "ተመልሷል",
  },
  om: {
    heading: "Ilaalcha Mana Kitaabaa",
    totalBooks: "Kitaabota Waliigalaa",
    borrowed: "Liqeeffame",
    available: "Jiraa",
    recent: "Liqaa Dhihaa",
    book: "Kitaaba",
    borrower: "Liqeessaa",
    borrowDate: "Guyyaa Liqaa",
    dueDate: "Guyyaa Deebii",
    status: "Haala",
    noBorrowings: "Ammaaf liqaan hin jiru",
    unknown: "Hin beekamu",
    stBorrowed: "liqeeffame",
    stOverdue: "yeroon darbe",
    stReturned: "deebi'eera",
  },
  ti: {
    heading: "ኣጠቃላይ ትዕይንቲ ቤተ መጻሕፍቲ",
    totalBooks: "ጠቕላላ መጻሕፍቲ",
    borrowed: "ዝተለገሱ",
    available: "ዝርከቡ",
    recent: "ናይ ቀረባ እዋን ውሰታት",
    book: "መጽሓፍ",
    borrower: "ተለጋሲ",
    borrowDate: "ዕለት ውሰት",
    dueDate: "ዕለት መምለሲ",
    status: "ኩነታት",
    noBorrowings: "ክሳብ ሕጂ ውሰት የለን",
    unknown: "ዘይፍለጥ",
    stBorrowed: "ተለጊሱ",
    stOverdue: "ጊዜኡ ሓሊፉ",
    stReturned: "ተመሊሱ",
  },
}

export default function DirectorLibrary() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: books, isLoading: booksLoading } = useBooks({ limit: 100 } as any)
  const { data: borrowings, isLoading: borrowLoading } = useBorrowings({ limit: 100 } as any)

  const loading = booksLoading || borrowLoading

  const booksList = books || []
  const borrowingsList = borrowings || []

  const borrowedCount = borrowingsList.filter((b: any) => b.status === "borrowed" || !b.returned_at).length
  const availableCount = booksList.length - borrowedCount

  const statusLabel = (s: string) => s === "borrowed" ? t.stBorrowed : s === "overdue" ? t.stOverdue : s === "returned" ? t.stReturned : s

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
        <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium">{t.totalBooks}</CardTitle><BookOpen className="h-4 w-4 text-blue-600" /></CardHeader><CardContent><div className="text-2xl font-bold">{booksList.length.toLocaleString()}</div></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium">{t.borrowed}</CardTitle><BookCheck className="h-4 w-4 text-orange-600" /></CardHeader><CardContent><div className="text-2xl font-bold">{borrowedCount}</div></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium">{t.available}</CardTitle><BookOpen className="h-4 w-4 text-green-600" /></CardHeader><CardContent><div className="text-2xl font-bold">{availableCount.toLocaleString()}</div></CardContent></Card>
      </div>
      <Card>
        <CardHeader><CardTitle className="text-lg">{t.recent}</CardTitle></CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="p-4 font-medium">{t.book}</th>
                <th className="p-4 font-medium">{t.borrower}</th>
                <th className="p-4 font-medium">{t.borrowDate}</th>
                <th className="p-4 font-medium">{t.dueDate}</th>
                <th className="p-4 font-medium">{t.status}</th>
              </tr>
            </thead>
            <tbody>
              {borrowingsList.length === 0 ? (
                <tr><td colSpan={5} className="p-4 text-center text-muted-foreground">{t.noBorrowings}</td></tr>
              ) : borrowingsList.slice(0, 5).map((b: any, i: number) => (
                <tr key={i} className="border-b last:border-0 hover:bg-muted/50">
                  <td className="p-4 font-medium">{b.book_title || b.book_id || t.unknown}</td>
                  <td className="p-4 text-muted-foreground">{b.borrower_name || b.student_id || "—"}</td>
                  <td className="p-4 text-muted-foreground">{b.borrowed_at ? new Date(b.borrowed_at).toLocaleDateString() : "—"}</td>
                  <td className="p-4 text-muted-foreground">{b.due_date ? new Date(b.due_date).toLocaleDateString() : "—"}</td>
                  <td className="p-4"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${b.status === "borrowed" ? "bg-blue-100 text-blue-700" : b.status === "overdue" ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"}`}>{statusLabel(b.status || "borrowed")}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
