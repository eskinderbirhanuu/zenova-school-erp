"use client"

import { useMemo, useState } from "react"
import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useBorrowings, useReturnBook } from "@/hooks/queries"
import { formatCurrency, toNumber } from "@/lib/currency"
import { toast } from "@/hooks/use-toast"
import { BookDown, Undo2 } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"
import type { Borrowing } from "@/types/api"

// §10.33 rewrite: reads the BorrowingResponse contract (book_title/borrower_name/
// borrow_date/return_date/fine_amount) — the previous page invented field names
// that do not exist on the API (returned_at/borrowed_at/book_title from raw rows)
// and passed the badge *variant* as the status text, so every badge said "warning".
type Tab = "active" | "returned"

const COPY = {
  en: {
    activeLoans: "Active Loans",
    returnHistory: "Return History",
    activeDesc: "Books currently checked out — return them to restore availability",
    historyDesc: "Processed returns, with any overdue fines applied",
    activePeriod: "Active ({n})",
    returnedPeriod: "Returned ({n})",
    member: "Member",
    book: "Book",
    borrowed: "Borrowed",
    due: "Due",
    returned: "Returned",
    fine: "Fine",
    status: "Status",
    returning: "Returning…",
    return: "Return",
    searchPlaceholder: "Search member or book...",
    noActive: "No active loans",
    noReturns: "No returns yet",
    noActiveDesc: "Books checked out from the Borrow page will appear here.",
    noReturnsDesc: "Returned books will be listed here with any fines applied.",
    fineCaption: "Returns past the due date automatically accrue a Br 2.00/day fine.",
    overdueNote: "Returning a book past its due date records a fine automatically.",
    returnedToast: "Book returned",
    returnFailedToast: "Failed to return book",
  },
  am: {
    activeLoans: "ንቁ ብድሮች",
    returnHistory: "የመመለሻ ታሪክ",
    activeDesc: "አሁን የተወሰዱ መጻሕፍት — ተገኝነትን ለመመለስ ይመልሷቸው",
    historyDesc: "የተሰሩ መመለሻዎች፣ የዘገዩ ቅጣቶች ካሉ ተተግብረዋል",
    activePeriod: "ንቁ ({n})",
    returnedPeriod: "ተመላሽ ({n})",
    member: "አባል",
    book: "መጽሐፍ",
    borrowed: "የተወሰደ",
    due: "የመመለሻ ቀን",
    returned: "ተመላሽ",
    fine: "ቅጣት",
    status: "ሁኔታ",
    returning: "በመመለስ ላይ…",
    return: "መልስ",
    searchPlaceholder: "አባል ወይም መጽሐፍ ፈልግ...",
    noActive: "ንቁ ብድሮች የለም",
    noReturns: "እስካሁን መመለሻ የለም",
    noActiveDesc: "ከመዋስ ገጹ የተወሰዱ መጻሕፍት እዚህ ይታያሉ።",
    noReturnsDesc: "የተመለሱ መጻሕፍት ከተጣሉ ቅጣቶች ጋር እዚህ ይዘረዘራሉ።",
    fineCaption: "ከመመለሻ ቀኑ በኋላ የሚመለሱ መጻሕፍት በቀን ብር 2.00 ቅጣት ያጠራቅማሉ።",
    overdueNote: "መጽሐፍ ከመመለሻ ቀኑ በኋላ መመለስ ቅጣትን በራስ-ሰር ይመዘግባል።",
    returnedToast: "መጽሐፍ ተመልሷል",
    returnFailedToast: "መጽሐፍ መመለስ አልተሳካም",
  },
  om: {
    activeLoans: "Liqeewwan Socho'on",
    returnHistory: "Seenaa Deebii",
    activeDesc: "Kitaabota amma liqeefaman — deebisuu keessanii argamuu deebisuuf",
    historyDesc: "Deebiiwwan raawwataman, adabbii yeroo dabree wajjin",
    activePeriod: "Socho'on ({n})",
    returnedPeriod: "Deebi'an ({n})",
    member: "Miseensa",
    book: "Kitaaba",
    borrowed: "Liqeefame",
    due: "Guyyaa Deebii",
    returned: "Deebi'e",
    fine: "Adabbii",
    status: "Haala",
    returning: "Deebisaa jira…",
    return: "Deebisi",
    searchPlaceholder: "Miseensa yookaan kitaaba barbaadi...",
    noActive: "Liqeewwan socho'on hin jiru",
    noReturns: "Ammaaf deebiin hin jiru",
    noActiveDesc: "Kitaabonni fuula Liqeessi irraa liqeefaman asitti mul'atu.",
    noReturnsDesc: "Kitaabonni deebi'an adabbii wajjin asitti ni tarreeffamu.",
    fineCaption: "Deebiin guyyaa deebii darbe adabbii Br 2.00/guyyaa ofumaan argatu.",
    overdueNote: "Kitaaba guyyaa deebii isaa darbe deebisuu adabbii ofumaan galmeessa.",
    returnedToast: "Kitaabni deebi'eera",
    returnFailedToast: "Kitaaba deebisuu hin dandeenye",
  },
  ti: {
    activeLoans: "ንጡፋት ኣበዳታት",
    returnHistory: "ታሪኽ መምለሲ",
    activeDesc: "ሕጂ ዝተወስዱ መጻሕፍቲ — ተገኝነት ንምምላስ መልሶም",
    historyDesc: "ዝተሰርሑ መምለሲታት፡ እንተልዩ ዝደናገዩ መቕጻዕቲ ተግቢሩ",
    activePeriod: "ንጡፍ ({n})",
    returnedPeriod: "ዝተመልሰ ({n})",
    member: "ኣባል",
    book: "መጽሓፍ",
    borrowed: "ዝተወሰደ",
    due: "መዓልቲ መምለሲ",
    returned: "ዝተመልሰ",
    fine: "መቕጻዕቲ",
    status: "ኩነታት",
    returning: "ይመልስ ኣሎ…",
    return: "መልስ",
    searchPlaceholder: "ኣባል ወይ መጽሓፍ ደልይ...",
    noActive: "ንጡፍ ኣበዳታት የለን",
    noReturns: "ክሳብ ሕጂ መምለሲ የለን",
    noActiveDesc: "ካብ ገጽ ኣበዳ ዝተወስዱ መጻሕፍቲ ኣብዚ ይርአዩ።",
    noReturnsDesc: "ዝተመልሱ መጻሕፍቲ ምስ ተግቢሩ መቕጻዕቲ ኣብዚ ይዝረዙ።",
    fineCaption: "ካብ መዓልቲ መምለሲ ዝሓለፈ መምለሲ ብዓስተይቲ ብመዓልቲ ብር 2.00 መቕጻዕቲ ይእክብ።",
    overdueNote: "መጽሓፍ ካብ መዓልቲ መምለሱ ድሕሪ ምምላስ መቕጻዕቲ ብዓስተይቲ ይመዝገብ።",
    returnedToast: "መጽሓፍ ተመሊሱ",
    returnFailedToast: "መጽሓፍ ምምላስ ኣይተኻእለን",
  },
}

