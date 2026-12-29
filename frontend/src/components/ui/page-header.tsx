"use client"

import Link from "next/link"
import type { ReactNode } from "react"
import { ChevronRight, Home } from "lucide-react"
import { cn } from "@/lib/utils"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: { breadcrumb: "Breadcrumb" },
  am: { breadcrumb: "የገጽ መንገድ" },
  om: { breadcrumb: "Karaa fuulaa" },
  ti: { breadcrumb: "መንገዲ ገጽ" },
}

export interface Crumb {
  label: string
  href?: string
}

interface PageHeaderProps {
  title: string
  description?: string
  actions?: ReactNode
  /** Breadcrumb trail. The last entry is always rendered as the current page. */
  breadcrumbs?: Crumb[]
  /** Small contextual element rendered under the title (status, meta, stats). */
  meta?: ReactNode
  className?: string
}

/** Derives readable crumbs from a pathname when none are supplied. */
export function crumbsFromPath(pathname: string, rootLabel = "Home"): Crumb[] {
  const segments = pathname.split("/").filter(Boolean)
  return [
    { label: rootLabel, href: "/" },
    ...segments.map((segment, i) => ({
      label: segment
        .replace(/-/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase()),
      href: i === segments.length - 1 ? undefined : "/" + segments.slice(0, i + 1).join("/"),
    })),
  ]
}

/**
 * PageHeader — the canonical page title block.
 *
 * Every page uses the same hierarchy: optional breadcrumb, a single H1, an
 * optional one-line description, and actions aligned to the right on desktop /
 * full-width on mobile. Titles are `text-h1` (24px), never display size — the
 * hierarchy inside the page must stay stronger than the chrome around it.
 */
export function PageHeader({
  title,
  description,
  actions,
  breadcrumbs,
  meta,
  className,
}: PageHeaderProps) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  return (
    <header className={cn("space-y-3", className)}>
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label={t.breadcrumb}>
          <ol className="flex flex-wrap items-center gap-1 text-caption text-muted-foreground">
            {breadcrumbs.map((crumb, i) => {
              const isLast = i === breadcrumbs.length - 1
              return (
                <li key={`${crumb.label}-${i}`} className="flex items-center gap-1">
                  {i > 0 && <ChevronRight className="h-3 w-3 shrink-0 opacity-60" aria-hidden />}
                  {i === 0 && <Home className="mr-1 h-3 w-3 shrink-0 opacity-70" aria-hidden />}
                  {crumb.href && !isLast ? (
                    <Link
                      href={crumb.href}
                      className="rounded-sm transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span className={cn("truncate", isLast && "font-medium text-foreground")} aria-current={isLast ? "page" : undefined}>
                      {crumb.label}
                    </span>
                  )}
                </li>
              )
            })}
          </ol>
        </nav>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h1 className="text-h1 font-semibold tracking-tight text-foreground">{title}</h1>
          {description && <p className="max-w-3xl text-caption text-muted-foreground">{description}</p>}
          {meta}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">{actions}</div>
        )}
      </div>
    </header>
  )
}

