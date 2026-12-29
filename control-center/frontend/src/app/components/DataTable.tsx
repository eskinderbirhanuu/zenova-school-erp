"use client"

import { useState, useMemo } from "react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    sort: "Sort",
    sortAsc: "Sort ascending",
    sortDesc: "Sort descending",
    first: "First page",
    previous: "Previous page",
    next: "Next page",
    last: "Last page",
    noData: "No data available",
    noDataFound: "No data found",
    loading: "Loading data…",
    actions: "Actions",
    pageInfo: "Page {current} of {total}",
    filter: "Filter...",
    selectAll: "Select all rows",
    selectRow: "Select row",
  },
  am: {
    sort: "ደርድር",
    sortAsc: "በማወጣት ቅደም ተከተል",
    sortDesc: "በማውረድ ቅደም ተከተል",
    first: "የመጀመሪያ ገጽ",
    previous: "የቀድሞው ገጽ",
    next: "የሚቀጥለው ገጽ",
    last: "የመጨረሻ ገጽ",
    noData: "ምንም ውሂብ የለም",
    noDataFound: "ምንም ውሂብ አልተገኘም",
    loading: "ውሂብ በመጫን ላይ…",
    actions: "ተግባራት",
    pageInfo: "ገጽ {current} ከ{total}",
    filter: "አጣራ...",
    selectAll: "ሁሉንም ረድፎች ምረጥ",
    selectRow: "ረድፉን ምረጥ",
  },
  om: {
    sort: "Tartiibessi",
    sortAsc: "Gadi aanaa irraa ol aanaatti",
    sortDesc: "Ol aanaa irraa gadi aanaatti",
    first: "Fuula jalqabaa",
    previous: "Fuula duraa",
    next: "Fuula itti aanu",
    last: "Fuula dhumaa",
    noData: "Deetaan hin jiru",
    noDataFound: "Deetaa hin argamne",
    loading: "Deetaa fe'aa jira…",
    actions: "Gochaawwan",
    pageInfo: "Fuula {current} keessaa {total}",
    filter: "Calbii...",
    selectAll: "Tarreewwan hunda filadhu",
    selectRow: "Tarree filadhu",
  },
  ti: {
    sort: "ደርድር",
    sortAsc: "ብዕርገት ቅደም ተከተል",
    sortDesc: "ብዝቐለት ቅደም ተከተል",
    first: "ቀዳመይቲ ገጽ",
    previous: "ዝሓለፈ ገጽ",
    next: "ዝቕጽል ገጽ",
    last: "ናይ መወዳእታ ገጽ",
    noData: "ሓበሬታ የለን",
    noDataFound: "ሓበሬታ ኣይተረኽበን",
    loading: "ሓበሬታ ይጽዕን ኣሎ…",
    actions: "ተግባራት",
    pageInfo: "ገጽ {current} ካብ {total}",
    filter: "ኣጻርዩ...",
    selectAll: "ኩሎም መስመራት ምረጽ",
    selectRow: "መስመር ምረጽ",
  },
}
import {
  ChevronUp, ChevronDown, ChevronLeft, ChevronRight,
  Search, Filter, Columns, Download, MoreVertical
} from "lucide-react"

export interface Column<T> {
  key: string
  header: string
  render?: (row: T, index: number) => React.ReactNode
  sortable?: boolean
  width?: string
  align?: "left" | "center" | "right"
  className?: string
}

interface DataTableProps<T> {
  data: T[]
  columns: Column<T>[]
  loading?: boolean
  emptyMessage?: string
  emptyIcon?: React.ReactNode
  onRowClick?: (row: T) => void
  pagination?: boolean
  pageSize?: number
  sortable?: boolean
  filterable?: boolean
  selection?: {
    selected: Set<string | number>
    onChange: (selected: Set<string | number>) => void
    getKey: (row: T) => string | number
  }
  actions?: {
    render: (row: T) => React.ReactNode
  }
  className?: string
}

