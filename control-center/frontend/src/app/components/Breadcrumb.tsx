"use client"

import { ChevronRight, Home } from "lucide-react"
import Link from "next/link"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: { breadcrumb: "Breadcrumb", dashboard: "Dashboard" },
  am: { breadcrumb: "የገጽ መንገድ", dashboard: "ዳሽቦርድ" },
  om: { breadcrumb: "Daandii fuulaa", dashboard: "Daashboordii" },
  ti: { breadcrumb: "መንገዲ ገጽ", dashboard: "ዳሽቦርድ" },
}

interface BreadcrumbItem {
  label: string
  href?: string
}

interface BreadcrumbProps {
  items: BreadcrumbItem[]
  className?: string
}

export function Breadcrumb({ items, className = "" }: BreadcrumbProps) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  return (
    <nav className={`flex items-center gap-2 text-sm ${className}`} aria-label={t.breadcrumb}>
      <ol className="flex items-center gap-2">
        <li>
          <Link href="/" className="flex items-center gap-1 text-slate-500 hover:text-brand-600 dark:text-slate-400 dark:hover:text-brand-400 transition-colors">
            <Home className="h-4 w-4" />
            <span className="hidden sm:inline">{t.dashboard}</span>
          </Link>
        </li>
        {items.map((item, index) => (
          <li key={item.label} className="flex items-center gap-2">
            <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
            {item.href ? (
              <Link href={item.href} className="text-slate-500 hover:text-brand-600 dark:text-slate-400 hover:text-brand-400 transition-colors font-medium">
                {item.label}
              </Link>
            ) : (
              <span className="text-slate-900 font-medium dark:text-white" aria-current="page">
                {item.label}
              </span>
            )}
        </li>
      ))}
      </ol>
    </nav>
  )
}