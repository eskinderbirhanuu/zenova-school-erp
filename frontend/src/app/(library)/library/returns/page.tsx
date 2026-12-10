"use client"

import { useMemo, useState } from "react"
import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useBorrowings, useReturnBook } from "@/hooks/queries"
import { formatCurrency, toNumber } from "@/lib/currency"
import { toast } from "@/hooks/use-toast"
import { BookDown, Undo2 } from "lucide-react"
import type { Borrowing } from "@/types/api"

// §10.33 rewrite: reads the BorrowingResponse contract (book_title/borrower_name/
// borrow_date/return_date/fine_amount) — the previous page invented field names
// that do not exist on the API (returned_at/borrowed_at/book_title from raw rows)
// and passed the badge *variant* as the status text, so every badge said "warning".
type Tab = "active" | "returned"

export default function LibraryReturnsPage() {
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
      toast({ title: "Book returned" })
    } catch (e: any) {
      toast({ title: "Failed to return book", description: e?.response?.data?.detail || undefined, variant: "destructive" })
    } finally {
      setReturningId(null)
    }
  }

  return (
    <div className="space-y-5">
      <GenericListPage
        title={tab === "active" ? "Active Loans" : "Return History"}
        description={
          tab === "active"
            ? "Books currently checked out — return them to restore availability"
            : "Processed returns, with any overdue fines applied"
        }
        periods={[
          { label: `Active (${active.length})`, value: "active" },
          { label: `Returned (${returned.length})`, value: "returned" },
        ]}
        selectedPeriod={tab}
        onPeriodChange={(p) => setTab(p as Tab)}
        columns={[
          { key: "member", header: "Member", render: (b: Borrowing) => <span className="font-medium">{b.borrower_name || "—"}</span> },
          { key: "book", header: "Book", render: (b: Borrowing) => <span className="text-muted-foreground">{b.book_title || "—"}</span> },
          { key: "borrowed", header: "Borrowed", render: (b: Borrowing) => <span className="text-muted-foreground">{new Date(b.borrow_date).toLocaleDateString()}</span> },          {
            key: "due",
            header: "Due",
            render: (b: Borrowing) => (
              <span className={overdue(b) ? "font-medium text-red-600" : "text-muted-foreground"}>
                {new Date(b.due_date).toLocaleDateString()}
              </span>
            ),
          },
          ...(tab === "returned"
            ? [{ key: "returned", header: "Returned", render: (b: Borrowing) => <span className="text-muted-foreground">{b.return_date ? new Date(b.return_date).toLocaleDateString() : "—"}</span> } as const]
            : []),
          {
            key: "fine",
            header: "Fine",
            render: (b: Borrowing) =>
              toNumber(b.fine_amount) > 0 ? (
                <span className="font-mono text-red-600">{formatCurrency(toNumber(b.fine_amount))}</span>
              ) : (
                <span className="text-muted-foreground">—</span>
              ),
          },
          {
            key: "status",
            header: "Status",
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
                    {returningId === b.id ? "Returning…" : "Return"}
                  </button>
                ),
              } as const]
            : []),
        ]}
        data={filtered}
        keyExtractor={(b: Borrowing) => b.id}
        loading={isLoading}
        searchPlaceholder="Search member or book..."
        onSearch={setSearch}
        emptyTitle={tab === "active" ? "No active loans" : "No returns yet"}
        emptyDescription={
          tab === "active"
            ? "Books checked out from the Borrow page will appear here."
            : "Returned books will be listed here with any fines applied."
        }
        caption={
          tab === "active"
            ? undefined
            : "Returns past the due date automatically accrue a Br 2.00/day fine."
        }
      />
      {tab === "active" && active.length > 0 && (
        <p className="flex items-center gap-2 text-caption text-muted-foreground">
          <BookDown className="h-3.5 w-3.5" />
          Returning a book past its due date records a fine automatically.
        </p>
      )}    </div>
  )
}