function SortIcon({ column, sortConfig, onSort }: { column: any; sortConfig: { key: string; direction: "asc" | "desc" } | null; onSort: (key: string) => void }) {
  const [lang] = useLang()
  const copy = pick(COPY, lang)
  if (!column.sortable) return null
  const isSorted = sortConfig?.key === column.key
  return (
    <button
      onClick={() => onSort(column.key)}
      className="ml-1 inline-flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
      aria-label={isSorted ? (sortConfig?.direction === "asc" ? copy.sortDesc : copy.sortAsc) : copy.sort}
    >
      {isSorted ? (
        sortConfig?.direction === "asc" ? <ChevronUp className="h-4 w-4 text-brand-600" /> : <ChevronDown className="h-4 w-4 text-brand-600" />
      ) : (
        <span className="flex h-4 w-4">
          <ChevronUp className="h-3 w-3 text-slate-300" />
          <ChevronDown className="h-3 w-3 text-slate-300" />
        </span>
      )}
    </button>
  )
}

function Pagination({ currentPage, totalPages, onPageChange }: { currentPage: number; totalPages: number; onPageChange: (page: number) => void }) {
  const [lang] = useLang()
  const copy = pick(COPY, lang)
  if (totalPages <= 1) return null
  
  const pages = useMemo(() => {
    const pages = []
    const maxVisible = 5
    let start = Math.max(1, currentPage - Math.floor(5 / 2))
    let end = Math.min(totalPages, start + maxVisible - 1)
    
    if (end - start + 1 < 5) {
      start = Math.max(1, end - maxVisible + 1)
    }
    
    for (let i = start; i <= end; i++) {
      pages.push(i)
    }
    return pages
  }, [currentPage, totalPages])

  return (
    <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 dark:border-slate-700">
      <div className="text-sm text-slate-500 dark:text-slate-400">
        {copy.pageInfo.replace("{current}", String(currentPage)).replace("{total}", String(totalPages))}
      </div>
      <div className="flex items-center gap-1">
        <button
          onClick={() => onPageChange(1)}
          disabled={currentPage === 1}
          className="btn btn-secondary btn-sm"
          aria-label={copy.first}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage === 1}
          className="btn btn-secondary btn-sm"
          aria-label={copy.previous}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage === totalPages}
          className="btn btn-secondary btn-sm"
          aria-label={copy.next}
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <button
          onClick={() => onPageChange(totalPages)}
          disabled={currentPage === totalPages}
          className="btn btn-secondary btn-sm"
          aria-label={copy.last}
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}

