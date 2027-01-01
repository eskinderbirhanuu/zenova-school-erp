"use client"

import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react"
import { Button } from "./button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select"
import { cn } from "@/lib/utils"
import { useLanguage } from "@/lib/i18n"

interface PaginationProps {
  page: number
  pageSize: number
  /** Total number of rows across all pages. */
  total: number
  onPageChange: (page: number) => void
  onPageSizeChange?: (size: number) => void
  pageSizeOptions?: number[]
  /** Plural noun for the range summary, e.g. "students". */
  itemLabel?: string
  className?: string
}

/**
 * Pagination — "showing X–Y of Z" plus windowed page numbers.
 * Large result sets are the norm in an ERP, so the control must always state
 * the current window in words, not just highlight a number.
 */
export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 25, 50, 100],
  itemLabel = "items",
  className,
}: PaginationProps) {
  const { t } = useLanguage()
  const pageCount = Math.max(1, Math.ceil(total / Math.max(1, pageSize)))
  const current = Math.min(Math.max(1, page), pageCount)
  const first = total === 0 ? 0 : (current - 1) * pageSize + 1
  const last = Math.min(current * pageSize, total)

  // Windowed page numbers: always show first/last, plus ±1 around the current.
  const pages: (number | "gap")[] = []
  const push = (v: number | "gap") => pages.push(v)
  const windowStart = Math.max(2, current - 1)
  const windowEnd = Math.min(pageCount - 1, current + 1)
  push(1)
  if (windowStart > 2) push("gap")
  for (let p = windowStart; p <= windowEnd; p++) push(p)
  if (windowEnd < pageCount - 1) push("gap")
  if (pageCount > 1) push(pageCount)

  return (
    <nav
      aria-label={t("Pagination")}
      className={cn(
        "flex flex-col gap-3 border-t border-border bg-card px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4",
        className
      )}
    >
      <p className="text-caption text-muted-foreground">
        {total === 0
          ? t("No {label}", { label: t(itemLabel) })
          : t("Showing {first}–{last} of {total} {label}", { first, last, total, label: t(itemLabel) })}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        {onPageSizeChange && (
          <div className="flex items-center gap-2">
            <label htmlFor="page-size" className="text-caption text-muted-foreground">
              {t("Rows")}
            </label>
            <Select value={String(pageSize)} onValueChange={(v) => onPageSizeChange(Number(v))}>
              <SelectTrigger id="page-size" className="h-8 w-[4.5rem] text-caption" aria-label={t("Rows per page")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {pageSizeOptions.map((size) => (
                  <SelectItem key={size} value={String(size)}>
                    {size}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => onPageChange(1)}
            disabled={current <= 1}
            aria-label={t("First page")}
          >
            <ChevronsLeft aria-hidden />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => onPageChange(current - 1)}
            disabled={current <= 1}
            aria-label={t("Previous page")}
          >
            <ChevronLeft aria-hidden />
          </Button>

          <ul className="hidden items-center gap-1 sm:flex">
            {pages.map((p, i) =>
              p === "gap" ? (
                <li key={`gap-${i}`} className="px-1 text-caption text-muted-foreground" aria-hidden>
                  …
                </li>
              ) : (
                <li key={p}>
                  <Button
                    variant={p === current ? "default" : "ghost"}
                    size="icon-sm"
                    onClick={() => onPageChange(p)}
                    aria-label={t("Page {page}", { page: p })}
                    aria-current={p === current ? "page" : undefined}
                    className="tnum"
                  >
                    {p}
                  </Button>
                </li>
              )
            )}
          </ul>
          <span className="px-2 text-caption text-muted-foreground sm:hidden">
            {t("Page {current} of {pageCount}", { current, pageCount })}
          </span>

          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => onPageChange(current + 1)}
            disabled={current >= pageCount}
            aria-label={t("Next page")}
          >
            <ChevronRight aria-hidden />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => onPageChange(pageCount)}
            disabled={current >= pageCount}
            aria-label={t("Last page")}
          >
            <ChevronsRight aria-hidden />
          </Button>
        </div>
      </div>
    </nav>
  )
}
