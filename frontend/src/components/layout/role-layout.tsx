"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { cn } from "@/lib/utils"
import { useAuth } from "@/services/auth-context"
import { NotificationBell } from "@/components/layout/notification-bell"
import { ThemeToggle } from "@/components/layout/theme-toggle"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { LogOut, ChevronRight, Menu, X, ChevronDown, Search, type LucideIcon } from "lucide-react"
import { useState, useEffect, useRef, useCallback } from "react"
import { ROLE_ACCENT, type RoleAccent } from "@/config/navigation"
import { LanguageSwitch } from "@/components/layout/language-switch"
import { useLang, pick } from "@/lib/i18n"

import { useSchoolBranding } from "@/hooks/use-school-branding"
/* Shell chrome labels in both languages. Page content is translated per page. */
const SHELL_COPY = {
  en: {
    skip: "Skip to main content",
    mainNav: "Main navigation",
    signOut: "Sign Out",
    openNav: "Open navigation",
    closeNav: "Close navigation",
    expand: "Expand sidebar",
    collapse: "Collapse sidebar",
    search: "Search",
    openPalette: "Open command palette",
    navMenu: "Navigation menu",
    controlCenter: "Control Center",
    breadcrumb: "Breadcrumb",
    sectionLabel: "{name} section",
    commandPalette: "Command palette",
    searchPages: "Search pages",
    searchPagesPlaceholder: "Search pages...",
    noPagesFound: "No pages found for \u201c{query}\u201d",
    navigate: "Navigate",
    open: "Open",
    close: "Close",
  },
  am: {
    skip: "ወደ ዋናው ይዘት ዝለል",
    mainNav: "ዋና ምናሌ",
    signOut: "ውጣ",
    openNav: "ምናሌ ክፈት",
    closeNav: "ምናሌ ዝጋ",
    expand: "የጎን አሞሌ ዘርጋ",
    collapse: "የጎን አሞሌ ጠቅልል",
    search: "ፈልግ",
    openPalette: "የፍለጋ መስኮት ክፈት",
    navMenu: "የአሰሳ ምናሌ",
    controlCenter: "የመቆጣጠሪያ ማዕከል",
    breadcrumb: "የመንገድ አሰሳ",
    sectionLabel: "የ{name} ክፍል",
    commandPalette: "የትዕዛዝ መስኮት",
    searchPages: "ገጾችን ፈልግ",
    searchPagesPlaceholder: "ገጾችን ፈልግ...",
    noPagesFound: "ለ\u201c{query}\u201d ገጽ አልተገኘም",
    navigate: "አሰሳ",
    open: "ክፈት",
    close: "ዝጋ",
  },
  om: {
    skip: "Gara qabiyyee ijoo darbi",
    mainNav: "Menu ijoo",
    signOut: "Ba'i",
    openNav: "Menu bani",
    closeNav: "Menu cufi",
    expand: "Garba cinaa babal'isi",
    collapse: "Garba cinaa gabaabsi",
    search: "Barbaadi",
    openPalette: "Dirree barbaachaa bani",
    navMenu: "Menu naannessuu",
    controlCenter: "Giddu-gala To'annoo",
    breadcrumb: "Adeemsa karaa",
    sectionLabel: "Kutaa {name}",
    commandPalette: "Dirree ajajaa",
    searchPages: "Fuula barbaadi",
    searchPagesPlaceholder: "Fuula barbaadi...",
    noPagesFound: "Fuulli \u201c{query}\u201d hin argamne",
    navigate: "Naanna'i",
    open: "Bani",
    close: "Cufi",
  },
  ti: {
    skip: "ናብ ቀንዲ ትሕዝቶ ዝለል",
    mainNav: "ቀንዲ ዝርዝር",
    signOut: "ውጻእ",
    openNav: "ዝርዝር ክፈት",
    closeNav: "ዝርዝር ዕጸው",
    expand: "ጎናዊ ኣሞላ ኣስፍሕ",
    collapse: "ጎናዊ ኣሞላ ኣጽብብ",
    search: "ድለ",
    openPalette: "ናይ ትእዛዝ መስኮት ክፈት",
    navMenu: "ዝርዝር መምርሒ",
    controlCenter: "ማእከል መቆጻጸሪ",
    breadcrumb: "መምርሒ መገዲ",
    sectionLabel: "ክፍሊ {name}",
    commandPalette: "ናይ ትእዛዝ መስኮት",
    searchPages: "ገጻት ድለ",
    searchPagesPlaceholder: "ገጻት ድለ...",
    noPagesFound: "ን“{query}” ዝኾነ ገጽ ኣይተረኽበን",
    navigate: "ምምርሓት",
    open: "ክፈት",
    close: "ዕጸው",
  },
} as const
type ShellCopy = Record<keyof (typeof SHELL_COPY)["en"], string>