export function DataTable<T extends { id: string | number }>({
  data,
  columns,
  loading = false,
  emptyMessage,
  emptyIcon,
  onRowClick,
  pagination = true,
  pageSize = 10,
  sortable = true,
  filterable = false,
  selection,
  actions,
  className = ""
}: DataTableProps<T>) {
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: "asc" | "desc" } | null>(null)
  const [currentPage, setCurrentPage] = useState(1)
  const [globalFilter, setGlobalFilter] = useState("")

  const [lang] = useLang()
  const copy = pick(COPY, lang)
  const emptyText = emptyMessage ?? copy.noData
  const sortedData = useMemo(() => {
    if (!sortConfig) return data
    return [...data].sort((a, b) => {
      const aVal = a[sortConfig.key as keyof T]
      const bVal = b[sortConfig.key as keyof T]
      if (aVal < bVal) return sortConfig.direction === "asc" ? -1 : 1
      if (aVal > bVal) return sortConfig.direction === "asc" ? 1 : -1
      return 0
    })
  }, [data, sortConfig])

  const filteredData = useMemo(() => {
    if (!globalFilter) return sortedData
    const filter = globalFilter.toLowerCase()
    return sortedData.filter(row =>
      columns.some(col => {
        const val = row[col.key as keyof T]
        return String(val ?? "").toLowerCase().includes(filter)
      })
    )
  }, [sortedData, globalFilter])

  const paginatedData = useMemo(() => {
    if (!pagination) return filteredData
    const start = (currentPage - 1) * pageSize
    return filteredData.slice(start, start + pageSize)
  }, [filteredData, currentPage, pageSize, pagination])

  const totalPages = Math.ceil(filteredData.length / pageSize)

  const handleSort = (key: string) => {
    if (!sortable) return
    setSortConfig(prev => ({
      key,
      direction: prev?.key === key && prev.direction === "asc" ? "desc" : "asc"
    }))
  }

  const handleSelectAll = (checked: boolean) => {
    if (!selection) return
    if (checked) {
      paginatedData.forEach(row => selection.onChange(new Set([...selection.selected, selection.getKey(row)])))
    } else {
      paginatedData.forEach(row => {
        const next = new Set(selection.selected)
        next.delete(selection.getKey(row))
        selection.onChange(next)
      })
    }
  }

  const handleRowSelect = (row: T, checked: boolean) => {
    if (!selection) return
    const key = selection.getKey(row)
    const next = new Set(selection.selected)
    if (checked) next.add(key)
    else next.delete(key)
    selection.onChange(next)
}
 
  if (loading) {
    return (
      <div className="card overflow-hidden">
        <div className="p-8 text-center">
          <div className="animate-spin mx-auto h-6 w-6 border-2 border-brand-600 border-t-transparent rounded-full mb-2" />
          <p className="text-caption text-slate-400">{copy.loading}</p>
        </div>
      </div>
    )
  }

  if (filteredData.length === 0) {
    return (
      <div className="card overflow-hidden">
        <div className="p-8 text-center empty-state">
          {emptyIcon || <div className="empty-state-icon" />}
          <p className="empty-state-title">{copy.noDataFound}</p>
          <p className="empty-state-desc">{emptyText}</p>
        </div>
      </div>
    )
  }

  return (
    <div className={`card overflow-hidden ${className}`}>
      {filterable && (
        <div className="p-4 border-b border-slate-200 dark:border-slate-700">
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder={copy.filter}
                value={globalFilter}
                onChange={e => { setGlobalFilter(e.target.value); setCurrentPage(1) }}
                className="form-input max-w-xs"
              />
            </label>
          </div>
        </div>
      )}

      <div className="table-container">
        <table className="table" role="grid">
          <thead>
            <tr>
              {selection && (
                <th className="table-header px-4 py-3 w-12">
                  <input
                    type="checkbox"
                    checked={paginatedData.length > 0 && paginatedData.every(row => selection.selected.has(selection.getKey(row)))}
                    onChange={e => handleSelectAll(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-brand-500 focus:ring-brand-500"
                    aria-label={copy.selectAll}
                  />
                </th>
              )}
              {columns.map(column => (
                <th
                  key={column.key}
                  className={`table-header px-4 py-3 ${column.align === "center" ? "text-center" : column.align === "right" ? "text-right" : ""}`}
                  style={{ width: column.width }}
                >
                  <div className="flex items-center gap-1">
                    <span>{column.header}</span>
                    {sortable && column.sortable && <SortIcon column={column} sortConfig={sortConfig} onSort={handleSort} />}
                  </div>
                </th>
              ))}
              {actions && (
                <th className="table-header px-4 py-3 text-center w-24">{copy.actions}</th>
              )}
            </tr>
          </thead>
          <tbody>
            {paginatedData.map((row, index) => (
              <tr key={row.id} className="table-row" onClick={() => onRowClick?.(row)} style={{ cursor: onRowClick ? "pointer" : "default" }}>
                {selection && (
                  <td className="table-cell px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selection.selected.has(selection.getKey(row))}
                      onChange={e => handleRowSelect(row, e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                      aria-label={copy.selectRow}
                    />
                  </td>
                )}
                {columns.map(column => (
                  <td
                    key={column.key}
                    className={`table-cell ${column.align === "center" ? "text-center" : column.align === "right" ? "text-right" : ""} ${column.className || ""}`}
                  >
                    {column.render ? column.render(row, index) : String(row[column.key as keyof T] ?? "")}
                  </td>
                ))}
                {actions && (
                  <td className="table-cell text-center">
                    <div className="flex items-center justify-center gap-1">
                      {actions.render(row)}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pagination && totalPages > 1 && (
        <div className="border-t border-slate-200 dark:border-slate-700">
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
          />
        </div>
      )}
    </div>
  )
}