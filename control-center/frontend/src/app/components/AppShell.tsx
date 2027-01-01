"use client"

import { ReactNode, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Sidebar } from "./Sidebar"
import { TopBar } from "./Header"
import { fetchTeamMe, TeamMe, useAuth } from "@/app/hooks/useAuth"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: { loading: "Loading" },
  am: { loading: "በመጫን ላይ" },
  om: { loading: "Fe'aa jira" },
  ti: { loading: "ይጽዓን ኣሎ" },
}

/**
 * Authenticated application shell: sidebar + top bar + page content.
 * Toast context is provided at the root layout.
 * Pages wrapped in AppShell require a session — unauthenticated visitors
 * are redirected to the login screen at "/".
 */
export function AppShell({
  title,
  subtitle,
  action,
  children,
}: {
  title: string
  subtitle?: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <ShellChrome title={title} subtitle={subtitle} action={action}>
      {children}
    </ShellChrome>
  )
}

function ShellChrome({
  title,
  subtitle,
  action,
  children,
}: {
  title: string
  subtitle?: string
  action?: ReactNode
  children: ReactNode
}) {
  const { token, ready, logout } = useAuth()
  const router = useRouter()
  const [collapsed, setCollapsed] = useState(false)
  const [me, setMe] = useState<TeamMe | null>(null)
  const [checking, setChecking] = useState(true)
  const [lang] = useLang()
  const t = pick(COPY, lang)

  useEffect(() => {
    if (ready && !token) router.replace("/")
  }, [ready, token, router])

  // Team employees get their own team dashboard, not the owner console. The
  // server refuses owner endpoints for them either way (`require_owner`), so
  // this only chooses the right landing page.
  useEffect(() => {
    if (!ready) return
    if (!token) {
      setChecking(false)
      return
    }
    let alive = true
    setChecking(true)
    fetchTeamMe(token).then((profile) => {
      if (!alive) return
      if (profile && !profile.is_owner && profile.team && profile.team !== "owner") {
        router.replace(`/team/${profile.team}`)
        return
      }
      setMe(profile)
      setChecking(false)
    })
    return () => {
      alive = false
    }
  }, [ready, token, router])

  // Start with the navigation drawer closed on small screens (matches the
  // 768px breakpoint in Sidebar's useMediaQuery; deferred to an effect so
  // the SSR render is unchanged and hydration stays clean).
  useEffect(() => {
    if (window.matchMedia("(max-width: 768px)").matches) setCollapsed(true)
  }, [])

  const handleLogout = () => {
    logout()
    router.replace("/")
  }

  if (!ready) {
    return (
      <div className="shell-loader flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-900">
        <div className="animate-spin h-8 w-8 border-2 border-brand-600 border-t-transparent rounded-full" aria-label={t.loading} />
      </div>
    )
  }

  if (!token) return null

  if (checking) {
    return (
      <div className="shell-loader flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-900">
        <div className="animate-spin h-8 w-8 border-2 border-brand-600 border-t-transparent rounded-full" aria-label={t.loading} />
      </div>
    )
  }

  return (
    <div className="layout">
      <Sidebar onLogout={handleLogout} collapsed={collapsed} onToggleCollapse={() => setCollapsed(c => !collapsed)} isOwner={me?.is_owner ?? false} />
      <div className="layout-main">
        <TopBar title={title} subtitle={subtitle} action={action} onLogout={handleLogout} onMenuClick={() => setCollapsed(c => !c)} />
        <main className="mx-auto w-full max-w-7xl p-6">{children}</main>
      </div>
    </div>
  )
}
