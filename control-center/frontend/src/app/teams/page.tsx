"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Printer, Wallet, LifeBuoy, Cog, TrendingUp, Code2, Briefcase, ClipboardList, ArrowRight,
} from "lucide-react"
import { AppShell } from "@/app/components/AppShell"
import { LanguageSwitch } from "@/app/components/LanguageSwitch"
import { getStoredToken, fetchTeamMe } from "@/app/hooks/useAuth"
import { pick, useLang } from "@/lib/i18n"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001/api/v1"

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  printing: Printer,
  finance: Wallet,
  support: LifeBuoy,
  operations: Cog,
  sales: TrendingUp,
  developer: Code2,
  director: Briefcase,
  manager: ClipboardList,
}

const NAMES: Record<string, Record<string, string>> = {
  printing: { en: "Printing", am: "ህትመት", om: "Maxxansaa", ti: "ሕትመት" },
  finance: { en: "Finance", am: "ፋይናንስ", om: "Faayinaansii", ti: "ፋይናንስ" },
  support: { en: "Support", am: "ድጋፍ", om: "Deeggarsa", ti: "ደገፍ" },
  operations: { en: "Operations", am: "ክንውን", om: "Hojii", ti: "ስራሕ" },
  sales: { en: "Sales", am: "ሽያጭ", om: "Gurgurtaa", ti: "ሽያጥ" },
  developer: { en: "Developer", am: "ገንቢ", om: "Ijaaraa", ti: "ኣማራጺ" },
  director: { en: "Director", am: "ዳይሬክተር", om: "Daayirektara", ti: "ዳይሬክተር" },
  manager: { en: "Manager", am: "ማናጀር", om: "Bulchaa", ti: "ማናጀር" },
}

const PURPOSE: Record<string, Record<string, string>> = {
  printing: {
    en: "Print queue, batches by school, card previews and reprints",
    am: "የህትመት ወረፋ፣ በትምህርት ቤት የተደራጁ ባቾች፣ የካርድ ቅድመ-እይታና እንደገና ማተም",
    om: "Tartiiba maxxansaa, baachii mana barnootaan, dursee ilaalcha kaardii fi irra deebi'ii maxxansuu",
    ti: "ሪጋ ሕትመት፣ ብቤት ትምህርቲ ዝተፈላለዩ ባችታት፣ ቅድመ-ትዕይንቲ ካርድን ደጊምካ ምሕታምን",
  },
  finance: {
    en: "Invoices, payments, outstanding balances and renewals",
    am: "ደረሰኞች፣ ክፍያዎች፣ ያልተከፈሉ ቀሪዎችና እድሳት",
    om: "Nagaawwan, kaffaltiiwwan, hafuura kaffalamne fi haaromsa",
    ti: "ተሓሳስባታት፣ ክፍልታት፣ ዘይተኸፍለ ቀሪን ምሕዳስን",
  },
  support: {
    en: "Support tickets, notes and the schools you serve",
    am: "የድጋፍ ትኬቶች፣ ማስታወሻዎችና የሚያገለግሉዋቸው ትምህርት ቤቶች",
    om: "Tikeetii deeggarsaa, yaadannoo fi manneen barnootaa ati tajaajilu",
    ti: "ቲኬት ደገፍ፣ መዝገብን ትምህርት ቤታት ትገልግሎምን",
  },
  operations: {
    en: "Fleet health, heartbeats and incidents",
    am: "የፍሊት ጤና፣ ልብ ትርታዎችና ክስተቶች",
    om: "Fayyaa fleet, lubbuu dhahaa fi mudaa",
    ti: "ጥዕና ፍሊት፣ ህቦብ ትርትዓትን ኩነታትን",
  },
  sales: {
    en: "Leads, pipeline stages and licence requests",
    am: "ሊዶች፣ የሽያጭ ደረጃዎችና የፍቃድ ጥያቄዎች",
    om: "Leediiwwan, sadarkaa gurgurtaa fi gaaffii eeyyamaa",
    ti: "ሊዳት፣ ደረጃታት ሽያጥን ሕቶታት ፍቓድን",
  },
  developer: {
    en: "Read-only field health: versions and degraded schools",
    am: "ተነባቢ ብቻ የመስክ ጤና፦ ስሪቶችና የተበላሹ ትምህርት ቤቶች",
    om: "Dubbisaa qofa: fayyaa dirree, fooyya'insa fi manneen barnootaa rakkanne",
    ti: "ንባብ ጥራይ፦ ጥዕና መስክ፣ ስሪታትን ዝበላሹ ቤታት ትምህርቲን",
  },
  director: {
    en: "Read-only executive overview across all schools (no writes, no keys)",
    am: "በሁሉም ትምህርት ቤቶች ላይ ተነባቢ ብቻ የአስፈጻሚ አጠቃላይ እይታ (ጽሑፍ የለም፣ ቁልፍ የለም)",
    om: "Ilaalcha waliigalaa hoji-gamaa dubbisa qofa (barreeffama hin qabu, furtuu hin qabu)",
    ti: "ብኩሎም ቤታት ትምህርቲ ንባብ ጥራይ ናይ ኣስፈጻሚ ጠቕላላ ትዕይንቲ (ጽሕፈት የለን፣ ቁልፊ የለን)",
  },
  manager: {
    en: "Approvals queue, work assignment and team workload (audited)",
    am: "የፍቃድ ጥያቄዎች ወረፋ፣ የሥራ ማከፋፈልና የቡድን የሥራ ጫና (በኦዲት)",
    om: "Tartiiba eeyyamaa, ramaddii hojii fi ba'aa hojjettootaa (odiitiin)",
    ti: "ሪጋ ሕቶታት ፍቓድ፣ ምክፋፋል ስራሕን ጾር ስራሕ ጉጅለን (ብኦዲት)",
  },
}

