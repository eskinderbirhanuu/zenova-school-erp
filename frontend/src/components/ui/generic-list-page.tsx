"use client"

import { useState, type ReactNode } from "react"
import { Download, Plus } from "lucide-react"
import { Button } from "./button"
import { ListToolbar, SegmentToggle } from "./toolbar"
import { DataTable, type Column } from "./data-table"
import { Pagination } from "./pagination"
import { PageHeader, type Crumb } from "./page-header"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    searchPlaceholder: "Search…",
    record: "record",
    records: "records",
    exportLabel: "Export",
    exportTitle: "Export {title}",
    newLabel: "New",
    searchTitle: "Search {title}",
    timePeriod: "Time period",
    noTitle: "No {title} yet",
    emptyCreate: "Create the first record to get started, or clear your filters to widen the search.",
    emptyNoCreate: "Clear your filters to widen the search, or check back once records exist.",
    create: "Create",
  },
  am: {
    searchPlaceholder: "ፈልግ...",
    record: "መዝገብ",
    records: "መዝገቦች",
    exportLabel: "ላክ",
    exportTitle: "{title} ላክ",
    newLabel: "አዲስ",
    searchTitle: "{title} ፈልግ",
    timePeriod: "የጊዜ ጊዜ",
    noTitle: "እስካሁን {title} የለም",
    emptyCreate: "ለመጀመር የመጀመሪያውን መዝገብ ይፍጠሩ፣ ወይም ፍለጋውን ለማስፋት ማጣሪያዎችን ያጽዱ።",
    emptyNoCreate: "ፍለጋውን ለማስፋት ማጣሪያዎችን ያጽዱ፣ ወይም መዝገቦች ሲኖሩ እንደገና ይመልከቱ።",
    create: "ፍጠር",
  },
  om: {
    searchPlaceholder: "Barbaadi…",
    record: "galmee",
    records: "galmeewwan",
    exportLabel: "Ala baasi",
    exportTitle: "{title} ala baasi",
    newLabel: "Haaraa",
    searchTitle: "{title} barbaadi",
    timePeriod: "Yeroo",
    noTitle: "Ammaaf {title} hin jiru",
    emptyCreate: "Jalqabuuf galmee jalqabaa uumi, yookaan barbaaduu bal'isuuf filtaroota kee haqi.",
    emptyNoCreate: "Barbaaduu bal'isuuf filtaroota kee haqi, yookaan galmeewwan yeroo jiran irra deebi'ii ilaali.",
    create: "Uumi",
  },
  ti: {
    searchPlaceholder: "ድለ…",
    record: "መዝገብ",
    records: "መዝገባት",
    exportLabel: "ኣውጽእ",
    exportTitle: "{title} ኣውጽእ",
    newLabel: "ሓድሽ",
    searchTitle: "{title} ድለ",
    timePeriod: "ግዜ",
    noTitle: "ክሳብ ሕጂ {title} የለን",
    emptyCreate: "ንምጅማር ቀዳማይ መዝገብ ፍጠሩ፣ ወይ ድሌቱን ንምስፋሕ መጻረዪታትኩም ኣጽርዩ።",
    emptyNoCreate: "ድሌቱን ንምስፋሕ መጻረዪታትኩም ኣጽርዩ፣ ወይ መዝገባት ምስ ተረኽቡ እንደገና ተመልከቱ።",
    create: "ፍጠር",
  },
}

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
  searchPlaceholder,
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
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [searchInput, setSearchInput] = useState("")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(defaultPageSize)

  const isServerPaginated = Boolean(serverPagination)
  const shouldPaginate = paginate ?? (!isServerPaginated && data.length > 25)

  const currentPage = isServerPaginated ? serverPagination!.page : page
  const currentPageSize = isServerPaginated ? serverPagination!.pageSize : pageSize
  const total = isServerPaginated ? serverPagination!.total : (totalItems ?? data.length)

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
              {totalItems.toLocaleString()} {totalItems === 1 ? t.record : t.records}
            </p>
          ) : null
        }
        actions={
          <>
            {actions}
            {onExport && (
              <Button variant="outline" size="sm" onClick={onExport}>
                <Download aria-hidden />
                <span className="hidden sm:inline">{t.exportLabel}</span>
                <span className="sr-only sm:hidden">{t.exportTitle.replace("{title}", title)}</span>
              </Button>
            )}
            {onCreateClick && (
              <Button size="sm" onClick={onCreateClick}>
                <Plus aria-hidden />
                {onCreateLabel || t.newLabel}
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
                  placeholder: searchPlaceholder ?? t.searchPlaceholder,
                  label: t.searchTitle.replace("{title}", title),
                }
              : undefined
          }
          filters={
            <>
              {extraFilters}
              {periods && onPeriodChange && selectedPeriod && (
                <SegmentToggle
                  label={t.timePeriod}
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
          emptyTitle={emptyTitle || t.noTitle.replace("{title}", title.toLowerCase())}
          emptyDescription={
            emptyDescription ||
            (onCreateClick ? t.emptyCreate : t.emptyNoCreate)
          }
          emptyAction={
            emptyAction ?? (onCreateClick ? { label: onCreateLabel || t.create, onClick: onCreateClick } : undefined)
          }
          className="rounded-none border-0 shadow-none"
        />

        {showPagination && (
          <Pagination
            page={currentPage}
            pageSize={currentPageSize}
            total={total}
            onPageChange={handlePageChange}
            onPageSizeChange={handlePageSizeChange}
            itemLabel={t.records}
          />
        )}
      </section>
    </div>
  )
}
