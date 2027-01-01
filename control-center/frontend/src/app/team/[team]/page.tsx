"use client"

import { useCallback, useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { LanguageSwitch } from "@/app/components/LanguageSwitch"
import { pick, useLang } from "@/lib/i18n"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001/api/v1"
const TOKEN_KEY = "cc_token"

const TEAM_TITLES: Record<string, Record<string, string>> = {
  finance: { en: "Finance", am: "ፋይናንስ", om: "Faayinaansii", ti: "ፋይናንስ" },
  printing: { en: "Printing", am: "ህትመት", om: "Maxxansaa", ti: "ሕትመት" },
  support: { en: "Support", am: "ድጋፍ", om: "Deeggarsa", ti: "ደገፍ" },
  operations: { en: "Operations", am: "ክንውን", om: "Hojii", ti: "ስራሕ" },
  sales: { en: "Sales", am: "ሽያጭ", om: "Gurgurtaa", ti: "ሽያጥ" },
  developer: { en: "Developer", am: "ገንቢ", om: "Ijaaraa", ti: "ኣማራጺ" },
  director: { en: "Director", am: "ዳይሬክተር", om: "Daayirektara", ti: "ዳይሬክተር" },
  manager: { en: "Manager", am: "ማናጀር", om: "Bulchaa", ti: "ማናጀር" },
}

const COPY = {
  en: {
    unknownTeam: "Unknown team", portal: "{team} portal", loadingAccount: "Loading your account...",
    signOut: "Sign out", noAccess: "Your account does not have access to this team.",
    unreachable: "Cannot reach the Control Center server. Check your connection.",
    loading: "Loading…", noData: "No data recorded for this team yet.",
    manage: "Manage team accounts", allowed: "Allowed in this account",
  },
  am: {
    unknownTeam: "ያልታወቀ ቡድን", portal: "የ{team} ፖርታል", loadingAccount: "መለያዎን በመጫን ላይ...",
    signOut: "ውጣ", noAccess: "መለያዎ የዚህ ቡድን መዳረሻ የለውም።",
    unreachable: "የቁጥጥር ማዕከል አገልጋዩ ላይደረስበት አይቻልም። ግንኙነትዎን ያረጋግጡ።",
    loading: "በመጫን ላይ…", noData: "ለዚህ ቡድን እስካሁን ውሂብ አልተመዘገበም።",
    manage: "የቡድን መለያዎችን አስተዳድር", allowed: "በዚህ መለያ የተፈቀደ",
  },
  om: {
    unknownTeam: "Gareen hin beekamu", portal: "Portaalii {team}", loadingAccount: "Herrega keessan fe'aa jira...",
    signOut: "Ba'i", noAccess: "Herregni keessan garee kanaaf eeyyama hin qabu.",
    unreachable: "Seervara giddu-gala to'annoo hin dhaqqabamu. Walitti hidhamiinsa keessan ilaalaa.",
    loading: "Fe'aa jira…", noData: "Garee kanaaf ammaaf deetaan hin galmeeffamne.",
    manage: "Herrega gareewwan bulchi", allowed: "Herrega kana keessatti eeyyamame",
  },

  ti: {
    unknownTeam: "ዘይታወቀ ቡድን", portal: "ፖርታል {team}", loadingAccount: "ኣካውንትኩም ይጽዕን ኣሎ...",
    signOut: "ውጻእ", noAccess: "ኣካውንትኩም ናዚ ቡድን ክወስድ ፍቓድ የብሉን።",
    unreachable: "ናብ ኣገልጋሊ ማእከል ቁጥጥር ምብጻሕ ኣይከኣልን። ርክብኩም ኣረጋግጹ።",
    loading: "ይጽዕን…", noData: "ንዚ ቡድን ክሳብ ሕጂ ዝተመዝገበ ዳታ የለን።",
    manage: "ኣካውንትታት ቡድን ኣስተዳድሩ", allowed: "ኣብዚ ኣካውንት ዝተፈቕደ",
  },
}

interface TeamMe {
  email: string
  team: string
  team_title?: string
  full_name?: string
  title?: string
  is_owner: boolean
  permissions: string[]
}

type Summary = Record<string, unknown>

interface ActionField {
  name: string
  label: string
  type: "text" | "number" | "date" | "select"
  options?: string[]
  required?: boolean
}

interface ActionConfig {
  path: string
  fields: ActionField[]
  submit: string
}

/** Amharic / Oromo labels for the portal actions (en is the key itself). */
const ACTION_LABELS: Record<string, { am: string; om: string; ti?: string }> = {
  "Create invoice": { am: "ደረሰኝ ፍጠር", om: "Nagahee uumi" },
  "Queue print job": { am: "የህትመት ሥራ አስገባ", om: "Hojii maxxansaa galchi" },
  "Open ticket": { am: "ትኬት ክፈት", om: "Tikeetii bani" },
  "Add lead": { am: "ሊድ ጨምር", om: "Leedii dabali" },
  "Raise incident": { am: "ክስተት መዝግብ", om: "Mudaa galmeessi" },
  "School id": { am: "የትምህርት ቤት መታወቂያ", om: "Eenyummaa mana barnootaa" },
  "School id (optional)": { am: "የትምህርት ቤት መታወቂያ (አማራጭ)", om: "Eenyummaa mana barnootaa (filannoo)" },
  "Amount": { am: "መጠን", om: "Hamma" },
  "Due date": { am: "የመክፈያ ቀን", om: "Guyyaa kaffaltii" },
  "Item": { am: "ዕቃ", om: "Meeshaa" },
  "Quantity": { am: "ብዛት", om: "Baay'ina" },
  "Subject": { am: "ርዕስ", om: "Mata-duree" },
  "Details": { am: "ዝርዝር", om: "Bal'ina" },
  "Priority": { am: "ቅድሚያ", om: "Dursa" },
  "School name": { am: "የትምህርት ቤት ስም", om: "Maqaa mana barnootaa" },
  "Contact email": { am: "የኢሜይል አድራሻ", om: "Imeelii quunnamtii" },
  "Title": { am: "አርዕስት", om: "Mata-duree" },
  "Severity": { am: "ክብደት", om: "Cimina" },
  "Download invoices CSV": { am: "ደረሰኞችን CSV አውርድ", om: "Nagaawwan CSV buufadhu" },
  "Download batch CSV": { am: "የባች CSV አውርድ", om: "Batch CSV buufadhu" },
  "Saved": { am: "ተቀምጧል", om: "Olkaa'eera" },
  "Request failed": { am: "ጥያቄው አልተሳካም", om: "Gaaffiin hin milkoofne" },
  "Download failed": { am: "ማውረድ አልተሳካም", om: "Buusuun hin milkoofne" },
  "record payment": { am: "ክፍያ መዝግብ", om: "Kaffaltii galmeessi" },
  "start printing": { am: "ማተም ጀምር", om: "Maxxansuu jalqabi" },
  "mark done": { am: "ተጠናቅቋል", om: "Xumurameera" },
  "reprint": { am: "እንደገና አትም", om: "Irra deebi'ii maxxansi" },
  "in progress": { am: "በሂደት ላይ", om: "Adeemsa irra" },
  "resolved": { am: "ተፈትቷል", om: "Hiikameera" },
  "closed": { am: "ተዘግቷል", om: "Cufameera" },
  "investigating": { am: "በመመርመር ላይ", om: "Qorannoo irra" },
  "move to trial": { am: "ወደ ሙከራ አንቀሳቅስ", om: "Gara yaalii godhi" },
  "mark paid": { am: "ተከፍሏል ምልክት", om: "Kaffalameera jedhi" },
  "assign": { am: "ማከፋፈል", om: "Ramadi", ti: "ምክፋፋል" },
  "Assign to (staff email)": { am: "ለማን ይከፋፈል (የሰራተኛ ኢሜይል)", om: "Eenyuuf ramadama (imeelii hojjetaa)", ti: "ንመን ይክፈፍ (ኢመይል ሰራሕተኛ)" },
}

function label(lang: string, text: string): string {
  if (lang === "en") return text
  const entry = ACTION_LABELS[text]
  if (!entry) return text || text
  const table = entry as Record<string, string>
  return table[lang] ?? table.am ?? table.om ?? text
}

/** What each team can create from its own portal (real tables, real API). */
const ACTION_CONFIG: Record<string, ActionConfig> = {
  finance: {
    path: "/team/finance/invoices",
    submit: "Create invoice",
    fields: [
      { name: "customer_id", label: "School id", type: "number", required: true },
      { name: "amount", label: "Amount", type: "number", required: true },
      { name: "due_at", label: "Due date", type: "date", required: true },
    ],
  },
  printing: {
    path: "/team/printing/jobs",
    submit: "Queue print job",
    fields: [
      { name: "item", label: "Item", type: "text", required: true },
      { name: "quantity", label: "Quantity", type: "number", required: true },
      { name: "customer_id", label: "School id (optional)", type: "number" },
    ],
  },
  support: {
    path: "/team/support/tickets",
    submit: "Open ticket",
    fields: [
      { name: "subject", label: "Subject", type: "text", required: true },
      { name: "body", label: "Details", type: "text" },
      { name: "priority", label: "Priority", type: "select", options: ["low", "normal", "high"] },
    ],
  },
  sales: {
    path: "/team/sales/leads",
    submit: "Add lead",
    fields: [
      { name: "school_name", label: "School name", type: "text", required: true },
      { name: "contact_email", label: "Contact email", type: "text" },
    ],
  },
  operations: {
    path: "/team/operations/incidents",
    submit: "Raise incident",
    fields: [
      { name: "title", label: "Title", type: "text", required: true },
      { name: "severity", label: "Severity", type: "select", options: ["low", "medium", "high", "critical"] },
    ],
  },
}

/** Export links the team can download straight from the API. */
const EXPORT_PATHS: Record<string, { path: string; label: string }> = {
  finance: { path: "/team/finance/invoices/export", label: "Download invoices CSV" },
  printing: { path: "/team/printing/jobs/batch", label: "Download batch CSV" },
}

/** Team dashboard: only what that team's permission allows, honest empty states. */
export default function TeamHomePage() {
  const params = useParams<{ team: string }>()
  const router = useRouter()
  const team = String(params?.team || "").toLowerCase()
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const title = TEAM_TITLES[team]?.[lang] ?? TEAM_TITLES[team]?.en

  const [me, setMe] = useState<TeamMe | null>(null)
  const [summary, setSummary] = useState<Summary | null>(null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState<Record<string, string>>({})
  const [actionMessage, setActionMessage] = useState("")
  const [saving, setSaving] = useState(false)

  const actionConfig = ACTION_CONFIG[team]

  const submitAction = async () => {
    if (!actionConfig) return
    const payload: Record<string, unknown> = {}
    for (const field of actionConfig.fields) {
      const raw = (form[field.name] ?? "").trim()
      if (!raw) {
        if (field.required) {
          setActionMessage(`${field.label} is required`)
          return
        }
        continue
      }
      payload[field.name] = field.type === "number" ? Number(raw) : raw
    }
    const token = localStorage.getItem(TOKEN_KEY) || ""
    setSaving(true)
    setActionMessage("")
    try {
      const res = await fetch(`${API}${actionConfig.path}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        const text = await res.text()
        setActionMessage(text || "Request failed")
        return
      }
      setForm({})
      setActionMessage("Saved")
      await load()
    } catch {
      setActionMessage(t.unreachable)
    } finally {
      setSaving(false)
    }
  }

  const mutate = async (path: string, method: string, body?: unknown) => {
    const token = localStorage.getItem(TOKEN_KEY) || ""
    setActionMessage("")
    try {
      const res = await fetch(`${API}${path}`, {
        method,
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      if (!res.ok) {
        setActionMessage((await res.text()) || "Request failed")
        return
      }
      setActionMessage("Saved")
      await load()
    } catch {
      setActionMessage(t.unreachable)
    }
  }

  type RowAction = { label: string; run: () => void }

  const rowActions = (key: string, row: Record<string, unknown>): RowAction[] => {
    const id = typeof row.id === "number" ? row.id : null
    if (id === null) return []
    const status = String(row.status ?? "")
    if (team === "manager" && (key === "tickets" || key === "print_jobs")) {
      const path = key === "tickets"
        ? `/team/manager/tickets/${id}/assign`
        : `/team/manager/print-jobs/${id}/assign`
      return [{
        label: "assign",
        run: () => {
          const target = window.prompt(label(lang, "Assign to (staff email)"))
          if (target && target.trim()) void mutate(path, "PATCH", { assigned_to: target.trim() })
        },
      }]
    }
    if (team === "support" && key === "tickets") {
      const next = status === "open" ? "in_progress" : status === "in_progress" ? "resolved" : status === "resolved" ? "closed" : ""
      return next ? [{ label: next.replace("_", " "), run: () => mutate(`/team/support/tickets/${id}`, "PATCH", { status: next }) }] : []
    }
    if (team === "printing" && key === "queue") {
      return status === "queued"
        ? [{ label: "start printing", run: () => mutate(`/team/printing/jobs/${id}`, "PATCH", { status: "printing" }) }]
        : [{ label: "mark done", run: () => mutate(`/team/printing/jobs/${id}`, "PATCH", { status: "done" }) }]
    }
    if (team === "printing" && key === "done") {
      return [{ label: "reprint", run: () => mutate(`/team/printing/jobs/${id}/reprint`, "POST") }]
    }
    if (team === "operations" && key === "incidents") {
      const next = status === "open" ? "investigating" : status === "investigating" ? "resolved" : ""
      return next ? [{ label: next, run: () => mutate(`/team/operations/incidents/${id}`, "PATCH", { status: next }) }] : []
    }
    if (team === "sales" && key === "leads" && row.stage === "lead") {
      return [{ label: "move to trial", run: () => mutate(`/team/sales/leads/${id}`, "PATCH", { stage: "trial" }) }]
    }
    if (team === "sales" && key === "leads" && row.stage === "trial") {
      return [{ label: "mark paid", run: () => mutate(`/team/sales/leads/${id}`, "PATCH", { stage: "paid" }) }]
    }
    if (team === "finance" && (key === "invoices" || key === "overdue")) {
      const balance = Number(row.balance ?? 0)
      if (balance <= 0) return []
      return [{ label: "record payment", run: () => mutate(`/team/finance/invoices/${id}/payments`, "POST", { amount: balance }) }]
    }
    return []
  }

  const downloadExport = async () => {
    const exp = EXPORT_PATHS[team]
    if (!exp) return
    const token = localStorage.getItem(TOKEN_KEY) || ""
    const res = await fetch(`${API}${exp.path}`, { headers: { Authorization: `Bearer ${token}` } })
    if (!res.ok) {
      setActionMessage("Download failed")
      return
    }
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = exp.path.split("/").pop() + ".csv"
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const load = useCallback(async () => {
    const token = typeof window !== "undefined" ? localStorage.getItem(TOKEN_KEY) || "" : ""
    if (!token) {
      router.replace(`/team/${team}/login`)
      return
    }
    try {
      const headers = { Authorization: `Bearer ${token}` }
      const meRes = await fetch(`${API}/team/me`, { headers })
      if (meRes.status === 401) {
        router.replace(`/team/${team}/login`)
        return
      }
      const meBody = (await meRes.json()) as TeamMe
      setMe(meBody)

      const sumRes = await fetch(`${API}/team/${team}/summary`, { headers })
      if (sumRes.status === 403) {
        setError(t.noAccess)
        return
      }
      setSummary((await sumRes.json()) as Summary)
    } catch {
      setError(t.unreachable)
    } finally {
      setLoading(false)
    }
  }, [router, team, t])

  useEffect(() => {
    if (title) void load()
  }, [load, title])

  if (!title) {
    return (
      <main className="mx-auto max-w-3xl p-8">
        <h1 className="text-xl font-semibold">{t.unknownTeam}</h1>
      </main>
    )
  }

  // Top-level numbers and one level of nested number groups become stat cards.
  const counts: [string, number][] = summary
    ? Object.entries(summary).flatMap(([key, value]) => {
        if (typeof value === "number") return [[key, value] as [string, number]]
        if (value && typeof value === "object" && !Array.isArray(value)) {
          return Object.entries(value as Record<string, unknown>)
            .filter(([, inner]) => typeof inner === "number")
            .map(([innerKey, inner]) => [`${key} ${innerKey}`, inner as number] as [string, number])
        }
        return []
      })
    : []
  const lists = summary
    ? Object.entries(summary).filter(([, value]) => Array.isArray(value))
    : []

  return (
    <main className="mx-auto max-w-3xl p-8">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{t.portal.replace("{team}", title)}</h1>
          <p className="text-sm text-muted-foreground">
            {me
              ? `${me.full_name ? `${me.full_name}${me.title ? ` · ${me.title}` : ""} · ` : ""}${me.email} · ${me.team_title || me.team}`
              : t.loadingAccount}
          </p>
        </div>
        <div className="flex items-center gap-2">
        <LanguageSwitch />
        <button
          type="button"
          className="rounded-md border px-3 py-1.5 text-sm"
          onClick={() => {
            localStorage.removeItem(TOKEN_KEY)
            router.replace(`/team/${team}/login`)
          }}
        >
          {t.signOut}
        </button>
        </div>
      </header>

      {error && (
        <p role="alert" className="mt-6 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {loading && !error && <p className="mt-6 text-sm text-muted-foreground">{t.loading}</p>}

      {!loading && !error && summary && (
        <section className="mt-6 grid gap-4 sm:grid-cols-3">
          {counts.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.noData}</p>
          ) : (
            counts.map(([key, value]) => (
              <div key={key} className="rounded-lg border p-4">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">{key}</p>
                <p className="mt-1 text-2xl font-semibold">{String(value)}</p>
              </div>
            ))
          )}
        </section>
      )}

      {!loading && !error && summary && lists.length > 0 && (
        <section className="mt-8 space-y-6">
          {lists.map(([key, value]) => {
            const rows = (value as Array<Record<string, unknown>>).slice(0, 25)
            if (rows.length === 0) return null
            const columns = Object.keys(rows[0]).slice(0, 5)
            return (
              <div key={key}>
                <h2 className="text-sm font-semibold capitalize">{key.replace(/_/g, " ")}</h2>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        {columns.map((col) => (
                          <th key={col} className="py-1.5 pr-3 font-medium capitalize">
                            {col.replace(/_/g, " ")}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row, i) => {
                        const actions = rowActions(key, row)
                        return (
                          <tr key={i} className="border-b">
                            {columns.map((col) => (
                              <td key={col} className="py-1.5 pr-3">
                                {row[col] === null || row[col] === undefined ? "—" : String(row[col])}
                              </td>
                            ))}
                            <td className="py-1.5 pr-3">
                              {actions.map((action) => (
                                <button
                                  key={action.label}
                                  type="button"
                                  className="mr-2 rounded border px-2 py-0.5 text-xs"
                                  onClick={action.run}
                                >
                                  {label(lang, action.label)}
                                </button>
                              ))}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          })}
        </section>
      )}

      {actionConfig && (
        <section className="mt-8 rounded-lg border p-4">
          <h2 className="text-sm font-semibold">{label(lang, actionConfig.submit)}</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {actionConfig.fields.map((field) => (
              <label key={field.name} className="text-xs text-muted-foreground">
                {label(lang, field.label)}
                {field.type === "select" ? (
                  <select
                    className="mt-1 w-full rounded-md border p-1.5 text-sm"
                    value={form[field.name] ?? field.options?.[0] ?? ""}
                    onChange={(e) => setForm({ ...form, [field.name]: e.target.value })}
                  >
                    {(field.options ?? []).map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={field.type}
                    className="mt-1 w-full rounded-md border p-1.5 text-sm"
                    value={form[field.name] ?? ""}
                    onChange={(e) => setForm({ ...form, [field.name]: e.target.value })}
                  />
                )}
              </label>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              className="rounded-md border px-3 py-1.5 text-sm"
              onClick={submitAction}
              disabled={saving}
            >
              {label(lang, actionConfig.submit)}
            </button>
            {EXPORT_PATHS[team] && (
              <button type="button" className="text-sm underline" onClick={downloadExport}>
                {label(lang, EXPORT_PATHS[team].label)}
              </button>
            )}
            {actionMessage && <span className="text-xs text-muted-foreground">{label(lang, actionMessage)}</span>}
          </div>
        </section>
      )}

      {me?.is_owner && (
        <p className="mt-8 text-sm">
          <a className="underline" href="/team/staff">
            {t.manage}
          </a>
        </p>
      )}

      {me && (
        <section className="mt-8">
          <h2 className="text-sm font-semibold">{t.allowed}</h2>
          <ul className="mt-2 list-inside list-disc text-sm text-muted-foreground">
            {me.permissions.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