interface NavItem {
  href: string
  label: string
  icon: LucideIcon
}

interface NavSection {
  section: string
  items: NavItem[]
}

function SkipLink({ label }: { label: string }) {
  return (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:absolute focus:z-[100] focus:top-2 focus:left-2 focus:rounded-[var(--r-sm)] focus:bg-brand-600 focus:px-4 focus:py-2 focus:text-surface focus:text-sm focus:font-medium focus:shadow-lg"
    >
      {label}
    </a>
  )
}

function BrandMark({ isOrg }: { isOrg: boolean }) {
  if (isOrg) {
    return <img src="/assets/branding/zenova-mark-dark.png" alt="ZENOVA" className="h-8 w-8 object-contain shrink-0" />
  }
  return (
    <>
      <img src="/assets/branding/zenova-mark.png" alt="ZENOVA" className="h-8 w-8 object-contain shrink-0 dark:hidden" />
      <img src="/assets/branding/zenova-mark-dark.png" alt="ZENOVA" className="h-8 w-8 object-contain shrink-0 hidden dark:block" />
    </>
  )
}

function SidebarNav({ items, pathname, onNavigate, collapsed, navLabel }: { items: NavSection[]; pathname: string; onNavigate?: () => void; collapsed: boolean; navLabel: string }) {
  const [lang] = useLang()
  const t: ShellCopy = pick(SHELL_COPY, lang)
  const [expandedSections, setExpandedSections] = useState<Set<string>>(() =>
    new Set(items.map((s: any) => s.section))
  )

  const toggleSection = (section: string) => {
    setExpandedSections((prev) => {
      const next = new Set(prev)
      if (next.has(section)) next.delete(section)
      else next.add(section)
      return next
    })
  }

  return (
    <nav className="flex-1 space-y-1 p-3 overflow-y-auto" aria-label={navLabel}>
      {items.map((section: any) => {
        const isExpanded = expandedSections.has(section.section)
        return (
          <div key={section.section}>
            <button
              onClick={() => toggleSection(section.section)}
              className={cn(
                "flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/60 hover:text-muted-foreground hover:bg-muted/50 transition-colors",
                collapsed && "justify-center px-0"
              )}
              aria-expanded={isExpanded}
              aria-label={t.sectionLabel.replace("{name}", section.section)}
            >
              {!collapsed && (
                <>
                  <span className="flex-1 text-left">{section.section}</span>
                  <ChevronDown className={cn("h-3 w-3 transition-transform duration-200", !isExpanded && "-rotate-90")} />
                </>
              )}
              {collapsed && <span className="sr-only">{section.section}</span>}
            </button>
            {isExpanded && section.items.map((item: any) => {
              const isActive = pathname === item.href || pathname.startsWith(item.href + "/")
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-150 group relative",
                    isActive
                      ? "bg-brand-50 text-brand-600 font-semibold"
                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                    collapsed && "justify-center px-2"
                  )}
                >
                  {isActive && (
                    <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-[3px] rounded-r-full bg-brand-500" />
                  )}
                  <item.icon className={cn("h-4 w-4 shrink-0", isActive ? "text-brand-600" : "text-muted-foreground/70 group-hover:text-foreground")} />
                  {!collapsed && <span>{item.label}</span>}
                  {collapsed && <span className="sr-only">{item.label}</span>}
                </Link>
              )
            })}
          </div>
        )
      })}
    </nav>
  )
}

