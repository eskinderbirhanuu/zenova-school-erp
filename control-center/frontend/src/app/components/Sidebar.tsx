"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import {
  LayoutDashboard, Building2, Key, Activity, Package, Handshake, Settings,
  ChevronLeft, ChevronRight, Shield, X, LogOut, Users
} from "lucide-react"
import { usePathname } from "next/navigation"
import { useMediaQuery } from "@/app/hooks/useMediaQuery"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    dashboard: "Dashboard",
    schools: "Schools",
    licenses: "Licenses",
    monitoring: "Monitoring",
    updates: "Updates",
    partners: "Partners",
    settings: "Settings",
    management: "Management",
    signOut: "Sign Out",
    directorate: "Directorate",
    employees: "Employees",
    mainNav: "Main navigation",
    closeMenu: "Close menu",
    expandSidebar: "Expand sidebar",
    collapseSidebar: "Collapse sidebar",
  },
  am: {
    dashboard: "ዳሽቦርድ",
    schools: "ትምህርት ቤቶች",
    licenses: "ፍቃዶች",
    monitoring: "ክትትል",
    updates: "ዝማኔዎች",
    partners: "አጋሮች",
    settings: "ቅንብሮች",
    management: "አስተዳደር",
    signOut: "ውጣ",
    directorate: "ዳይሬክቶሬት",
    employees: "ሰራተኞች",
    mainNav: "ዋና ዳሰሳ",
    closeMenu: "ምናሌ ዝጋ",
    expandSidebar: "የጎን አሞሌ ማስፋት",
    collapseSidebar: "የጎን አሞሌ መጨፍለቅ",
  },
  om: {
    dashboard: "Daashboordii",
    schools: "Manneen Barnootaa",
    licenses: "Eeyyama",
    monitoring: "Hordoffii",
    updates: "Haaromsa",
    partners: "Agaarroota",
    settings: "Qindaa'ina",
    management: "Bulchiinsa",
    signOut: "Ba'i",
    directorate: "Daayirektoreetii",
    employees: "Hojjettoota",
    mainNav: "Deemuu ijoo",
    closeMenu: "Menu cufi",
    expandSidebar: "Sidoo-kilaa babal'isi",
    collapseSidebar: "Sidoo-kilaa dhiphisi",
  },
  ti: {
    dashboard: "ዳሽቦርድ",
    schools: "ትምህርት ቤታት",
    licenses: "ፍቓዳት",
    monitoring: "ክትትል",
    updates: "ዝማኔታት",
    settings: "ቅንብራት",
    management: "ኣስተዳደር",
    signOut: "ውጻእ",
    directorate: "ዳይሬክቶሬት",
    employees: "ሰራሕተኛታት",
    mainNav: "ቀንዲ መዳሰሲ",
    closeMenu: "ምናሌ ዕጸው",
    expandSidebar: "ጎናዊ ኣምዓለል ኣስፍሕ",
    collapseSidebar: "ጎናዊ ኣምዓለል ኣጽብብ",
  },
}

interface NavItem {
  labelKey: keyof (typeof COPY)["en"]
  href: string
  icon: React.ComponentType<{ className?: string }>
}

const navigationItems: NavItem[] = [
  { labelKey: "dashboard", href: "/", icon: LayoutDashboard },
  { labelKey: "schools", href: "/customers", icon: Building2 },
  { labelKey: "licenses", href: "/licenses", icon: Key },
  { labelKey: "monitoring", href: "/monitoring", icon: Activity },
  { labelKey: "updates", href: "/updates", icon: Package },
  { labelKey: "partners", href: "/partners", icon: Handshake },
  { labelKey: "settings", href: "/settings", icon: Settings },
]

interface SidebarProps {
  onLogout: () => void
  collapsed?: boolean
  onToggleCollapse?: () => void
  /** Only the owner/admin team hires and manages employees. */
  isOwner?: boolean
}

