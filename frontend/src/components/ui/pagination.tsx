"use client"

import { useId } from "react"
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react"
import { Button } from "./button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select"
import { cn } from "@/lib/utils"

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
  const pageSizeId = useId()
  const sizes = [...new Set([...pageSizeOptions, pageSize])].sort((a, b) => a - b)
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
      aria-label="Pagination"
      className={cn(
        "flex flex-col gap-3 border-t border-border bg-card px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4",
        className
      )}
    >
      <p className="text-caption text-muted-foreground">
        {total === 0 ? (
          <>No {itemLabel}</>
        ) : (
          <>
            Showing <span className="tnum font-medium text-foreground">{first}</span>–
            <span className="tnum font-medium text-foreground">{last}</span> of{" "}
            <span className="tnum font-medium text-foreground">{total}</span> {itemLabel}
          </>
        )}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        {onPageSizeChange && (
          <div className="flex items-center gap-2">
            <label htmlFor={pageSizeId} className="text-caption text-muted-foreground">
              Rows
            </label>
            <Select value={String(pageSize)} onValueChange={(v) => onPageSizeChange(Number(v))}>
              <SelectTrigger id={pageSizeId} className="h-8 w-[4.5rem] text-caption" aria-label="Rows per page">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {sizes.map((size) => (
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
            aria-label="First page"
          >
            <ChevronsLeft aria-hidden />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => onPageChange(current - 1)}
            disabled={current <= 1}
            aria-label="Previous page"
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
                    aria-label={`Page ${p}`}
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
            Page <span className="tnum">{current}</span> of <span className="tnum">{pageCount}</span>
          </span>

          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => onPageChange(current + 1)}
            disabled={current >= pageCount}
            aria-label="Next page"
          >
            <ChevronRight aria-hidden />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => onPageChange(pageCount)}
            disabled={current >= pageCount}
            aria-label="Last page"
          >
            <ChevronsRight aria-hidden />
          </Button>
        </div>
      </div>
    </nav>
  )
}