function Breadcrumbs({ pathname }: { pathname: string }) {
  const [lang] = useLang()
  const t: ShellCopy = pick(SHELL_COPY, lang)
  const segments = pathname.split("/").filter(Boolean)
  return (
    <nav aria-label={t.breadcrumb} className="flex items-center gap-1 text-sm text-muted-foreground">
      <ol className="flex items-center gap-1" itemScope itemType="https://schema.org/BreadcrumbList">
        {segments.map((seg, i) => (
          <li
            key={i}
            className="flex items-center gap-1"
            itemProp="itemListElement"
            itemScope
            itemType="https://schema.org/ListItem"
          >
            {i > 0 && <ChevronRight className="h-3 w-3" aria-hidden />}
            <span
              itemProp="name"
              className={cn(i === segments.length - 1 && "font-medium text-foreground")}
              aria-current={i === segments.length - 1 ? "page" : undefined}
            >
              {seg.charAt(0).toUpperCase() + seg.slice(1)}
            </span>
            <meta itemProp="position" content={String(i + 1)} />
          </li>
        ))}
      </ol>
    </nav>
  )
}

export function RoleLayout({ role, navItems, children }: { role: string; navItems: NavSection[]; children: React.ReactNode }) {
  const pathname = usePathname()
  const { user, logout } = useAuth()
  const router = useRouter()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const schoolBrand = useSchoolBranding()
  const [commandOpen, setCommandOpen] = useState(false)
  const mobileSidebarRef = useRef<HTMLDivElement>(null)
  const mainContentRef = useRef<HTMLDivElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)

  const accent = ROLE_ACCENT[role] || ROLE_ACCENT.DEFAULT
  const [lang] = useLang()
  const t: ShellCopy = pick(SHELL_COPY, lang)
  const isOrg = role === "SUPER_ADMIN"

  const handleLogout = () => {
    logout()
    router.push(role === "SUPER_ADMIN" ? "/super-admin/login" : "/login")
  }

  // Marks the Control Center shell on <body> so print styles can hide its chrome
  // (sidebar, header). Screen colours follow the user's theme; only the chrome stays dark.
  useEffect(() => {
    if (!isOrg) return
    document.body.classList.add("org-console")
    return () => document.body.classList.remove("org-console")
  }, [isOrg])

  useEffect(() => {
    if (mobileOpen) {
      previousFocusRef.current = document.activeElement as HTMLElement
      const firstFocusable = mobileSidebarRef.current?.querySelector<HTMLElement>(
        'a, button, input, [tabindex]:not([tabindex="-1"])'
      )
      firstFocusable?.focus()
    } else if (previousFocusRef.current) {
      previousFocusRef.current.focus()
      previousFocusRef.current = null
    }
  }, [mobileOpen])

  useEffect(() => {
    if (!mobileOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileOpen(false)
        return
      }
      if (e.key === "Tab" && mobileSidebarRef.current) {
        const focusable = mobileSidebarRef.current.querySelectorAll<HTMLElement>(
          'a, button, input, [tabindex]:not([tabindex="-1"])'
        )
        if (focusable.length === 0) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [mobileOpen])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault()
        setCommandOpen((prev) => !prev)
      }
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [])

  useEffect(() => {
    if (commandOpen) return
  }, [commandOpen])

  const closeCommandPalette = useCallback(() => setCommandOpen(false), [])

  return (
    <div className="flex min-h-screen">
      <SkipLink label={t.skip} />

      <aside
        className={cn(
          "hidden lg:flex lg:flex-col lg:border-r lg:h-screen lg:sticky lg:top-0 transition-all duration-300",
          collapsed ? "lg:w-[68px]" : "lg:w-64",
          isOrg
            ? "org-sidebar bg-background border-r border-border"
            : "bg-surface"
        )}
        style={{ borderLeftColor: `hsl(${accent.hue}, 70%, 55%)` } as React.CSSProperties}
      >
        <div className="flex h-14 items-center gap-2 border-b border-border px-4">
          {!isOrg && schoolBrand ? (
            <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg bg-white shrink-0 ring-1 ring-border">
              {schoolBrand.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={schoolBrand.logo_url} alt={schoolBrand.name} className="h-full w-full object-contain" />
              ) : (
                <span className="text-sm font-bold text-primary">{schoolBrand.name.charAt(0)}</span>
              )}
            </div>
          ) : (
            <BrandMark isOrg={isOrg} />
          )}
          {!collapsed && (
            <span className="leading-tight">
              <span className="font-semibold block truncate max-w-[140px]">{!isOrg && schoolBrand ? schoolBrand.name : "ZENOVA"}</span>
              {isOrg && <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/70 block -mt-0.5">{t.controlCenter}</span>}
            </span>
          )}
          <button
            onClick={() => setCollapsed((c) => !c)}
            className={cn(
              "ml-auto h-6 w-6 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors",
              collapsed && "ml-0"
            )}
            aria-label={collapsed ? t.expand : t.collapse}
          >
            <ChevronRight className={cn("h-3.5 w-3.5 transition-transform duration-200", !collapsed && "rotate-180")} />
          </button>
        </div>
        <SidebarNav items={navItems} pathname={pathname} collapsed={collapsed} navLabel={t.mainNav} />
        <Separator />
        {!collapsed ? (
          <div className="p-3">
            <div className="mb-2 px-3 py-2">
              <p className="text-sm font-medium truncate">{user?.full_name}</p>
              <p className="text-xs text-muted-foreground">{user?.role}</p>
            </div>
            <Button variant="ghost" className="w-full justify-start gap-3 text-muted-foreground" onClick={handleLogout}>
              <LogOut className="h-4 w-4" />
              {t.signOut}
            </Button>
          </div>
        ) : (
          <div className="p-2 flex flex-col items-center gap-1">
            <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center text-xs font-bold">
              {user?.full_name?.[0] || "?"}
            </div>
            <button
              onClick={handleLogout}
              className="mt-1 h-8 w-8 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
              aria-label={t.signOut}
              title={t.signOut}
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        )}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} aria-hidden />
          <aside
            ref={mobileSidebarRef}
            role="dialog"
            aria-modal="true"
            aria-label={t.navMenu}
            className={cn(
              "fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r",
              isOrg ? "org-sidebar bg-background border-r border-border" : "bg-surface"
            )}
          >
            <div className="flex h-14 items-center justify-between border-b border-border px-6">
              <div className="flex items-center gap-2">
                {!isOrg && schoolBrand ? (
                  <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg bg-white shrink-0 ring-1 ring-border">
                    {schoolBrand.logo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={schoolBrand.logo_url} alt={schoolBrand.name} className="h-full w-full object-contain" />
                    ) : (
                      <span className="text-sm font-bold text-primary">{schoolBrand.name.charAt(0)}</span>
                    )}
                  </div>
                ) : (
                  <BrandMark isOrg={isOrg} />
                )}
                <span className="leading-tight">
                  <span className="font-semibold block truncate max-w-[180px]">{!isOrg && schoolBrand ? schoolBrand.name : "ZENOVA"}</span>
                  {isOrg && <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/70 block -mt-0.5">{t.controlCenter}</span>}
                </span>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setMobileOpen(false)} aria-label={t.closeNav}>
                <X className="h-5 w-5" />
              </Button>
            </div>
            <SidebarNav items={navItems} pathname={pathname} onNavigate={() => setMobileOpen(false)} collapsed={false} navLabel={t.mainNav} />
            <Separator />
            <div className="p-4">
              <p className="mb-2 px-3 text-sm font-medium truncate">{user?.full_name}</p>
              <Button variant="ghost" className="w-full justify-start gap-3 text-muted-foreground" onClick={handleLogout}>
                <LogOut className="h-4 w-4" />
                {t.signOut}
              </Button>
            </div>
          </aside>
        </div>
      )}

      <div className="flex flex-1 flex-col min-w-0">
        <header className={cn("flex h-14 items-center gap-4 px-4 lg:px-6 bg-surface", isOrg && "org-sidebar border-b border-border")}>
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label={t.openNav}>
            <Menu className="h-5 w-5" />
          </Button>
          <Breadcrumbs pathname={pathname} />
          <div className="ml-auto flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setCommandOpen(true)}
              className="hidden sm:flex gap-2 text-muted-foreground h-8 rounded-lg border border-border/60 px-3 text-xs"
              aria-label={t.openPalette}
            >
              <Search className="h-3.5 w-3.5" />
              <span>{t.search}</span>
              <kbd className="ml-2 pointer-events-none inline-flex h-5 select-none items-center gap-0.5 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground">
                <span className="text-xs">⌘</span>K
              </kbd>
            </Button>
            <Button variant="ghost" size="sm" onClick={handleLogout} className="gap-2 text-muted-foreground">
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">{t.signOut}</span>
            </Button>
            <LanguageSwitch className="hidden sm:inline-flex" />
            <NotificationBell />
            <ThemeToggle />
          </div>
        </header>
        <main
          ref={mainContentRef}
          id="main-content"
          className="flex-1 overflow-auto p-4 lg:p-8"
          tabIndex={-1}
        >
          {children}
        </main>
      </div>

      {commandOpen && (
        <CommandPalette
          navItems={navItems}
          onClose={closeCommandPalette}
          accent={accent}
        />
      )}
    </div>
  )
}

