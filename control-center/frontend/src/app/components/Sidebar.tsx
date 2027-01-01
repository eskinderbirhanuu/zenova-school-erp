"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import {
  LayoutDashboard, Building2, Key, Activity, Package, Handshake, Settings,
  ChevronLeft, ChevronRight, X, LogOut, Users, LayoutGrid,
  Printer, Wallet, LifeBuoy, Cog, TrendingUp, Code2, Briefcase, ClipboardList,
} from "lucide-react"
import { usePathname } from "next/navigation"
import { useMediaQuery } from "@/app/hooks/useMediaQuery"
import { getStoredToken, fetchTeamMe, type TeamMe } from "@/app/hooks/useAuth"
import { BuildStamp } from "./BuildStamp"
import { pick, useLang } from "@/lib/i18n"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001/api/v1"

export const TEAM_KEYS = [
  "printing", "finance", "support", "operations", "sales", "developer", "director", "manager",
] as const
export type TeamKey = (typeof TEAM_KEYS)[number]

const TEAM_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  printing: Printer,
  finance: Wallet,
  support: LifeBuoy,
  operations: Cog,
  sales: TrendingUp,
  developer: Code2,
  director: Briefcase,
  manager: ClipboardList,
}

/** Shared owner pages a team member may still open (least privilege). */
const SHARED_FOR_TEAM: Record<string, string[]> = {
  support: ["/licenses"],
  sales: ["/licenses"],
  operations: ["/monitoring"],
}

const COPY = {
  en: {
    dashboard: "Dashboard", schools: "Schools", licenses: "Licenses", monitoring: "Monitoring",
    updates: "Updates", partners: "Partners", settings: "Settings", management: "Management",
    signOut: "Sign Out", directorate: "Directorate", employees: "Team accounts",
    mainNav: "Main navigation", closeMenu: "Close menu", expandSidebar: "Expand sidebar",
    collapseSidebar: "Collapse sidebar", teams: "Teams", teamsHub: "Teams hub",
    yourTeam: "Your team", shared: "Shared pages",
    printing: "Printing", finance: "Finance", support: "Support", operations: "Operations",
    sales: "Sales", developer: "Developer", director: "Director", manager: "Manager",
  },
  am: {
    dashboard: "ዳሽቦርድ", schools: "ትምህርት ቤቶች", licenses: "ፍቃዶች", monitoring: "ክትትል",
    updates: "ዝማኔዎች", partners: "አጋሮች", settings: "ቅንብሮች", management: "አስተዳደር",
    signOut: "ውጣ", directorate: "ዳይሬክቶሬት", employees: "የቡድን መለያዎች",
    mainNav: "ዋና ዳሰሳ", closeMenu: "ምናሌ ዝጋ", expandSidebar: "የጎን አሞሌ ማስፋት",
    collapseSidebar: "የጎን አሞሌ መጨፍለቅ", teams: "ቡድኖች", teamsHub: "የቡድኖች ማዕከል",
    yourTeam: "የእርስዎ ቡድን", shared: "የጋራ ገጾች",
    printing: "ህትመት", finance: "ፋይናንስ", support: "ድጋፍ", operations: "ክንውን",
    sales: "ሽያጭ", developer: "ገንቢ", director: "ዳይሬክተር", manager: "ማናጀር",
  },
  om: {
    dashboard: "Daashboordii", schools: "Manneen Barnootaa", licenses: "Eeyyama",
    monitoring: "Hordoffii", updates: "Haaromsa", partners: "Agaarroota", settings: "Qindaa'ina",
    management: "Bulchiinsa", signOut: "Ba'i", directorate: "Daayirektoreetii",
    employees: "Herrega gareewwan", mainNav: "Deemuu ijoo", closeMenu: "Menu cufi",
    expandSidebar: "Sidoo-kilaa babal'isi", collapseSidebar: "Sidoo-kilaa dhiphisi",
    teams: "Gareewwan", teamsHub: "Giddu-gala gareewwan", yourTeam: "Garee keessan",
    shared: "Fuulota waliigalaa",
    printing: "Maxxansaa", finance: "Faayinaansii", support: "Deeggarsa", operations: "Hojii",
    sales: "Gurgurtaa", developer: "Ijaaraa", director: "Daayirektara", manager: "Bulchaa",
  },
  ti: {
    dashboard: "ዳሽቦርድ", schools: "ትምህርት ቤታት", licenses: "ፍቓዳት", monitoring: "ክትትል",
    updates: "ዝማኔታት", partners: "ኣጋሮች", settings: "ቅንብራት", management: "ኣስተዳደር",
    signOut: "ውጻእ", directorate: "ዳይሬክቶሬት", employees: "ናይ ጉጅለ ሕሳባት",
    mainNav: "ቀንዲ መዳሰሲ", closeMenu: "ምናሌ ዕጸው", expandSidebar: "ጎናዊ ኣምዓለል ኣስፍሕ",
    collapseSidebar: "ጎናዊ ኣምዓለል ኣጽብብ", teams: "ጉጅለታት", teamsHub: "ማእከል ጉጅለታት",
    yourTeam: "ጉጅለኻ", shared: "ጋራው ገጻት",
    printing: "ሕትመት", finance: "ፋይናንስ", support: "ደገፍ", operations: "ስራሕ",
    sales: "ሽያጥ", developer: "ኣማራጺ", director: "ዳይሬክተር", manager: "ማናጀር",
  },
}

