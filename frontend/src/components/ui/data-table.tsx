"use client"

import { type ReactNode, useCallback, useMemo, useState } from "react"
import { ArrowDown, ArrowUp, ChevronsUpDown, Inbox } from "lucide-react"
import { cn } from "@/lib/utils"
import { EmptyState } from "./empty-state"
import { ErrorState } from "./error-state"
import { TableSkeleton } from "./loading-state"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    noRecords: "No records found",
    deselectAll: "Deselect all rows",
    selectAll: "Select all rows",
    sortedAsc: "sorted ascending, activate to change",
    sortedDesc: "sorted descending, activate to change",
    activateToSort: "activate to sort",
    actions: "Actions",
    selectRow: "Select row {key}",
    viewDetails: "View details",
    selectedSummary: "{selected} of {total} selected",
    clearSelection: "Clear selection",
  },
  am: {
    noRecords: "ምንም መዝገብ አልተገኘም",
    deselectAll: "ሁሉንም ረድፎች አትምረጥ",
    selectAll: "ሁሉንም ረድፎች ምረጥ",
    sortedAsc: "በንስለት ተደራጅቷል፣ ለመቀየር አንቃ",
    sortedDesc: "በወርድ ተደራጅቷል፣ ለመቀየር አንቃ",
    activateToSort: "ለመደራደር አንቃ",
    actions: "እርምጃዎች",
    selectRow: "ረድፍ {key} ምረጥ",
    viewDetails: "ዝርዝሮችን ተመልከት",
    selectedSummary: "{selected} ከ{total} ተመርጧል",
    clearSelection: "ምርጫን አጽዳ",
  },
  om: {
    noRecords: "Galmeewwan hin argamne",
    deselectAll: "Tarreewwan hunda filannoo irraa baasi",
    selectAll: "Tarreewwan hunda filadhu",
    sortedAsc: "Irra deebi'ii olkaa'ameera, jijjiiruuf kakaasi",
    sortedDesc: "Irra deebi'ii gadi bu'ee jira, jijjiiruuf kakaasi",
    activateToSort: "Tarteeffachuuf kakaasi",
    actions: "Gochaawwan",
    selectRow: "Tarree {key} filadhu",
    viewDetails: "Bal'ina ilaali",
    selectedSummary: "{selected} keessaa {total} filatame",
    clearSelection: "Filannoo haqi",
  },
  ti: {
    noRecords: "ዝተረኽበ መዝገብ የለን",
    deselectAll: "ኩሎም ረድፍታት ኣይትምረጽ",
    selectAll: "ኩሎም ረድፍታት ምረጽ",
    sortedAsc: "ብውሕደት ተደርዲሩ፣ ንምቅይር ኣንቃዕ",
    sortedDesc: "ብወረድ ተደርዲሩ፣ ንምቅይር ኣንቃዕ",
    activateToSort: "ንምድርዳር ኣንቃዕ",
    actions: "እርምጃታት",
    selectRow: "ረድፍ {key} ምረጽ",
    viewDetails: "ዝርዝር ተመልከት",
    selectedSummary: "{selected} ካብ {total} ተመሪጹ",
    clearSelection: "ምርጫ ኣጽርይ",
  },
}

type SortDirection = "asc" | "desc"
type Align = "left" | "right" | "center"

export interface Column<T> {
  key: string
  header: string
  render: (item: T) => ReactNode
  /** Extra classes applied to every cell in this column. */
  className?: string
  /** Numbers, money and counts must be right-aligned. */
  align?: Align
  sortable?: boolean
  /** Value used for sorting; falls back to `item[key]`. */
  sortValue?: (item: T) => string | number | null | undefined
  mobileLabel?: string
  /** Exclude from the mobile card view (low-value columns). */
  mobileHidden?: boolean
  /** Reserve a width so columns do not jump between pages. */
  width?: string
}

export interface DataTableProps<T> {
  columns: Column<T>[]
  data: T[]
  keyExtractor: (item: T) => string
  /** Renders a right-aligned actions cell per row. */
  rowActions?: (item: T) => ReactNode
  onRowClick?: (item: T) => void
  selectable?: boolean
  selectedKeys?: Set<string>
  onSelectionChange?: (keys: Set<string>) => void
  /** Controls rendered once at least one row is selected. */
  bulkActions?: ReactNode
  /** Custom mobile card layout; falls back to a generated label/value list. */
  mobileCardRender?: (item: T) => ReactNode
  caption?: string
  emptyTitle?: string
  emptyDescription?: string
  emptyAction?: { label: string; onClick: () => void }
  loading?: boolean
  /** User-safe message; translate API errors before passing them in. */
  error?: string
  onRetry?: () => void
  /** Compact row height for dense operational tables. */
  dense?: boolean
  className?: string
}