function CommandPalette({ navItems, onClose }: { navItems: NavSection[]; onClose: () => void; accent: RoleAccent }) {
  const [lang] = useLang()
  const t: ShellCopy = pick(SHELL_COPY, lang)
  const [query, setQuery] = useState("")
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const router = useRouter()

  const allItems = navItems.flatMap((s: any) => s.items)
  const filtered = query
    ? allItems.filter((i: any) => i.label.toLowerCase().includes(query.toLowerCase()))
    : allItems

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActiveIndex(0)
  }, [query])

  const handleSelect = (href: string) => {
    router.push(href)
    onClose()
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      onClose()
    } else if (e.key === "ArrowDown") {
      e.preventDefault()
      setActiveIndex((i) => Math.min(i + 1, filtered.length - 1))
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setActiveIndex((i) => Math.max(i - 1, 0))
    } else if (e.key === "Enter" && filtered[activeIndex]) {
      handleSelect(filtered[activeIndex].href)
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[20vh]" onKeyDown={handleKeyDown}>
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.commandPalette}
        className="relative z-10 w-full max-w-lg rounded-2xl border bg-card shadow-2xl overflow-hidden"
      >
        <div className="flex items-center border-b px-4">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            type="text"
            className="flex-1 h-12 bg-transparent px-3 text-sm outline-none placeholder:text-muted-foreground"
            placeholder={t.searchPagesPlaceholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={t.searchPages}
          />
          <kbd className="pointer-events-none inline-flex h-5 select-none items-center gap-0.5 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground">
            ESC
          </kbd>
        </div>
        {filtered.length > 0 ? (
          <ul ref={listRef} className="max-h-72 overflow-y-auto p-2" role="listbox">
            {filtered.map((item, i) => (
              <li
                key={item.href}
                role="option"
                aria-selected={i === activeIndex}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm cursor-pointer transition-colors",
                  i === activeIndex ? "bg-primary/10 text-primary" : "hover:bg-muted/50"
                )}
                onClick={() => handleSelect(item.href)}
                onMouseEnter={() => setActiveIndex(i)}
              >
                <item.icon className="h-4 w-4 shrink-0" />
                <span className="flex-1">{item.label}</span>
                <span className="text-xs text-muted-foreground font-mono">{item.href}</span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="px-4 py-8 text-center text-sm text-muted-foreground">
            {t.noPagesFound.replace("{query}", query)}
          </div>
        )}
        <div className="border-t px-4 py-2 flex items-center gap-4 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1"><kbd className="rounded border bg-muted px-1 py-0.5 font-mono text-[10px]">↑↓</kbd> {t.navigate}</span>
          <span className="flex items-center gap-1"><kbd className="rounded border bg-muted px-1 py-0.5 font-mono text-[10px]">↵</kbd> {t.open}</span>
          <span className="flex items-center gap-1"><kbd className="rounded border bg-muted px-1 py-0.5 font-mono text-[10px]">ESC</kbd> {t.close}</span>
        </div>
      </div>
    </div>
  )
}