const NUMBER_LABELS: Record<string, Record<string, string>> = {
  queued: { en: "Queued", am: "በወረፋ", om: "Tartiiba irra", ti: "ኣብ ሪጋ" },
  printing: { en: "Printing", am: "በህትመት ላይ", om: "Maxxansaa jira", ti: "ይሕተም ኣሎ" },
  done: { en: "Done", am: "ተጠናቅቋል", om: "Xumurameera", ti: "ተወዲኡ" },
  billed: { en: "Billed", am: "የተጠየቀ", om: "Gaafatame", ti: "ተሓቲቱ" },
  collected: { en: "Collected", am: "የተሰበሰበ", om: "Sassaabame", ti: "ተኣኪቡ" },
  outstanding: { en: "Outstanding", am: "ቀሪ", om: "Hafee", ti: "ቀሪ" },
  open_tickets: { en: "Open tickets", am: "ክፍት ትኬቶች", om: "Tikeetii banaa", ti: "ክፉት ቲኬት" },
  in_progress: { en: "In progress", am: "በሂደት ላይ", om: "Adeemsa irra", ti: "ኣብ ምስራሕ" },
  resolved: { en: "Resolved", am: "ተፈትቷል", om: "Hiikameera", ti: "ተፈቲሑ" },
  open_incidents: { en: "Open incidents", am: "ክፍት ክስተቶች", om: "Mudaa banaa", ti: "ክፉት ኩነታት" },
  investigating: { en: "Investigating", am: "በመመርመር ላይ", om: "Qorannoo irra", ti: "ኣብ መርመራ" },
  heartbeats: { en: "Heartbeats", am: "ልብ ትርታዎች", om: "Lubbuu dhahaa", ti: "ህቦብ ትርትዓት" },
  leads: { en: "Leads", am: "ሊዶች", om: "Leediiwwan", ti: "ሊዳት" },
  trials: { en: "Trials", am: "የሙከራ", om: "Yaalii", ti: "ፈተነ" },
  paid: { en: "Paid", am: "የከፈሉ", om: "Kaffalan", ti: "ዝኸፈሉ" },
  degraded_schools: { en: "Degraded schools", am: "የተበላሹ ትምህርት ቤቶች", om: "Manneen barnootaa rakkanne", ti: "ዝበላሹ ቤታት ትምህርቲ" },
  versions_in_field: { en: "Versions in field", am: "በመስክ ያሉ ስሪቶች", om: "Fooyya'insa dirree irraa", ti: "ስሪታት ኣብ መስክ" },
  schools: { en: "Schools", am: "ትምህርት ቤቶች", om: "Manneen barnootaa", ti: "ቤታት ትምህርቲ" },
  active_schools: { en: "Active schools", am: "ንቁ ትምህርት ቤቶች", om: "Manneen barnootaa hojiirra", ti: "ንጡፋት ቤታት ትምህርቲ" },
  active_licenses: { en: "Active licenses", am: "ንቁ ፍቃዶች", om: "Eeyyama hojiirra", ti: "ንጡፋት ፍቓዳት" },
  expiring_30_days: { en: "Expiring in 30 days", am: "በ30 ቀናት የሚያልቁ", om: "Guyyaa 30 keessatti xumuraman", ti: "ኣብ 30 መዓልቲ ዝውዳኡ" },
  pending_requests: { en: "Pending requests", am: "በመጠባበቅ ላይ ያሉ ጥያቄዎች", om: "Gaaffiiwwan eeggachaa jiran", ti: "ሕቶታት ኣብ ትጽቢት" },
  queued_print_jobs: { en: "Queued print jobs", am: "በወረፋ ያሉ የህትመት ሥራዎች", om: "Hojiiwwan maxxansaa tartiiba irra", ti: "ኣብ ሪጋ ዘለዉ ስራሓት ሕትመት" },
}

