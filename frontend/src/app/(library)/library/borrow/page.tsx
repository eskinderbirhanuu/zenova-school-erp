"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useBooks, useStudents, useBorrowBook } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import { toNumber } from "@/lib/currency"
import { BookOpen, BookUp, Search, User } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "Borrow Book",
    selectStudent: "Select Student",
    searchStudent: "Search by name or ID...",
    noStudents: "No students found",
    selectBook: "Select Book",
    searchBook: "Search by title or author...",
    out: "Out",
    noBooks: "No books found",
    dueDate: "Due Date:",
    borrowing: "Borrowing...",
    borrow: "Borrow Book",
    selectBoth: "Please select a student and a book",
    noCopies: "No copies of this book are available",
    borrowed: "Book borrowed successfully",
    borrowFailed: "Failed to borrow book",
  },
  am: {
    heading: "መጽሐፍ መዋስ",
    selectStudent: "ተማሪ ይምረጡ",
    searchStudent: "በስም ወይም በመታወቂያ ፈልግ...",
    noStudents: "ተማሪዎች አልተገኙም",
    selectBook: "መጽሐፍ ይምረጡ",
    searchBook: "በርዕስ ወይም በደራሲ ፈልግ...",
    out: "አልቀረም",
    noBooks: "መጽሐፎች አልተገኙም",
    dueDate: "የመመለሻ ቀን፡",
    borrowing: "በመዋስ ላይ...",
    borrow: "መጽሐፍ ውሰድ",
    selectBoth: "እባክዎ ተማሪና መጽሐፍ ይምረጡ",
    noCopies: "የዚህ መጽሐፍ ቅጂዎች አልቀሩም",
    borrowed: "መጽሐፉ በተሳካ ሁኔታ ተወስዷል",
    borrowFailed: "መጽሐፍ መዋስ አልተሳካም",
  },
  om: {
    heading: "Kitaaba Liqeeffachuu",
    selectStudent: "Barataa Filadhu",
    searchStudent: "Maqaa yookaan ID'n barbaadi...",
    noStudents: "Barattoota hin argamne",
    selectBook: "Kitaaba Filadhu",
    searchBook: "Mata-duree yookaan barreessaan barbaadi...",
    out: "Dhumee",
    noBooks: "Kitaabota hin argamne",
    dueDate: "Guyyaa Deebii:",
    borrowing: "Liqeeffachaa jira...",
    borrow: "Kitaaba Liqeeffadhu",
    selectBoth: "Maaloo barataa fi kitaaba filadhaa",
    noCopies: "Koppii kitaabaa kanaa hin jiru",
    borrowed: "Kitaabni milkaa'inaan liqeeffameera",
    borrowFailed: "Kitaaba liqeeffachuu hin dandeenye",
  },
  ti: {
    heading: "መጽሓፍ ምልቃፍ",
    selectStudent: "ተምሃራይ ምረጽ",
    searchStudent: "ብስም ወይም ብመለለዪ ድለ...",
    noStudents: "ተምሃሮ ኣይተረኽቡን",
    selectBook: "መጽሓፍ ምረጽ",
    searchBook: "ብኣርእስቲ ወይም ብደራሲ ድለ...",
    out: "ኣይተረፈን",
    noBooks: "መጻሕፍቲ ኣይተረኽቡን",
    dueDate: "መዓልቲ መመላስ:",
    borrowing: "ይልቃፍ ኣሎ...",
    borrow: "መጽሓፍ ልቀፍ",
    selectBoth: "በጃኹም ተምሃራይን መጽሓፍን ምረጹ",
    noCopies: "ካበዚ መጽሓፍ ቅዳሓት ኣይተረፈን",
    borrowed: "መጽሓፍ ብዓወት ተልቒፉ",
    borrowFailed: "መጽሓፍ ምልቃፍ ኣይተዓወተን",
  },
}

