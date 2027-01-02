"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import Link from "next/link"
import Image from "next/image"
import { usePathname, useRouter } from "next/navigation"
import {
  ChevronDown,
  LayoutGrid,
  LogOut,
  Menu,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
  X,
  type LucideIcon,
} from "lucide-react"
import { useT } from "@/lib/i18n"
import { signOut, useSession } from "@/lib/session"
import { useTheme, type ThemeMode } from "@/lib/theme"
import { OWNER_NAV, TEAMS, teamByKey } from "@/lib/team-registry"
import { api } from "@/lib/api"
import { LanguageSwitch } from "./LanguageSwitch"
import { LoginScreen } from "./LoginScreen"
import { Avatar, Badge, Button, Segmented, cx } from "./ui"

const BUILD_VERSION = process.env.NEXT_PUBLIC_CC_VERSION || "1.3.0"
const BUILD_SHA = process.env.NEXT_PUBLIC_GIT_SHA || ""

interface VersionInfo {
  version?: string
  git_sha?: string
  sha?: string
  build_time?: string
}

function useVersion(): { version: string; sha: string; outdated: boolean } {
  const [info, setInfo] = useState<VersionInfo | null>(null)
  useEffect(() => {
    let alive = true
    api<VersionInfo>("/version", { auth: false }).then((res) => {
      if (alive && res.ok && res.data) setInfo(res.data)
    })
    return () => {
      alive = false
    }
  }, [])
  const version = info?.version || BUILD_VERSION
  const sha = info?.git_sha || info?.sha || BUILD_SHA
  return { version, sha, outdated: !!info?.version && info.version !== BUILD_VERSION }
}

function NavLink({
  href,
  active,
  icon: Icon,
  label,
  onClick,
  badge,
}: {
  href: string
  active: boolean
  icon: LucideIcon
  label: string
  onClick?: () => void
  badge?: string
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cx(
        "flex items-center gap-2.5 rounded-control px-2.5 py-2 text-sm font-medium transition-colors",
        active ? "bg-brand-50 text-brand-800 dark:text-brand-200" : "text-muted hover:bg-panel2 hover:text-ink",
      )}
    >
      <Icon className={cx("h-4 w-4 shrink-0", active ? "text-brand-700 dark:text-brand-300" : "text-subtle")} aria-hidden />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {badge ? <span className="rounded-full bg-panel2 px-1.5 text-[10px] font-semibold text-subtle">{badge}</span> : null}
    </Link>
  )
}

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/"
  return pathname === href || pathname.startsWith(href + "/")
}

