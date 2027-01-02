import {
  Activity,
  ClipboardList,
  Code2,
  Cpu,
  Eye,
  Handshake,
  HeartPulse,
  LayoutDashboard,
  Megaphone,
  Monitor,
  Printer,
  Rocket,
  Settings,
  ShieldCheck,
  TrendingUp,
  Users,
  Wallet,
  LifeBuoy,
  GraduationCap,
  BadgeCheck,
  GitBranch,
  type LucideIcon,
} from "lucide-react"

/**
 * The 13 workspaces, in the backend's TEAM_ORDER. Every label is an i18n key
 * (`team.<key>`), so the registry carries no English text of its own.
 */
export interface TeamDef {
  key: string
  nameKey: string
  descKey: string
  capKey: string
  icon: LucideIcon
  /** One live KPI shown on the Teams hub card: key inside `overview.kpis`. */
  kpiKey: string
  kpiLabelKey: string
  /** Accent hue for the card icon tile (tailwind classes). */
  tint: string
}

export const TEAMS: TeamDef[] = [
  {
    key: "printing",
    nameKey: "team.printing",
    descKey: "team.desc.printing",
    capKey: "cap.printing",
    icon: Printer,
    kpiKey: "queued",
    kpiLabelKey: "print.kpiQueued",
    tint: "bg-gold-100 text-gold-700",
  },
  {
    key: "finance",
    nameKey: "team.finance",
    descKey: "team.desc.finance",
    capKey: "cap.finance",
    icon: Wallet,
    kpiKey: "outstanding",
    kpiLabelKey: "fin.kpiOutstanding",
    tint: "bg-success-100 text-success-700",
  },
  {
    key: "support",
    nameKey: "team.support",
    descKey: "team.desc.support",
    capKey: "cap.support",
    icon: LifeBuoy,
    kpiKey: "open",
    kpiLabelKey: "sup.kpiOpen",
    tint: "bg-info-100 text-info-700",
  },
  {
    key: "operations",
    nameKey: "team.operations",
    descKey: "team.desc.operations",
    capKey: "cap.operations",
    icon: Activity,
    kpiKey: "open_incidents",
    kpiLabelKey: "ops.kpiOpenIncidents",
    tint: "bg-danger-100 text-danger-700",
  },
  {
    key: "sales",
    nameKey: "team.sales",
    descKey: "team.desc.sales",
    capKey: "cap.sales",
    icon: TrendingUp,
    kpiKey: "open_leads",
    kpiLabelKey: "sales.kpiOpen",
    tint: "bg-brand-100 text-brand-700",
  },
  {
    key: "developer",
    nameKey: "team.developer",
    descKey: "team.desc.developer",
    capKey: "cap.developer",
    icon: Code2,
    kpiKey: "releases",
    kpiLabelKey: "dev.kpiReleases",
    tint: "bg-brand-100 text-brand-700",
  },
  {
    key: "director",
    nameKey: "team.director",
    descKey: "team.desc.director",
    capKey: "cap.director",
    icon: Eye,
    kpiKey: "schools_active",
    kpiLabelKey: "dir.kpiSchoolsActive",
    tint: "bg-panel2 text-ink",
  },
  {
    key: "manager",
    nameKey: "team.manager",
    descKey: "team.desc.manager",
    capKey: "cap.manager",
    icon: ClipboardList,
    kpiKey: "open_tickets",
    kpiLabelKey: "mgr.kpiOpenTickets",
    tint: "bg-warning-100 text-warning-700",
  },
  {
    key: "implementation",
    nameKey: "team.implementation",
    descKey: "team.desc.implementation",
    capKey: "cap.implementation",
    icon: Rocket,
    kpiKey: "live",
    kpiLabelKey: "impl.kpiLive",
    tint: "bg-brand-100 text-brand-700",
  },
  {
    key: "customer-success",
    nameKey: "team.customer-success",
    descKey: "team.desc.customer-success",
    capKey: "cap.customer-success",
    icon: HeartPulse,
    kpiKey: "healthy",
    kpiLabelKey: "cs.kpiHealthy",
    tint: "bg-success-100 text-success-700",
  },
  {
    key: "security",
    nameKey: "team.security",
    descKey: "team.desc.security",
    capKey: "cap.security",
    icon: ShieldCheck,
    kpiKey: "without_mfa",
    kpiLabelKey: "sec.kpiWithoutMfa",
    tint: "bg-danger-100 text-danger-700",
  },
  {
    key: "marketing",
    nameKey: "team.marketing",
    descKey: "team.desc.marketing",
    capKey: "cap.marketing",
    icon: Megaphone,
    kpiKey: "leads",
    kpiLabelKey: "mkt.kpiLeads",
    tint: "bg-gold-100 text-gold-700",
  },
  {
    key: "hardware",
    nameKey: "team.hardware",
    descKey: "team.desc.hardware",
    capKey: "cap.hardware",
    icon: Cpu,
    kpiKey: "total",
    kpiLabelKey: "hw.kpiTotal",
    tint: "bg-panel2 text-ink",
  },
]

export const TEAM_KEYS = TEAMS.map((t) => t.key)

export function teamByKey(key: string | undefined | null): TeamDef | undefined {
  return TEAMS.find((t) => t.key === key)
}

/** Icon for a team, falling back to a neutral glyph. */
export function teamIcon(key: string): LucideIcon {
  return teamByKey(key)?.icon ?? ClipboardList
}

/** Owner navigation (the "Management" group) — member navigation is their own team. */
export const OWNER_NAV: { href: string; labelKey: string; icon: LucideIcon }[] = [
  { href: "/", labelKey: "nav.dashboard", icon: LayoutDashboard },
  { href: "/schools", labelKey: "nav.schools", icon: GraduationCap },
  { href: "/licenses", labelKey: "nav.licenses", icon: BadgeCheck },
  { href: "/monitoring", labelKey: "nav.monitoring", icon: Monitor },
  { href: "/updates", labelKey: "nav.releases", icon: GitBranch },
  { href: "/partners", labelKey: "nav.partners", icon: Handshake },
  { href: "/team-accounts", labelKey: "nav.teamAccounts", icon: Users },
  { href: "/settings", labelKey: "nav.settings", icon: Settings },
]
