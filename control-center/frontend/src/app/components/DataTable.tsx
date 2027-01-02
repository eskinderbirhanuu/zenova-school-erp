"use client"

import { useMemo, useState, type ReactNode } from "react"
import { ArrowDown, ArrowUp, ArrowUpDown, Search, type LucideIcon } from "lucide-react"
import { useT } from "@/lib/i18n"
import { Button, EmptyState, ErrorState, Input, Pager, TableSkeleton, cx } from "./ui"

export interface Column<T> {
  key: string
  header: ReactNode
  render: (row: T, index: number) => ReactNode
  /** Value used for sorting; return null/undefined to disable. */
  sortValue?: (row: T) => string | number | null | undefined
  align?: "left" | "right"
  className?: string
  /** Hide on small screens in the mobile card view. */
  hideOnMobile?: boolean
}

export interface DataTableProps<T> {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T, index: number) => string | number
  loading?: boolean
  error?: string
  onRetry?: () => void
  searchable?: (row: T) => string
  searchPlaceholder?: string
  pageSize?: number
  emptyTitle?: string
  emptyBody?: string
  emptyAction?: ReactNode
  onRowClick?: (row: T) => void
  toolbar?: ReactNode
  mobileTitle?: (row: T) => ReactNode
  initialSort?: { key: string; dir: "asc" | "desc" }
  footer?: ReactNode
}

type SortState = { key: string; dir: "asc" | "desc" } | null

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  error,
  onRetry,
  searchable,
  searchPlaceholder,
  pageSize = 10,
  emptyTitle,
  emptyBody,
  emptyAction,
  onRowClick,
  toolbar,
  mobileTitle,
  initialSort,
  footer,
}: DataTableProps<T>) {
  const t = useT()
  const [query, setQuery] = useState("")
  const [page, setPage] = useState(0)
  const [sort, setSort] = useState<SortState>(initialSort || null)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    let out = rows
    if (q && searchable) {
      out = rows.filter((r) => searchable(r).toLowerCase().includes(q))
    }
    if (sort) {
      const col = columns.find((c) => c.key === sort.key)
      if (col?.sortValue) {
        const sv = col.sortValue
        out = [...out].sort((a, b) => {
          const av = sv(a)
          const bv = sv(b)
          if (av === bv) return 0
          if (av === null || av === undefined) return 1
          if (bv === null || bv === undefined) return -1
          const cmp = typeof av === "number" && typeof bv === "number" ? av - bv : String(av).localeCompare(String(bv))
          return sort.dir === "asc" ? cmp : -cmp
        })
      }
    }
    return out
  }, [rows, query, searchable, sort, columns])

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(page, pages - 1)
  const visible = filtered.slice(safePage * pageSize, safePage * pageSize + pageSize)

  const toggleSort = (key: string) => {
    setPage(0)
    setSort((prev) => {
      if (!prev || prev.key !== key) return { key, dir: "asc" }
      if (prev.dir === "asc") return { key, dir: "desc" }
      return null
    })
  }

  if (loading) return <TableSkeleton />
  if (error) return <ErrorState message={error} onRetry={onRetry} />

  const searchBox = searchable ? (
    <div className="relative w-full sm:max-w-xs">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" aria-hidden />
      <Input
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setPage(0)
        }}
        placeholder={searchPlaceholder || t("common.search")}
        aria-label={searchPlaceholder || t("common.search")}
        className="pl-9"
      />
    </div>
  ) : null

  if (rows.length === 0) {
    return (
      <div className="card overflow-hidden">
        {toolbar ? <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">{toolbar}</div> : null}
        <EmptyState title={emptyTitle || t("common.empty")} body={emptyBody} action={emptyAction} />
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {toolbar || searchBox ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {searchBox}
          {toolbar}
        </div>
      ) : null}

      {/* Desktop table */}
      <div className="table-wrap hidden md:block">
        <table className="w-full border-collapse">
          <thead>
            <tr>
              {columns.map((col) => {
                const active = sort?.key === col.key
                const SortIcon = !active ? ArrowUpDown : sort?.dir === "asc" ? ArrowUp : ArrowDown
                return (
                  <th key={col.key} scope="col" className={cx("th", col.align === "right" && "text-right", col.className)} aria-sort={active ? (sort?.dir === "asc" ? "ascending" : "descending") : undefined}>
                    {col.sortValue ? (
                      <button type="button" onClick={() => toggleSort(col.key)} className={cx("inline-flex items-center gap-1 hover:text-ink", col.align === "right" && "flex-row-reverse")}>
                        {col.header}
                        <SortIcon className={cx("h-3 w-3", active ? "text-brand-600" : "opacity-50")} aria-hidden />
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {visible.map((row, i) => (
              <tr
                key={rowKey(row, safePage * pageSize + i)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cx("transition-colors", onRowClick && "cursor-pointer hover:bg-panel2")}
              >
                {columns.map((col) => (
                  <td key={col.key} className={cx("td", col.align === "right" && "text-right tabular", col.className)}>
                    {col.render(row, safePage * pageSize + i)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <Pager page={safePage} pages={pages} onPage={setPage} />
        {footer}
      </div>

      {/* Mobile cards */}
      <div className="space-y-2.5 md:hidden">
        {visible.map((row, i) => (
          <div
            key={rowKey(row, safePage * pageSize + i)}
            onClick={onRowClick ? () => onRowClick(row) : undefined}
            className={cx("card p-3.5", onRowClick && "cursor-pointer active:bg-panel2")}
          >
            {mobileTitle ? <div className="mb-2 text-sm font-semibold text-ink">{mobileTitle(row)}</div> : null}
            <dl className="space-y-1.5">
              {columns
                .filter((c) => !c.hideOnMobile)
                .map((col) => (
                  <div key={col.key} className="flex items-start justify-between gap-3 text-sm">
                    <dt className="shrink-0 text-xs text-muted">{col.header}</dt>
                    <dd className="min-w-0 text-right">{col.render(row, i)}</dd>
                  </div>
                ))}
            </dl>
          </div>
        ))}
        <div className="card overflow-hidden">
          <Pager page={safePage} pages={pages} onPage={setPage} />
        </div>
      </div>
    </div>
  )
}

/** Small helper for "show N of M" toolbar text. */
export function RowCount({ shown, total }: { shown: number; total: number }) {
  return (
    <span className="tabular text-xs text-muted">
      {shown} {total !== shown ? `/ ${total}` : ""}
    </span>
  )
}

export function ToolbarButton({ onClick, children, icon }: { onClick: () => void; children: ReactNode; icon?: LucideIcon }) {
  return (
    <Button variant="secondary" size="sm" onClick={onClick} icon={icon}>
      {children}
    </Button>
  )
}