interface NavItem {
  labelKey: keyof (typeof COPY)["en"]
  href: string
  icon: React.ComponentType<{ className?: string }>
  badge?: number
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
  const [me, setMe] = useState<TeamMe | null>(null)
  const [badges, setBadges] = useState<Record<string, number>>({})

  // The menu is data-driven: /team/me says who I am, /team/overview carries the
  // live badge numbers. Both fail silently — the console still renders.
  useEffect(() => {
    const token = getStoredToken()
    if (!token) return
    let alive = true
    fetchTeamMe(token).then((profile) => {
      if (!alive || !profile) return
      setMe(profile)
      if (profile.is_owner) {
        fetch(`${API}/team/overview`, { headers: { Authorization: `Bearer ${token}` } })
          .then((res) => (res.ok ? res.json() : null))
          .then((body) => {
            if (!alive || !body?.teams) return
            const next: Record<string, number> = {}
            for (const row of body.teams as Array<{ key: string; badge?: number }>) {
              if (row.badge) next[row.key] = Number(row.badge)
            }
            setBadges(next)
          })
          .catch(() => undefined)
      }
    })
    return () => {
      alive = false
    }
  }, [])

  const owner = me?.is_owner ?? isOwner
  const myTeam = me && !me.is_owner ? me.team : ""

  const ownerItems: NavItem[] = owner
    ? [...navigationItems, { labelKey: "employees", href: "/team/staff", icon: Users }]
    : []
  const sharedItems: NavItem[] = !owner && myTeam
    ? navigationItems.filter((item) => (SHARED_FOR_TEAM[myTeam] || []).includes(item.href))
    : []
  const teamItems: NavItem[] = owner
    ? [
        { labelKey: "teamsHub", href: "/teams", icon: LayoutGrid },
        ...TEAM_KEYS.map((key) => ({
          labelKey: key as keyof (typeof COPY)["en"],
          href: `/team/${key}`,
          icon: TEAM_ICONS[key],
          badge: badges[key],
        })),
      ]
    : myTeam
      ? [
          {
            // The member's "Your team" link goes to their own portal and carries
            // that team's name ("Finance"), not the generic "Teams hub" label.
            labelKey: ((TEAM_KEYS as readonly string[]).includes(myTeam) ? myTeam : "teamsHub") as keyof (typeof COPY)["en"],
            href: `/team/${myTeam}`,
            icon: TEAM_ICONS[myTeam] || LayoutGrid,
          },
        ]
      : []

  const sections: { label: string; items: NavItem[] }[] = owner
    ? [
        { label: t.management, items: ownerItems },
        { label: t.teams, items: teamItems },
      ].filter((s) => s.items.length > 0)
    : [
        { label: t.yourTeam, items: teamItems },
        { label: t.shared, items: sharedItems },
      ].filter((s) => s.items.length > 0)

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
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`)

  const renderItem = ({ labelKey, href, icon: Icon, badge }: NavItem) => {
    const label = t[labelKey] as string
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
        aria-label={badge ? `${label} (${badge})` : label}
        aria-current={isActive(href) ? "page" : undefined}
      >
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        {!collapsed && <span className="truncate flex-1">{label}</span>}
        {!collapsed && badge ? (
          <span className="ml-auto rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold text-white">
            {badge > 99 ? "99+" : badge}
          </span>
        ) : null}
        {collapsed && badge ? (
          <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-warning-400" aria-hidden="true" />
        ) : null}
        {collapsed && tooltips[href] && (
          <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 z-50">
            <div className="bg-slate-900 text-white text-sm px-3 py-1.5 rounded-lg shadow-lg whitespace-nowrap">
              {label}{badge ? ` (${badge})` : ""}
            </div>
          </div>
        )}
      </Link>
    )
  }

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
          <div className="sidebar-logo-chip flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 backdrop-blur shrink-0">
            <img src="/assets/branding/zenova-mark-dark.png" alt="ZENOVA" className="h-8 w-8 object-contain" />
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
          {sections.map((section) => (
            <div key={section.label} className="space-y-1">
              {!collapsed && (
                <p className="sidebar-label mb-2 px-3 pt-2 text-xs font-semibold uppercase tracking-widest text-brand-300">
                  {section.label}
                </p>
              )}
              {section.items.map(renderItem)}
            </div>
          ))}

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
            {!collapsed && (
              <BuildStamp className="mt-2 block px-3 text-brand-300/80" />
            )}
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
