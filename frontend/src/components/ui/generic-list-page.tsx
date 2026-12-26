"use client"

import { useState, type ReactNode } from "react"
import { Download, Plus } from "lucide-react"
import { Button } from "./button"
import { ListToolbar, SegmentToggle } from "./toolbar"
import { DataTable, type Column } from "./data-table"
import { Pagination } from "./pagination"
import { PageHeader, type Crumb } from "./page-header"

interface GenericListPageProps<T> {
  title: string
  description?: string
  columns: Column<T>[]
  data: T[]
  keyExtractor: (item: T) => string
  loading?: boolean
  /** User-safe error message. Leave undefined while the request is in flight. */
  error?: string
  onRetry?: () => void
  searchPlaceholder?: string
  onSearch?: (query: string) => void
  onRowClick?: (item: T) => void
  onCreateLabel?: string
  onCreateClick?: () => void
  emptyTitle?: string
  emptyDescription?: string
  emptyAction?: { label: string; onClick: () => void }
  /** Extra header buttons. */
  actions?: ReactNode
  /** Filter controls placed in the toolbar (selects, date ranges, …). */
  extraFilters?: ReactNode
  periods?: { label: string; value: string }[]
  selectedPeriod?: string
  onPeriodChange?: (period: string) => void
  mobileCardRender?: (item: T) => ReactNode
  selectable?: boolean
  selectedKeys?: Set<string>
  onSelectionChange?: (keys: Set<string>) => void
  bulkActions?: ReactNode
  onExport?: () => void
  caption?: string
  /** Row count reported by the server; drives the record summary. */
  totalItems?: number
  breadcrumbs?: Crumb[]
  dense?: boolean
  /** Force pagination on/off. Defaults to on for result sets larger than 25. */
  paginate?: boolean
  defaultPageSize?: number
  /** Server-side pagination — supply these when the API already paginates. */
  serverPagination?: {
    page: number
    pageSize: number
    total: number
    onPageChange: (page: number) => void
    onPageSizeChange?: (size: number) => void
  }
}

/**
 * GenericListPage — the canonical list/index page used by every role.
 *
 * Composition, top to bottom:
 *   PageHeader   → where am I, what is this, what can I create/export
 *   ListToolbar  → search, filters, period switch
 *   DataTable    → sortable, responsive, with mobile card fallback
 *   Pagination   → windowed pages + rows-per-page
 *
 * ERP users scan, filter, then act — so the data starts immediately below the
 * title. Decorative hero panels only push records below the fold.
 */
export function GenericListPage<T>({
  title,
  description,
  columns,
  data,
  keyExtractor,
  loading,
  error,
  onRetry,
  searchPlaceholder = "Search…",
  onSearch,
  onRowClick,
  onCreateLabel,
  onCreateClick,
  emptyTitle,
  emptyDescription,
  emptyAction,
  actions,
  extraFilters,
  periods,
  selectedPeriod,
  onPeriodChange,
  mobileCardRender,
  selectable,
  selectedKeys,
  onSelectionChange,
  bulkActions,
  onExport,
  caption,
  totalItems,
  breadcrumbs,
  dense,
  paginate,
  defaultPageSize = 25,
  serverPagination,
}: GenericListPageProps<T>) {
  const [searchInput, setSearchInput] = useState("")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(defaultPageSize)

  const isServerPaginated = Boolean(serverPagination)
  const shouldPaginate = paginate ?? (isServerPaginated || data.length > pageSize)
  const currentPageSize = Math.max(1, isServerPaginated ? serverPagination!.pageSize : pageSize)
  // Only loaded rows can be paginated locally. A server-reported total is
  // metadata unless the caller supplies the server pagination callbacks.
  const total = isServerPaginated ? serverPagination!.total : data.length
  const pageCount = Math.max(1, Math.ceil(total / currentPageSize))
  const currentPage = Math.min(Math.max(1, isServerPaginated ? serverPagination!.page : page), pageCount)

  const visibleData =
    shouldPaginate && !isServerPaginated
      ? data.slice((currentPage - 1) * currentPageSize, currentPage * currentPageSize)
      : data

  const handleSearch = (value: string) => {
    setSearchInput(value)
    if (!isServerPaginated) setPage(1)
    onSearch?.(value)
  }

  const handlePageChange = (next: number) => {
    if (isServerPaginated) serverPagination!.onPageChange(next)
    else setPage(next)
  }

  const handlePageSizeChange = (size: number) => {
    if (isServerPaginated) serverPagination!.onPageSizeChange?.(size)
    else {
      setPageSize(size)
      setPage(1)
    }
  }

  const showPagination = shouldPaginate && !loading && !error && data.length > 0


  return (
    <div className="space-y-5">
      <PageHeader
        title={title}
        description={description}
        breadcrumbs={breadcrumbs}
        meta={
          totalItems != null && !loading && !error ? (
            <p className="tnum text-caption text-muted-foreground">
              {totalItems.toLocaleString()} {totalItems === 1 ? "record" : "records"}
            </p>
          ) : null
        }
        actions={
          <>
            {actions}
            {onExport && (
              <Button variant="outline" size="sm" onClick={onExport}>
                <Download aria-hidden />
                <span className="hidden sm:inline">Export</span>
                <span className="sr-only sm:hidden">Export {title}</span>
              </Button>
            )}
            {onCreateClick && (
              <Button size="sm" onClick={onCreateClick}>
                <Plus aria-hidden />
                {onCreateLabel || "New"}
              </Button>
            )}
          </>
        }
      />

      <section className="overflow-hidden rounded-lg border border-border bg-card shadow-xs" aria-label={title}>
        <ListToolbar
          search={
            onSearch
              ? {
                  value: searchInput,
                  onChange: handleSearch,
                  placeholder: searchPlaceholder,
                  label: `Search ${title}`,
                }
              : undefined
          }
          filters={
            <>
              {extraFilters}
              {periods && onPeriodChange && selectedPeriod && (
                <SegmentToggle
                  label="Time period"
                  value={selectedPeriod}
                  onChange={onPeriodChange}
                  options={periods.map((p) => ({ label: p.label, value: p.value }))}
                  size="sm"
                />
              )}
            </>
          }
        />

        <DataTable
          columns={columns}
          data={visibleData}
          keyExtractor={keyExtractor}
          onRowClick={onRowClick}
          selectable={selectable}
          selectedKeys={selectedKeys}
          onSelectionChange={onSelectionChange}
          bulkActions={bulkActions}
          mobileCardRender={mobileCardRender}
          caption={caption || title}
          dense={dense}
          loading={loading}
          error={error}
          onRetry={onRetry}
          emptyTitle={emptyTitle || `No ${title.toLowerCase()} yet`}
          emptyDescription={
            emptyDescription ||
            (onCreateClick
              ? "Create the first record to get started, or clear your filters to widen the search."
              : "Clear your filters to widen the search, or check back once records exist.")
          }
          emptyAction={
            emptyAction ?? (onCreateClick ? { label: onCreateLabel || "Create", onClick: onCreateClick } : undefined)
          }
          className="rounded-none border-0 shadow-none"
        />

        {showPagination && (
          <Pagination
            page={currentPage}
            pageSize={currentPageSize}
            total={total}
            onPageChange={handlePageChange}
            onPageSizeChange={
              !isServerPaginated || serverPagination!.onPageSizeChange
                ? handlePageSizeChange
                : undefined
            }
            itemLabel="records"
          />
        )}
      </section>
    </div>
  )
}