export function AppShell({ children }: { children: ReactNode }) {
  const t = useT()
  const pathname = usePathname()
  const router = useRouter()
  const session = useSession()
  const { version, sha, outdated } = useVersion()
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  if (!session.ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <div className="flex flex-col items-center gap-3 text-sm text-muted">
          <Image src="/assets/branding/zenova-mark.png" alt="" width={40} height={40} className="h-10 w-10" priority />
          <span>{t("common.loading")}</span>
        </div>
      </div>
    )
  }

  if (!session.token || !session.me) {
    // Signed out: the sign-in screen. If the server cannot be reached while a
    // token exists, keep the user on a clear error rather than a blank shell.
    return <LoginScreen offline={session.offline} />
  }

  const me = session.me
  const owner = me.is_owner
  const myTeam = teamByKey(me.team)
  const showTeams = owner
  const stamp = `v${version}${sha ? ` · ${sha.slice(0, 7)}` : ""}`

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-2.5 border-b border-line px-4">
        <Link href={owner ? "/" : `/team/${me.team}`} className="flex min-w-0 items-center gap-2.5">
          <Image src="/assets/branding/zenova-logo.png" alt="ZENOVA" width={132} height={32} className="h-8 w-auto dark:hidden" priority />
          <Image src="/assets/branding/zenova-logo-dark.png" alt="ZENOVA" width={132} height={32} className="hidden h-8 w-auto dark:block" priority />
        </Link>
        <span className="ml-auto hidden rounded bg-gold-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-gold-700 sm:inline">CC</span>
      </div>

      <nav aria-label={t("nav.mainNav")} className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {owner ? (
          <>
            <div>
              <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-subtle">{t("nav.management")}</p>
              <div className="space-y-0.5">
                {OWNER_NAV.map((item) => (
                  <NavLink key={item.href} href={item.href} active={isActive(pathname, item.href)} icon={item.icon} label={t(item.labelKey)} />
                ))}
              </div>
            </div>
            <div>
              <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-subtle">{t("nav.teams")}</p>
              <div className="space-y-0.5">
                <NavLink href="/teams" active={isActive(pathname, "/teams")} icon={LayoutGrid} label={t("nav.teamsHub")} badge={String(TEAMS.length)} />
                {TEAMS.map((team) => (
                  <NavLink
                    key={team.key}
                    href={`/team/${team.key}`}
                    active={pathname === `/team/${team.key}` || pathname.startsWith(`/team/${team.key}/`)}
                    icon={team.icon}
                    label={t(team.nameKey)}
                  />
                ))}
              </div>
            </div>
          </>
        ) : (
          <div>
            <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-subtle">{t("nav.yourTeam")}</p>
            <NavLink
              href={`/team/${me.team}`}
              active={pathname === `/team/${me.team}` || pathname.startsWith(`/team/${me.team}/`)}
              icon={myTeam?.icon ?? LayoutGrid}
              label={myTeam ? t(myTeam.nameKey) : me.team_title || me.team}
            />
          </div>
        )}
      </nav>

      <div className="border-t border-line px-4 py-3">
        <p className="tabular text-[11px] text-subtle">
          {t("common.build")} {stamp}
        </p>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-canvas">
      {outdated ? (
        <div className="no-print flex items-center justify-center gap-3 bg-brand-900 px-4 py-2 text-center text-xs text-white">
          <span>{t("common.reloadNew")}</span>
          <button type="button" onClick={() => window.location.reload()} className="rounded bg-white/15 px-2 py-0.5 font-semibold hover:bg-white/25">
            {t("common.reload")}
          </button>
        </div>
      ) : null}

      {/* Desktop sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-line bg-panel lg:block">{sidebar}</aside>

      {/* Mobile sidebar */}
      {mobileOpen ? (
        <div className="no-print fixed inset-0 z-50 lg:hidden" role="presentation">
          <div className="absolute inset-0 animate-fade-in bg-brand-950/50" onClick={() => setMobileOpen(false)} aria-hidden />
          <div className="relative z-10 h-full w-72 max-w-[85vw] animate-slide-up border-r border-line bg-panel">
            <button type="button" onClick={() => setMobileOpen(false)} aria-label={t("common.closeMenu")} className="absolute right-3 top-4 rounded-control p-1.5 text-muted hover:bg-panel2">
              <X className="h-5 w-5" aria-hidden />
            </button>
            {sidebar}
          </div>
        </div>
      ) : null}

      <div className="lg:pl-64">
        <Header onMenu={() => setMobileOpen(true)} version={version} />
        <main className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  )
}