const COPY = {
  en: {
    title: "Teams", subtitle: "Every ZENOVA team portal in one place",
    purpose: "What this team does", open: "Open", loading: "Loading…", retry: "Try again",
    unreachable: "Cannot reach the Control Center server.", noData: "No data recorded yet",
    badge: "Waiting", manage: "Team accounts",
  },
  am: {
    title: "ቡድኖች", subtitle: "ሁሉም የZENOVA የቡድን ፖርታሎች በአንድ ቦታ",
    purpose: "ይህ ቡድን ምን ያደርጋል", open: "ክፈት", loading: "በመጫን ላይ…", retry: "እንደገና ሞክር",
    unreachable: "የቁጥጥር ማዕከል አገልጋዩ ላይደረስበት አይቻልም።", noData: "እስካሁን ውሂብ የለም",
    badge: "በመጠባበቅ", manage: "የቡድን መለያዎች",
  },
  om: {
    title: "Gareewwan", subtitle: "Portaaliiwwan garee ZENOVA hunda bakka tokkotti",
    purpose: "Gareen kun maal hojjeta", open: "Bani", loading: "Fe'aa jira…", retry: "Irra deebi'ii yaali",
    unreachable: "Seervara giddu-gala to'annoo hin dhaqqabamu.", noData: "Ammaaf deetaan hin jiru",
    badge: "Eeggachaa", manage: "Herrega gareewwan",
  },
  ti: {
    title: "ጉጅለታት", subtitle: "ኩሎም ፖርታላት ጉጅለ ZENOVA ኣብ ሓደ ቦታ",
    purpose: "እዚ ጉጅለ እንታይ ይገብር", open: "ክፈት", loading: "ይጽዕን ኣሎ…", retry: "ደጊምካ ፈትን",
    unreachable: "ናብ ኣገልጋሊ ማእከል ቁጽጽር ምብጻሕ ኣይከኣልን።", noData: "ክሳብ ሕጂ ዳታ የለን",
    badge: "ትጽቢት", manage: "ናይ ጉጅለ ሕሳባት",
  },
}