export default function LibraryBorrowPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [studentSearch, setStudentSearch] = useState("")
  const [bookSearch, setBookSearch] = useState("")
  const [selectedStudent, setSelectedStudent] = useState<any>(null)
  const [selectedBook, setSelectedBook] = useState<any>(null)
  const [borrowing, setBorrowing] = useState(false)
  const { data: students } = useStudents({ limit: 50 })
  const { data: books } = useBooks({ limit: 50 })
  const borrowMutation = useBorrowBook()

  const filteredStudents = (students || []).filter((s: any) =>
    `${s.first_name} ${s.last_name}`.toLowerCase().includes(studentSearch.toLowerCase()) ||
    s.student_id?.includes(studentSearch)
  )

  const filteredBooks = (books || []).filter((b: any) =>
    b.title?.toLowerCase().includes(bookSearch.toLowerCase()) ||
    b.author?.toLowerCase().includes(bookSearch.toLowerCase())
  )

  const [dueDate, setDueDate] = useState(() => {
    const d = new Date(); d.setDate(d.getDate() + 14)
    return d.toISOString().split("T")[0]
  })

  const handleBorrow = async () => {
    if (!selectedStudent || !selectedBook) {
      toast({ title: t.selectBoth, variant: "destructive" })
      return
    }
    // §10.33: no available copy → warn before the API rejects with "No copies available".
    if (toNumber(selectedBook.available_quantity) < 1) {
      toast({ title: t.noCopies, variant: "destructive" })
      return
    }
    setBorrowing(true)
    try {
      // §10.33: send the BorrowingCreate contract (borrower_type/borrower_id/due_date);
      // the previous {book_id, member_id} payload was rejected 422 by the backend.
      await borrowMutation.mutateAsync({
        book_id: selectedBook.id,
        borrower_type: "student",
        borrower_id: selectedStudent.id,
        due_date: dueDate,
      })
      toast({ title: t.borrowed })
      setSelectedStudent(null)
      setSelectedBook(null)
      setStudentSearch("")
      setBookSearch("")
    } catch (e: any) {
      toast({ title: t.borrowFailed, description: e?.response?.data?.detail || undefined, variant: "destructive" })
    } finally {
      setBorrowing(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">{t.heading}</h1>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>{t.selectStudent}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-2">
              <Search className="h-4 w-4 text-muted-foreground" />
              <Input placeholder={t.searchStudent} value={studentSearch} onChange={(e) => setStudentSearch(e.target.value)} />
            </div>
            {selectedStudent && (
              <div className="rounded-lg border bg-muted/50 p-3">
                <p className="font-medium">{selectedStudent.first_name} {selectedStudent.last_name}</p>
                <p className="text-xs text-muted-foreground">{selectedStudent.student_id}</p>
              </div>
            )}
            {!selectedStudent && (
              <div className="max-h-48 space-y-1 overflow-y-auto">
                {filteredStudents.map((s: any) => (
                  <button
                    key={s.id}
                    onClick={() => { setSelectedStudent(s); setStudentSearch("") }}
                    className="w-full rounded-md px-3 py-2 text-left text-sm hover:bg-muted/50 transition-colors"
                  >
                    <User className="mr-2 inline h-3 w-3" />
                    {s.first_name} {s.last_name} <span className="text-xs text-muted-foreground">({s.student_id})</span>
                  </button>
                ))}
                {filteredStudents.length === 0 && <p className="text-xs text-muted-foreground">{t.noStudents}</p>}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>{t.selectBook}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-2">
              <Search className="h-4 w-4 text-muted-foreground" />
              <Input placeholder={t.searchBook} value={bookSearch} onChange={(e) => setBookSearch(e.target.value)} />
            </div>
            {selectedBook && (
              <div className="rounded-lg border bg-muted/50 p-3">
                <p className="font-medium">{selectedBook.title}</p>
                <p className="text-xs text-muted-foreground">{selectedBook.author}</p>
              </div>
            )}
            {!selectedBook && (
              <div className="max-h-48 space-y-1 overflow-y-auto">
                {filteredBooks.map((b: any) => (
                  <button
                    key={b.id}
                    onClick={() => { setSelectedBook(b); setBookSearch("") }}
                    className="w-full rounded-md px-3 py-2 text-left text-sm hover:bg-muted/50 transition-colors"
                  >
                    <BookOpen className="mr-2 inline h-3 w-3" />
                    {b.title} <span className="text-xs text-muted-foreground">({b.author || "—"})</span>
                    {toNumber(b.available_quantity) < 1 && (
                      <span className="ml-2 rounded-full bg-red-100 px-1.5 py-0.5 text-xs text-red-700">{t.out}</span>
                    )}
                  </button>
                ))}
                {filteredBooks.length === 0 && <p className="text-xs text-muted-foreground">{t.noBooks}</p>}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center justify-center gap-4">
        <div className="flex items-center gap-2">
          <label className="text-sm text-gray-600">{t.dueDate}</label>
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)}
            className="px-3 py-2 border rounded-lg text-sm" />
        </div>
        <Button size="lg" onClick={handleBorrow} disabled={!selectedStudent || !selectedBook || borrowing}>
          <BookUp className="mr-2 h-5 w-5" />{borrowing ? t.borrowing : t.borrow}
        </Button>
      </div>
    </div>
  )
}