function Header({ onMenu, version }: { onMenu: () => void; version: string }) {
  const t = useT()
  const router = useRouter()
  const { me } = useSession()
  const theme = useTheme()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const onDoc = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false)
    }
    document.addEventListener("mousedown", onDoc)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onDoc)
      document.removeEventListener("keydown", onKey)
    }
  }, [menuOpen])

  if (!me) return null
  const owner = me.is_owner
  const myTeam = teamByKey(me.team)
  const capText = owner ? t("cap.owner") : myTeam ? t(myTeam.capKey) : ""
  const displayName = me.full_name || me.email
  const ThemeIcon = theme.mode === "light" ? Sun : theme.mode === "dark" ? Moon : Monitor

  const cycleTheme = () => {
    const order: ThemeMode[] = ["light", "dark", "system"]
    theme.setMode(order[(order.indexOf(theme.mode) + 1) % order.length])
  }

  return (
    <header className="no-print sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-line bg-panel/90 px-4 backdrop-blur sm:px-6 lg:px-8">
      <button type="button" onClick={onMenu} aria-label={t("nav.openMenu")} className="rounded-control p-2 text-muted hover:bg-panel2 lg:hidden">
        <Menu className="h-5 w-5" aria-hidden />
      </button>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink">
          {owner ? t("app.name") : myTeam ? t(myTeam.nameKey) : me.team_title || me.team}
        </p>
        <p className="hidden truncate text-xs text-subtle sm:block">{owner ? t("app.tagline") : t(myTeam?.descKey || "app.tagline")}</p>
      </div>

      <div className="hidden sm:block">
        <LanguageSwitch compact />
      </div>

      <button
        type="button"
        onClick={cycleTheme}
        aria-label={`${t("common.theme")}: ${theme.mode}`}
        title={`${t("common.theme")}: ${theme.mode}`}
        className="rounded-control p-2 text-muted hover:bg-panel2 hover:text-ink"
      >
        <ThemeIcon className="h-4 w-4" aria-hidden />
      </button>

      <div className="relative" ref={menuRef}>
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label={t("nav.profileMenu")}
          className="flex items-center gap-2 rounded-control p-1 pr-1.5 hover:bg-panel2"
        >
          <Avatar name={displayName} className="h-8 w-8" />
          <ChevronDown className="h-4 w-4 text-subtle" aria-hidden />
        </button>

        {menuOpen ? (
          <div role="menu" className="absolute right-0 top-full z-40 mt-2 w-[320px] max-w-[calc(100vw-2rem)] animate-slide-up overflow-hidden rounded-card border border-line bg-panel shadow-pop">
            <div className="border-b border-line px-4 py-3.5">
              <div className="flex items-center gap-3">
                <Avatar name={displayName} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{displayName}</p>
                  <p className="truncate text-xs text-muted">{me.email}</p>
                </div>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <Badge tone={owner ? "gold" : "brand"}>{owner ? t("nav.owner") : myTeam ? t(myTeam.nameKey) : me.team_title || me.team}</Badge>
                {me.title ? <span className="text-xs text-subtle">{me.title}</span> : null}
              </div>
            </div>

            <div className="border-b border-line px-4 py-3.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-subtle">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> {t("common.whatICanDo")}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{capText}</p>
            </div>

            <div className="space-y-3 border-b border-line px-4 py-3.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-muted">{t("common.theme")}</span>
                <Segmented
                  ariaLabel={t("common.theme")}
                  value={theme.mode}
                  onChange={(v) => theme.setMode(v)}
                  options={[
                    { id: "light", label: t("common.light") },
                    { id: "dark", label: t("common.dark") },
                    { id: "system", label: t("common.system") },
                  ]}
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-muted">{t("set.accent")}</span>
                <div className="flex gap-1.5" role="radiogroup" aria-label={t("set.accent")}>
                  {(
                    [
                      { id: "navy", label: t("set.accentNavy"), color: "#2a4696" },
                      { id: "gold", label: t("set.accentGold"), color: "#c7880a" },
                      { id: "teal", label: t("set.accentTeal"), color: "#0e9384" },
                    ] as const
                  ).map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      role="radio"
                      aria-checked={theme.accent === a.id}
                      aria-label={a.label}
                      title={a.label}
                      onClick={() => theme.setAccent(a.id)}
                      className={cx("h-6 w-6 rounded-full ring-2 ring-offset-2 ring-offset-panel transition", theme.accent === a.id ? "ring-brand-500" : "ring-transparent hover:ring-line")}
                      style={{ background: a.color }}
                    />
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 sm:hidden">
                <span className="text-xs font-medium text-muted">{t("common.language")}</span>
                <LanguageSwitch compact />
              </div>
            </div>

            <div className="px-2 py-2">
              <p className="tabular px-2 pb-1 text-[11px] text-subtle">v{version}</p>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false)
                  signOut()
                  router.push("/")
                }}
                className="flex w-full items-center gap-2.5 rounded-control px-2.5 py-2 text-sm font-medium text-danger-700 hover:bg-danger-50"
              >
                <LogOut className="h-4 w-4" aria-hidden /> {t("common.signOut")}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </header>
  )
}

/** Small helper used by mobile-only views to show primary actions in a bar. */
export function PageActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>
}

export function RefreshButton({ onClick, loading }: { onClick: () => void; loading?: boolean }) {
  const t = useT()
  return (
    <Button variant="secondary" loading={loading} onClick={onClick}>
      {t("common.refresh")}
    </Button>
  )
}