interface TeamCard {
  key: string
  title: string
  numbers: Record<string, number>
  badge: number
}

function labelFor(table: Record<string, Record<string, string>>, key: string, lang: string): string {
  return table[key]?.[lang] ?? table[key]?.en ?? key
}

function formatNumber(value: number, lang: string): string {
  try {
    return new Intl.NumberFormat(lang === "en" ? "en-US" : "en-US", { maximumFractionDigits: 2 }).format(value)
  } catch {
    return String(value)
  }
}

export default function TeamsHubPage() {
  const router = useRouter()
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [cards, setCards] = useState<TeamCard[] | null>(null)
  const [error, setError] = useState("")

  const load = async () => {
    const token = getStoredToken()
    if (!token) {
      router.replace("/")
      return
    }
    setError("")
    try {
      const me = await fetchTeamMe(token)
      if (me && !me.is_owner && me.team && me.team !== "owner") {
        router.replace(`/team/${me.team}`)
        return
      }
      const res = await fetch(`${API}/team/overview`, { headers: { Authorization: `Bearer ${token}` } })
      if (res.status === 403) {
        setError(t.unreachable)
        return
      }
      if (!res.ok) {
        setError(t.unreachable)
        return
      }
      const body = await res.json()
      setCards(body.teams || [])
    } catch {
      setError(t.unreachable)
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <AppShell title={t.title} subtitle={t.subtitle} action={<LanguageSwitch />}>
      {error && (
        <div role="alert" className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-body-sm text-red-700 dark:border-red-800 dark:bg-red-900/20">
          {error}
          <button type="button" className="ml-3 underline" onClick={() => void load()}>{t.retry}</button>
        </div>
      )}

      {!cards && !error && (
        <p className="text-body-sm text-slate-500 dark:text-slate-400">{t.loading}</p>
      )}

      {cards && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map((card) => {
            const Icon = ICONS[card.key] || Cog
            const numbers = Object.entries(card.numbers || {}).slice(0, 3)
            return (
              <div key={card.key} className="card flex flex-col p-5" data-team={card.key}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-900/30 dark:text-brand-300">
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-h4 truncate">{labelFor(NAMES, card.key, lang)}</h2>
                      <p className="text-caption text-slate-500 dark:text-slate-400">
                        {t.purpose}
                      </p>
                    </div>
                  </div>
                  {card.badge > 0 && (
                    <span
                      className="badge badge-warning shrink-0"
                      title={`${t.badge}: ${card.badge}`}
                    >
                      {card.badge > 99 ? "99+" : card.badge}
                    </span>
                  )}
                </div>

                <p className="mt-2 text-body-sm text-slate-600 dark:text-slate-300">
                  {labelFor(PURPOSE, card.key, lang)}
                </p>

                <dl className="mt-4 grid grid-cols-3 gap-2">
                  {numbers.length === 0 ? (
                    <p className="col-span-3 text-caption text-slate-400">{t.noData}</p>
                  ) : (
                    numbers.map(([key, value]) => (
                      <div key={key} className="rounded-lg border border-slate-200 p-2 dark:border-slate-700">
                        <dt className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400 truncate">
                          {labelFor(NUMBER_LABELS, key, lang)}
                        </dt>
                        <dd className="mt-0.5 text-body font-semibold text-slate-900 dark:text-white">
                          {formatNumber(value, lang)}
                        </dd>
                      </div>
                    ))
                  )}
                </dl>

                <Link
                  href={`/team/${card.key}`}
                  className="btn btn-primary mt-4 w-full justify-center"
                >
                  {t.open}
                  <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            )
          })}
        </div>
      )}

      <p className="mt-8 text-body-sm">
        <Link href="/team/staff" className="underline text-brand-600 dark:text-brand-400">
          {t.manage}
        </Link>
      </p>
    </AppShell>
  )
}
