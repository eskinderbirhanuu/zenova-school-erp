"use client"

import { Bell, User, LogOut, Menu, ChevronDown, Moon, Sun, Settings } from "lucide-react"
import { useState, useRef, useEffect } from "react"
import { THEMES, useTheme } from "../hooks/useTheme"
import { LanguageSwitch } from "./LanguageSwitch"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    notifications: "Notifications",
    none: "No notifications yet",
    toggleMenu: "Toggle menu",
    switchTheme: "Switch to {name} theme",
    userMenu: "User menu",
    admin: "Admin",
    administrator: "Administrator",
    profile: "Profile",
    settings: "Settings",
    signOut: "Sign Out",
  },
  am: {
    notifications: "ማሳወቂያዎች",
    none: "እስካሁን ማሳወቂያ የለም",
    toggleMenu: "ምናሌ ቀያይር",
    switchTheme: "ወደ {name} ገጽታ ቀይር",
    userMenu: "የተጠቃሚ ምናሌ",
    admin: "አስተዳዳሪ",
    administrator: "አስተዳዳሪ",
    profile: "መገለጫ",
    settings: "ቅንብሮች",
    signOut: "ውጣ",
  },
  om: {
    notifications: "Beeksisawwan",
    none: "Beeksisni ammaaf hin jiru",
    toggleMenu: "Menu jijjiiri",
    switchTheme: "Gara bifa {name} jijjiiri",
    userMenu: "Menu fayyadamaa",
    admin: "Bulchaa",
    administrator: "Bulchaa",
    profile: "Muldhata",
    settings: "Qindeeffannoo",
    signOut: "Ba'i",
  },
  ti: {
    notifications: "ምልክታት",
    none: "ክሳብ ሕጂ ምልክት የለን",
    toggleMenu: "ምናሌ ቀይር",
    switchTheme: "ናብ ቅርጺ {name} ቀይር",
    userMenu: "ምናሌ ተጠቃሚ",
    admin: "ኣመሓዳሪ",
    administrator: "ኣመሓዳሪ",
    profile: "መግለጺ",
    settings: "ቅንብራት",
    signOut: "ውጻእ",
  },
}

interface TopBarProps {
  title: string
  subtitle?: string
  action?: React.ReactNode
  onMenuClick?: () => void
  onLogout?: () => void
}

export function TopBar({ title, subtitle, action, onMenuClick, onLogout }: TopBarProps) {
  const [showUserMenu, setShowUserMenu] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const userMenuRef = useRef<HTMLDivElement>(null)
  const notificationsRef = useRef<HTMLDivElement>(null)
  const { theme, toggleMode } = useTheme()
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const currentTheme = THEMES.find((t) => t.id === theme) ?? THEMES[0]
  const siblingTheme = THEMES.find((t) => t.id === currentTheme.sibling) ?? THEMES[0]

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setShowUserMenu(false)
      }
      if (notificationsRef.current && !notificationsRef.current.contains(event.target as Node)) {
        setShowNotifications(false)
      }
    }

    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  return (
    <header className="topbar flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4 dark:border-slate-700 dark:bg-slate-800 sticky top-0 z-30">
      <div className="flex items-center gap-4">
        <button
          onClick={onMenuClick}
          className="md:hidden p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          aria-label={t.toggleMenu}
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <h1 className="text-h3 truncate">{title}</h1>
          {subtitle && (
            <p className="mt-0.5 text-body-sm text-slate-500 dark:text-slate-400 truncate">{subtitle}</p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3">
        {action}
        <LanguageSwitch className="hidden sm:inline-flex" />

        <div className="flex items-center gap-2">
          {/* Notifications */}
          <div className="relative" ref={notificationsRef}>
            <button
              onClick={() => { setShowNotifications(!showNotifications); setShowUserMenu(false) }}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 transition-colors"
              aria-label={t.notifications}
              aria-expanded={showNotifications}
            >
              <Bell className="h-5 w-5" />
            </button>
            {showNotifications && (
              <div className="absolute right-0 top-full mt-2 w-80 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xl animate-slide-in-down">
                <div className="p-4 border-b border-slate-200 dark:border-slate-700">
                  <h3 className="font-semibold text-slate-900 dark:text-white">{t.notifications}</h3>
                </div>
                <div className="max-h-80 overflow-y-auto">
                  <div className="p-4 text-center text-slate-500 dark:text-slate-400">
                    {t.none}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Theme Toggle */}
          <button
            onClick={toggleMode}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 transition-colors"
            aria-label={t.switchTheme.replace("{name}", siblingTheme.name)}
            title={t.switchTheme.replace("{name}", siblingTheme.name)}
          >
            <Sun className="h-5 w-5 dark:hidden" />
            <Moon className="hidden h-5 w-5 dark:block" />
          </button>

          {/* User Menu */}
          <div className="relative" ref={userMenuRef}>
            <button
              onClick={() => { setShowUserMenu(!showUserMenu); setShowNotifications(false) }}
              className="flex items-center gap-2 p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label={t.userMenu}
              aria-expanded={showUserMenu}
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 dark:bg-brand-900/30">
                <span className="text-sm font-medium text-brand-700 dark:text-brand-300">AD</span>
              </div>
              <span className="hidden sm:block text-sm font-medium text-slate-700 dark:text-slate-300">{t.admin}</span>
              <ChevronDown className="h-4 w-4 text-slate-400" />
            </button>
            {showUserMenu && (
              <div className="absolute right-0 top-full mt-2 w-48 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xl animate-scale-in">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700">
                  <p className="font-medium text-slate-900 dark:text-white">{t.administrator}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">admin@zenova.app</p>
                </div>
                <button className="w-full px-4 py-2.5 text-left text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-2">
                  <User className="h-4 w-4" />
                  {t.profile}
                </button>
                <button className="w-full px-4 py-2.5 text-left text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-2">
                  <Settings className="h-4 w-4" />
                  {t.settings}
                </button>
                <hr className="border-slate-200 dark:border-slate-700" />
                <button
                  onClick={() => { setShowUserMenu(false); onLogout?.() }}
                  className="w-full px-4 py-2.5 text-left text-sm text-error-600 hover:bg-error-50 dark:hover:bg-error-900/20 flex items-center gap-2"
                >
                  <LogOut className="h-4 w-4" />
                  {t.signOut}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}