export default function LibraryReturnsPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [search, setSearch] = useState("")
  const [tab, setTab] = useState<Tab>("active")
  const [returningId, setReturningId] = useState<string | null>(null)
  const { data: borrowings, isLoading } = useBorrowings({ limit: 200 })
  const returnMutation = useReturnBook()

  const active = useMemo(
    () => (borrowings || []).filter((b) => b.status === "borrowed"),
    [borrowings],
  )
  const returned = useMemo(
    () => (borrowings || []).filter((b) => b.status === "returned"),
    [borrowings],
  )
  const rows = tab === "active" ? active : returned

  const overdue = (b: Borrowing) =>
    b.status === "borrowed" && new Date(b.due_date) < new Date(new Date().toDateString())

  const filtered = rows.filter(
    (r: Borrowing) =>
      !search ||
      r.borrower_name?.toLowerCase().includes(search.toLowerCase()) ||
      r.book_title?.toLowerCase().includes(search.toLowerCase()),
  )

  const handleReturn = async (id: string) => {
    setReturningId(id)
    try {
      await returnMutation.mutateAsync(id)
      toast({ title: t.returnedToast })
    } catch (e: any) {
      toast({ title: t.returnFailedToast, description: e?.response?.data?.detail || undefined, variant: "destructive" })
    } finally {
      setReturningId(null)
    }
  }

  return (
    <div className="space-y-5">
      <GenericListPage
        title={tab === "active" ? t.activeLoans : t.returnHistory}
        description={
          tab === "active"
            ? t.activeDesc
            : t.historyDesc
        }
        periods={[
          { label: t.activePeriod.replace("{n}", String(active.length)), value: "active" },
          { label: t.returnedPeriod.replace("{n}", String(returned.length)), value: "returned" },
        ]}
        selectedPeriod={tab}
        onPeriodChange={(p) => setTab(p as Tab)}
        columns={[
          { key: "member", header: t.member, render: (b: Borrowing) => <span className="font-medium">{b.borrower_name || "—"}</span> },
          { key: "book", header: t.book, render: (b: Borrowing) => <span className="text-muted-foreground">{b.book_title || "—"}</span> },
          { key: "borrowed", header: t.borrowed, render: (b: Borrowing) => <span className="text-muted-foreground">{new Date(b.borrow_date).toLocaleDateString()}</span> },          {
            key: "due",
            header: t.due,
            render: (b: Borrowing) => (
              <span className={overdue(b) ? "font-medium text-red-600" : "text-muted-foreground"}>
                {new Date(b.due_date).toLocaleDateString()}
              </span>
            ),
          },
          ...(tab === "returned"
            ? [{ key: "returned", header: t.returned, render: (b: Borrowing) => <span className="text-muted-foreground">{b.return_date ? new Date(b.return_date).toLocaleDateString() : "—"}</span> } as const]
            : []),
          {
            key: "fine",
            header: t.fine,
            render: (b: Borrowing) =>
              toNumber(b.fine_amount) > 0 ? (
                <span className="font-mono text-red-600">{formatCurrency(toNumber(b.fine_amount))}</span>
              ) : (
                <span className="text-muted-foreground">—</span>
              ),
          },
          {
            key: "status",
            header: t.status,
            render: (b: Borrowing) =>
              tab === "active" ? (
                <StatusBadge status={overdue(b) ? "overdue" : "borrowed"} />
              ) : (
                <StatusBadge status={toNumber(b.fine_amount) > 0 ? "late" : "returned"} />
              ),
          },
          ...(tab === "active"
            ? [{
                key: "action",
                header: "",
                render: (b: Borrowing) => (
                  <button
                    onClick={() => handleReturn(b.id)}
                    disabled={returningId === b.id}
                    className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium hover:bg-muted disabled:opacity-50"
                  >
                    <Undo2 className="h-3 w-3" />
                    {returningId === b.id ? t.returning : t.return}
                  </button>
                ),
              } as const]
            : []),
        ]}
        data={filtered}
        keyExtractor={(b: Borrowing) => b.id}
        loading={isLoading}
        searchPlaceholder={t.searchPlaceholder}
        onSearch={setSearch}
        emptyTitle={tab === "active" ? t.noActive : t.noReturns}
        emptyDescription={
          tab === "active"
            ? t.noActiveDesc
            : t.noReturnsDesc
        }
        caption={
          tab === "active"
            ? undefined
            : t.fineCaption
        }
      />
      {tab === "active" && active.length > 0 && (
        <p className="flex items-center gap-2 text-caption text-muted-foreground">
          <BookDown className="h-3.5 w-3.5" />
          {t.overdueNote}
        </p>
      )}    </div>
  )
}