export function Sidebar({ onLogout, collapsed = false, onToggleCollapse, isOwner = false }: SidebarProps) {
  const [tooltips, setTooltips] = useState<Record<string, boolean>>({})
  const isMobile = useMediaQuery("(max-width: 768px)")
  const pathname = usePathname()
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const items: NavItem[] = isOwner
    ? [...navigationItems, { labelKey: "employees", href: "/team/staff", icon: Users }]
    : navigationItems

  useEffect(() => {
    if (isMobile && !collapsed) {
      document.body.style.setProperty("overflow", "hidden")
    } else {
      document.body.style.removeProperty("overflow")
    }
    return () => { document.body.style.removeProperty("overflow") }
  }, [isMobile, collapsed])

  const handleItemHover = (id: string, show: boolean) => {
    if (collapsed) {
      setTooltips(prev => ({ ...prev, [id]: show }))
    }
  }

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href)

  return (
    <>
      {isMobile && !collapsed && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm animate-fade-in"
          onClick={() => onToggleCollapse?.()}
          aria-hidden="true"
        />
      )}

      <aside
        className={`
          layout-sidebar
          bg-gradient-to-b from-brand-900 via-brand-800 to-brand-900
          transition-all duration-200 ease-out
          ${collapsed ? "w-20" : "w-64"}
          ${isMobile && collapsed ? "hidden" : ""}
          ${isMobile && !collapsed ? "fixed inset-y-0 left-0 z-50 shadow-2xl" : ""}
        `}
        aria-label={t.mainNav}
      >
        {/* Logo */}
        <div className="flex items-center gap-3 px-4 py-5 border-b border-white/10 flex-shrink-0">
          <div className="sidebar-logo-chip flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 backdrop-blur shrink-0">
            <Shield className="h-5 w-5 text-white" />
          </div>
          {!collapsed && (
            <div className="flex-1 min-w-0 overflow-hidden">
            <p className="sidebar-title text-sm font-bold text-white tracking-wide truncate">ZENOVA</p>
            <p className="sidebar-sub text-xs text-brand-300 truncate">{t.directorate}</p>
            </div>
          )}
          {isMobile && (
            <button
              onClick={() => onToggleCollapse?.()}
              className="ml-auto p-2 rounded-lg text-white/70 hover:bg-white/10 hover:text-white transition-colors"
              aria-label={t.closeMenu}
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto space-y-1 px-3 py-4 flex flex-col" role="navigation" aria-label={t.mainNav}>
          {!collapsed && (
            <p className="sidebar-label mb-2 px-3 text-xs font-semibold uppercase tracking-widest text-brand-300">
              {t.management}
            </p>
          )}
          {items.map(({ labelKey, href, icon: Icon }) => {
            const label = t[labelKey]
            return (
            <Link
              key={href}
              href={href}
              onMouseEnter={() => handleItemHover(href, true)}
              onMouseLeave={() => handleItemHover(href, false)}
              className={`
                sidebar-nav-item
                ${isActive(href) ? "active" : "inactive"}
                ${collapsed ? "justify-center px-2" : ""}
              `}
              title={collapsed ? label : undefined}
              aria-label={label}
              aria-current={isActive(href) ? "page" : undefined}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {!collapsed && <span className="truncate">{label}</span>}
              {collapsed && tooltips[href] && (
                <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 z-50">
                  <div className="bg-slate-900 text-white text-sm px-3 py-1.5 rounded-lg shadow-lg whitespace-nowrap">
                    {label}
                  </div>
                </div>
              )}
            </Link>
            )
          })}

          {/* Bottom - Sign Out */}
          <div className="border-t border-white/10 mt-auto pt-4">
            <button
              onClick={onLogout}
              className={`
                sidebar-nav-item
                ${collapsed ? "justify-center px-2" : ""}
                sidebar-signout text-brand-200 hover:text-red-300 hover:bg-red-900/20
              `}
              title={collapsed ? t.signOut : undefined}
              aria-label={t.signOut}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              {!collapsed && <span>{t.signOut}</span>}
              {collapsed && tooltips["logout"] && (
                <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 z-50">
                  <div className="bg-slate-900 text-white text-sm px-3 py-1.5 rounded-lg shadow-lg whitespace-nowrap">
                    {t.signOut}
                  </div>
                </div>
              )}
            </button>
          </div>
        </nav>

        {/* Collapse Toggle */}
        {!isMobile && (
          <button
            onClick={onToggleCollapse}
            className="sidebar-collapse flex items-center justify-center mx-3 mb-4 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white/70 hover:text-white transition-colors"
            aria-label={collapsed ? t.expandSidebar : t.collapseSidebar}
            aria-expanded={!collapsed}
          >
            {collapsed ? <ChevronRight className="h-5 w-5" /> : <ChevronLeft className="h-5 w-5" />}
          </button>
        )}
      </aside>
    </>
  )
}
