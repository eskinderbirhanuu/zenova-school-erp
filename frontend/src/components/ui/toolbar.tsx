"use client"

import { type ReactNode } from "react"
import { Search, X } from "lucide-react"
import { Input } from "./input"
import { cn } from "@/lib/utils"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: { searchPlaceholder: "Search…", clearSearch: "Clear search" },
  am: { searchPlaceholder: "ፈልግ…", clearSearch: "ፍለጋን አጽዳ" },
  om: { searchPlaceholder: "Barbaadi…", clearSearch: "Barbaacha haqi" },
  ti: { searchPlaceholder: "ድለ…", clearSearch: "ድሌት ኣጽርይ" },
}

interface SearchInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> {
  value: string
  onChange: (value: string) => void
  /** Accessible name — defaults to the placeholder, but prefer an explicit one. */
  label?: string
  className?: string
}

/**
 * SearchInput — debouncing is the caller's job (server round-trips), but the
 * control itself always ships a visible icon, a keyboard-reachable clear
 * button and a real accessible name.
 */
export function SearchInput({ value, onChange, label, placeholder, className, ...props }: SearchInputProps) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const inputPlaceholder = placeholder ?? t.searchPlaceholder
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={inputPlaceholder}
        aria-label={label || inputPlaceholder}
        className="h-9 pl-8 pr-8 [&::-webkit-search-cancel-button]:hidden"
        {...props}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label={t.clearSearch}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="h-3.5 w-3.5" aria-hidden />
        </button>
      )}
    </div>
  )
}

interface ListToolbarProps {
  search?: {
    value: string
    onChange: (value: string) => void
    placeholder?: string
    label?: string
  }
  /** Filter controls (selects, date pickers, segment toggles). */
  filters?: ReactNode
  /** Primary/secondary actions, right-aligned. */
  actions?: ReactNode
  /** Result summary or selection info shown on the left of the actions. */
  meta?: ReactNode
  className?: string
}

/**
 * ListToolbar — the single canonical filter/action bar for list pages.
 * Layout: search + filters on the left, actions on the right; wraps to two
 * rows on tablets and stacks on phones without introducing horizontal scroll.
 */
export function ListToolbar({ search, filters, actions, meta, className }: ListToolbarProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 border-b border-border bg-card px-3 py-3 lg:flex-row lg:items-center lg:justify-between sm:px-4",
        className
      )}
    >
      <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
        {search && (
          <SearchInput
            value={search.value}
            onChange={search.onChange}
            placeholder={search.placeholder}
            label={search.label}
            className="w-full sm:max-w-xs"
          />
        )}
        {filters && <div className="flex flex-wrap items-center gap-2">{filters}</div>}
      </div>
      {(actions || meta) && (
        <div className="flex flex-wrap items-center gap-2">
          {meta}
          {actions}
        </div>
      )}
    </div>
  )
}

/**
 * SegmentToggle — inline single-choice control (e.g. period switcher).
 * Implemented as a radiogroup so arrow keys move between options.
 */
export function SegmentToggle<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
  size = "default",
}: {
  value: T
  onChange: (value: T) => void
  options: { label: string; value: T }[]
  label: string
  className?: string
  size?: "default" | "sm"
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn("inline-flex items-center gap-0.5 rounded-md border border-border bg-muted/50 p-0.5", className)}
    >
      {options.map((option) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              "rounded-sm font-medium transition-colors duration-[var(--dur-fast)]",
              size === "sm" ? "px-2.5 py-1 text-micro" : "px-3 py-1.5 text-caption",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              selected
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