const ALIGN: Record<Align, string> = {
  left: "text-left",
  right: "text-right",
  center: "text-center",
}


/**
 * DataTable — the workhorse of the ERP.
 *
 * Decisions that matter:
 *  - Semantic <table> with a real <caption>, <th scope="col"> and `aria-sort`,
 *    so assistive tech announces both the header and the sort state.
 *  - Clicking a sortable header cycles ascending → descending → unsorted; the
 *    header is a real button, not a click handler on a <th>.
 *  - Numeric columns align right and render tabular numerals; text stays left.
 *  - The header is sticky inside the scroll container, so long lists never lose
 *    their column context.
 *  - Below `md` the table becomes a card list: a data table is not usable at
 *    360px and horizontal scrolling is never the answer.
 *  - Loading, empty and error are first-class states with their own layout.
 */
export function DataTable<T>({
  columns,
  data,
  keyExtractor,
  rowActions,
  onRowClick,
  selectable,
  selectedKeys,
  onSelectionChange,
  bulkActions,
  mobileCardRender,
  caption,
  emptyTitle,
  emptyDescription,
  emptyAction,
  loading,
  error,
  onRetry,
  dense,
  className,
}: DataTableProps<T>) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const resolvedEmptyTitle = emptyTitle ?? t.noRecords
  const [sortKey, setSortKey] = useState<string | null>(null)
  const [sortDir, setSortDir] = useState<SortDirection | null>(null)

  const toggleSort = useCallback(
    (key: string) => {
      if (sortKey !== key) {
        setSortKey(key)
        setSortDir("asc")
        return
      }
      // Same column: asc → desc → cleared (tri-state)
      if (sortDir === "asc") {
        setSortDir("desc")
        return
      }
      setSortKey(null)
      setSortDir(null)
    },
    [sortKey, sortDir]
  )

  const sortedData = useMemo(() => {
    if (!sortKey || !sortDir) return data
    const column = columns.find((c) => c.key === sortKey)
    return [...data].sort((a, b) => {
      const read = (item: T) =>
        column?.sortValue ? column.sortValue(item) : (item as Record<string, unknown>)[sortKey]
      const av = read(a)
      const bv = read(b)
      if (av == null && bv == null) return 0
      if (av == null) return 1
      if (bv == null) return -1
      const cmp =
        typeof av === "number" && typeof bv === "number"
          ? av - bv
          : String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: "base" })
      return sortDir === "desc" ? -cmp : cmp
    })
  }, [columns, data, sortKey, sortDir])

  const selectedCount = selectedKeys?.size ?? 0
  const allSelected = Boolean(selectable) && data.length > 0 && selectedCount === data.length
  const someSelected = Boolean(selectable) && selectedCount > 0 && !allSelected
  const padY = dense ? "py-2" : "py-2.5"
  const visibleColumns = columns.filter((c) => !c.mobileHidden)

  const toggleSelectAll = () => {
    if (!onSelectionChange) return
    onSelectionChange(allSelected ? new Set() : new Set(data.map(keyExtractor)))
  }

  const toggleSelect = (key: string) => {
    if (!onSelectionChange) return
    const next = new Set(selectedKeys)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    onSelectionChange(next)
  }

  if (loading) return <TableSkeleton columns={Math.max(columns.length, 3)} className={className} />
  if (error) return <ErrorState message={error} onRetry={onRetry} className={className} />
  if (data.length === 0) {
    return (
      <EmptyState
        title={resolvedEmptyTitle}
        description={emptyDescription}
        action={emptyAction}
        icon={
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Inbox className="h-5 w-5" aria-hidden />
          </span>
        }
        className={className}
      />
    )
  }


  return (
    <div className={cn("rounded-lg border border-border bg-card", className)}>
      {/* Desktop / tablet — real table, sticky header, contained scroll */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-body">
          <caption className="sr-only">{caption || resolvedEmptyTitle}</caption>
          <thead className="sticky top-0 z-10 bg-muted/60 backdrop-blur-sm">
            <tr className="border-b border-border">
              {selectable && (
                <th scope="col" className="w-10 px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = someSelected
                    }}
                    onChange={toggleSelectAll}
                    aria-label={allSelected ? t.deselectAll : t.selectAll}
                    className="h-3.5 w-3.5 cursor-pointer rounded-sm border-border-strong accent-primary"
                  />
                </th>
              )}
              {columns.map((column) => {
                const isSorted = sortKey === column.key && sortDir !== null
                const ariaSort = isSorted ? (sortDir === "asc" ? "ascending" : "descending") : "none"
                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={column.sortable ? ariaSort : undefined}
                    style={column.width ? { width: column.width } : undefined}
                    className={cn(
                      "px-3 py-2.5 text-caption font-semibold uppercase tracking-wide text-muted-foreground",
                      ALIGN[column.align || "left"],
                      column.className
                    )}
                  >
                    {column.sortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(column.key)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-sm font-semibold uppercase tracking-wide transition-colors hover:text-foreground",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          isSorted && "text-foreground",
                          column.align === "right" && "flex-row-reverse"
                        )}
                      >
                        {column.header}
                        {isSorted ? (
                          sortDir === "asc" ? (
                            <ArrowUp className="h-3 w-3" aria-hidden />
                          ) : (
                            <ArrowDown className="h-3 w-3" aria-hidden />
                          )
                        ) : (
                          <ChevronsUpDown className="h-3 w-3 opacity-50" aria-hidden />
                        )}
                        <span className="sr-only">
                          {isSorted ? (sortDir === "asc" ? t.sortedAsc : t.sortedDesc) : t.activateToSort}
                        </span>
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                )
              })}
              {rowActions && (
                <th scope="col" className="w-12 px-3 py-2.5">
                  <span className="sr-only">{t.actions}</span>
                </th>
              )}
            </tr>
          </thead>

          <tbody>
            {sortedData.map((item) => {
              const key = keyExtractor(item)
              const isSelected = selectedKeys?.has(key) ?? false
              return (
                <tr
                  key={key}
                  className={cn(
                    "border-b border-border/60 transition-colors last:border-0",
                    isSelected ? "bg-accent/60" : "hover:bg-muted/40",
                    onRowClick && "cursor-pointer"
                  )}
                  onClick={onRowClick ? () => onRowClick(item) : undefined}
                >
                  {selectable && (
                    <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(key)}
                        aria-label={t.selectRow.replace("{key}", key)}
                        className="h-3.5 w-3.5 cursor-pointer rounded-sm border-border-strong accent-primary"
                      />
                    </td>
                  )}
                  {columns.map((column, index) => (
                    <td
                      key={column.key}
                      className={cn(
                        "px-3 align-middle text-foreground",
                        padY,
                        ALIGN[column.align || "left"],
                        column.align === "right" && "tnum",
                        column.className
                      )}
                    >
                      {onRowClick && index === 0 ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onRowClick(item)
                          }}
                          className="rounded-sm text-left font-medium transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {column.render(item)}
                        </button>
                      ) : (
                        column.render(item)
                      )}
                    </td>
                  ))}
                  {rowActions && (
                    <td className="px-3 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                      {rowActions(item)}
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>


      {/* Mobile — the same data as a card list, readable at 360px */}
      <ul className="divide-y divide-border md:hidden">
        {sortedData.map((item) => {
          const key = keyExtractor(item)
          const isSelected = selectedKeys?.has(key) ?? false
          return (
            <li key={key} className={cn("p-3", isSelected && "bg-accent/50")}>
              <div className="flex items-start gap-3">
                {selectable && (
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleSelect(key)}
                    aria-label={t.selectRow.replace("{key}", key)}
                    className="mt-0.5 h-4 w-4 rounded-sm border-border-strong accent-primary"
                  />
                )}
                <div className="min-w-0 flex-1">
                  {mobileCardRender ? (
                    <div
                      className={cn(onRowClick && "cursor-pointer")}
                      onClick={onRowClick ? () => onRowClick(item) : undefined}
                    >
                      {mobileCardRender(item)}
                    </div>
                  ) : (
                    <dl className="space-y-1.5">
                      {visibleColumns.map((column) => (
                        <div key={column.key} className="flex items-baseline justify-between gap-3">
                          <dt className="shrink-0 text-caption text-muted-foreground">
                            {column.mobileLabel || column.header}
                          </dt>
                          <dd className="min-w-0 text-right text-body font-medium">{column.render(item)}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  {!mobileCardRender && onRowClick && (
                    <button
                      type="button"
                      onClick={() => onRowClick(item)}
                      className="mt-2 text-caption font-medium text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {t.viewDetails}
                    </button>
                  )}
                </div>
                {rowActions && <div className="shrink-0">{rowActions(item)}</div>}
              </div>
            </li>
          )
        })}
      </ul>

      {/* Selection summary + bulk actions */}
      {selectable && selectedCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-accent/40 px-3 py-2.5 sm:px-4">
          <p className="text-caption text-muted-foreground">
            {t.selectedSummary
              .replace("{selected}", String(selectedCount))
              .replace("{total}", String(data.length))}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {bulkActions}
            <button
              type="button"
              onClick={() => onSelectionChange?.(new Set())}
              className="rounded-sm text-caption font-medium text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t.clearSelection}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
