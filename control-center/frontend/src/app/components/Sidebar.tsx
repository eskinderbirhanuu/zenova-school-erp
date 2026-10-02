import { useState, useEffect } from "react"
import {
  LayoutDashboard, Building2, Key, Activity, Package, Settings,
  ChevronLeft, ChevronRight, Shield, X
} from "lucide-react"
import { useMediaQuery } from "@/app/hooks/useMediaQuery"

type View = "dashboard" | "schools" | "licenses" | "monitoring" | "updates" | "settings"

interface SidebarProps {
  view: View
  setView: (view: View) => void
  onLogout: () => void
  collapsed?: boolean
  onToggleCollapse?: () => void
}

const navigationItems = [
  { id: "dashboard" as View, label: "Dashboard", icon: LayoutDashboard },
  { id: "schools" as View, label: "Schools", icon: Building2 },
  { id: "licenses" as View, label: "Licenses", icon: Key },
  { id: "monitoring" as View, label: "Monitoring", icon: Activity },
  { id: "updates" as View, label: "Updates", icon: Package },
  { id: "settings" as View, label: "Settings", icon: Settings },
] as const

export function Sidebar({ view, setView, onLogout, collapsed = false, onToggleCollapse }: SidebarProps) {
  const [tooltips, setTooltips] = useState<Record<string, boolean>>({})
  const isMobile = useMediaQuery("(max-width: 768px)")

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

  return (
    <>
      {isMobile && !collapsed && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm animate-fade-in lg:hidden"
          onClick={() => onToggleCollapse?.()}
          aria-hidden="true"
        />
      )}

      <aside
        className={`
          layout-sidebar
          bg-gradient-to-b from-indigo-900 via-indigo-800 to-indigo-900
          transition-all duration-200 ease-out
          ${collapsed ? "w-20" : "w-64"}
          ${isMobile ? (collapsed ? "translate-x-0" : "translate-x-0") : ""}
          ${isMobile && collapsed ? "translate-x-[-100%]" : ""}
        `}
        aria-label="Main navigation"
      >
        {/* Logo */}
        <div className="flex items-center gap-3 px-4 py-5 border-b border-white/10 flex-shrink-0">
          {!collapsed && (
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
              <Shield className="h-5 w-5 text-white" />
            </div>
          )}
          {!collapsed && (
            <div className="flex-1 min-w-0 overflow-hidden">
              <p className="text-sm font-bold text-white tracking-wide truncate">ZENOVA</p>
              <p className="text-xs text-indigo-300 truncate">Directorate</p>
            </div>
          )}
          {collapsed && (
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 backdrop-blur mx-auto">
              <Shield className="h-5 w-5 text-white" />
            </div>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto space-y-1 px-3 py-4" role="navigation" aria-label="Main navigation">
          {!collapsed && (
            <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-widest text-indigo-400">
              Management
            </p>
          )}
          {navigationItems.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setView(id)}
              onMouseEnter={() => handleItemHover(id, true)}
              onMouseLeave={() => handleItemHover(id, false)}
              className={`
                sidebar-nav-item
                ${view === id ? "active" : "inactive"}
                ${collapsed ? "justify-center px-2" : ""}
              `}
              title={collapsed ? label : undefined}
              aria-label={collapsed ? label : undefined}
              aria-current={view === id ? "page" : undefined}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {!collapsed && <span className="truncate">{label}</span>}
              {collapsed && tooltips[id] && (
                <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 z-50">
                  <div className="bg-slate-900 text-white text-sm px-3 py-1.5 rounded-lg shadow-lg whitespace-nowrap">
                    {label}
                  </div>
                </div>
              )}
            </button>
          ))}

          {/* Bottom - Sign Out */}
          <div className="border-t border-white/10 mt-auto pt-4">
            <button
              onClick={onLogout}
              className={`
                sidebar-nav-item
                ${collapsed ? "justify-center px-2" : ""}
                text-indigo-200 hover:text-red-300 hover:bg-red-900/20
              `}
              title={collapsed ? "Sign Out" : undefined}
              aria-label="Sign Out"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              {!collapsed && <span>Sign Out</span>}
              {collapsed && tooltips["logout"] && (
                <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 z-50">
                  <div className="bg-slate-900 text-white text-sm px-3 py-1.5 rounded-lg shadow-lg whitespace-nowrap">
                    Sign Out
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
            className="flex items-center justify-center mx-3 mb-4 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white/70 hover:text-white transition-colors"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
          >
            {collapsed ? <ChevronRight className="h-5 w-5" /> : <ChevronLeft className="h-5 w-5" />}
          </button>
        )}
      </aside>

      {/* Mobile overlay handled by CSS */}
    </>
  )
}