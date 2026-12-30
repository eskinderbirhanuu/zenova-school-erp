"use client"

import { FormEvent, useCallback, useEffect, useState } from "react"
import { Handshake } from "lucide-react"
import { AppShell } from "../components/AppShell"
import { LoginScreen } from "../components/LoginScreen"
import { useAuth } from "../hooks/useAuth"
import { useToast } from "../components/Toast"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Partners",
    subtitle: "Partner strip shown on the mobile app",
    intro: "Partners appear on the mobile app's partner strip (sign-in and home for parents, teachers and staff; students only when enabled below). Only active partners inside their schedule are shown.",
    showToStudents: "Show partners to students",
    showToStudentsNote: "Off by default. Turn on only when the school agrees to show the partner strip to student accounts.",
    list: "Partners",
    add: "Add partner",
    edit: "Edit",
    save: "Save",
    cancel: "Cancel",
    delete: "Delete",
    removeConfirm: "Remove this partner?",
    empty: "No partners yet",
    emptyDesc: "Add a partner to show it on the mobile app.",
    name: "Name",
    tagline: "Tagline",
    description: "Description",
    logo: "Logo URL",
    url: "Website URL",
    order: "Sort order (lower shows first)",
    active: "Active",
    colOrder: "Order",
    colName: "Name",
    colTagline: "Tagline",
    colStatus: "Status",
    colActions: "Actions",
    statusActive: "Active",
    statusInactive: "Inactive",
    statusScheduled: "Scheduled",
    loading: "Loading…",
    loadFailed: "Could not load partners",
    saveFailed: "Could not save the partner",
    toggleFailed: "Could not update the student visibility",
    deleteFailed: "Could not remove the partner",
    saved: "Partner saved",
    deleted: "Partner removed",
    forbidden: "Your team is not allowed to manage partners.",
    nameRequired: "Name is required.",
  },
  am: {
    title: "አጋሮች",
    subtitle: "በሞባይል መተግበሪያ ላይ የሚታየው የአጋር ስትሪፕ",
    intro: "አጋሮች በሞባይል መተግበሪያው የአጋር ስትሪፕ ላይ ይታያሉ (ለወላጆች፣ ለመምህራንና ለሰራተኞች በመግቢያና በመነሻ ገጽ፤ ለተማሪዎች ደግሞ ከታች ሲነቃ ብቻ)። ንቁ የሆኑና በጊዜ ገደባቸው ውስጥ ያሉ አጋሮች ብቻ ይታያሉ።",
    showToStudents: "አጋሮችን ለተማሪዎች አሳይ",
    showToStudentsNote: "በነባሪ ጠፍቷል። ትምህርት ቤቱ የአጋር ስትሪፕን ለተማሪ መለያዎች ለማሳየት ሲስማማ ብቻ ያብሩት።",
    list: "አጋሮች",
    add: "አጋር ጨምር",
    edit: "አስተካክል",
    save: "አስቀምጥ",
    cancel: "ሰርዝ",
    delete: "አጥፋ",
    removeConfirm: "ይህን አጋር ያስወግዱ?",
    empty: "እስካሁን አጋሮች የሉም",
    emptyDesc: "በሞባይል መተግበሪያው ላይ እንዲታይ አጋር ይጨምሩ።",
    name: "ስም",
    tagline: "አጭር መልእክት",
    description: "መግለጫ",
    logo: "የሎጎ URL",
    url: "የድረ-ገጽ URL",
    order: "የቅደም ተከተል ቁጥር (ትንሹ መጀመሪያ ይታያል)",
    active: "ንቁ",
    colOrder: "ቅደም ተከተል",
    colName: "ስም",
    colTagline: "አጭር መልእክት",
    colStatus: "ሁኔታ",
    colActions: "እርምጃዎች",
    statusActive: "ንቁ",
    statusInactive: "ንቁ ያልሆነ",
    statusScheduled: "በጊዜ ገደብ ውስጥ",
    loading: "በመጫን ላይ…",
    loadFailed: "አጋሮቹን መጫን አልተቻለም",
    saveFailed: "አጋሩን ማስቀመጥ አልተቻለም",
    toggleFailed: "ለተማሪዎች የማሳያ ሁኔታን ማዘመን አልተቻለም",
    deleteFailed: "አጋሩን ማስወገድ አልተቻለም",
    saved: "አጋሩ ተቀምጧል",
    deleted: "አጋሩ ተወግዷል",
    forbidden: "ቡድንዎ አጋሮችን ማስተዳደር አይችልም።",
    nameRequired: "ስም ያስፈልጋል።",
  },
  om: {
    title: "Agaarroota",
    subtitle: "Stripii agaarootaa appii mobaayilaa irratti mul'atu",
    intro: "Agaarri appii mobaayilaa irratti stripii agaarootaa irratti mul'atu (maatii, barsiisota fi hojjettootaaf seenuu fi fuula jalqabaa irratti; barattootaaf garuu gaditti yoo baname qofa). Agaarri hojii irra jiran fi yeroo isaanii keessa jiran qofti mul'atu.",
    showToStudents: "Agaarroota barattootaaf agarsiisi",
    showToStudentsNote: "Durtuun dhaameera. Mana barnootichi stripii agaarootaa herrega barattootaaf agarsiisuu yoo fudhate qofa bani.",
    list: "Agaarroota",
    add: "Agaara dabali",
    edit: "Gulaali",
    save: "Olkaa'i",
    cancel: "Dhiisi",
    delete: "Haqi",
    removeConfirm: "Agaara kana haquu?",
    empty: "Ammaaf agaarri hin jiru",
    emptyDesc: "Appii mobaayilaa irratti akka mul'atuuf agaara dabali.",
    name: "Maqaa",
    tagline: "Jecha gabaabaa",
    description: "Ibsa",
    logo: "URL loogoo",
    url: "URL weebsaayitii",
    order: "Lakkoofsa tartiibaa (kan xiqqaan dura mul'ata)",
    active: "Hojii irra",
    colOrder: "Tartiiba",
    colName: "Maqaa",
    colTagline: "Jecha gabaabaa",
    colStatus: "Haala",
    colActions: "Gochawwan",
    statusActive: "Hojii irra",
    statusInactive: "Hojii raawwate",
    statusScheduled: "Yeroo isaatti",
    loading: "Fe'aa jira…",
    loadFailed: "Agaarroota fe'uu hin dandeenye",
    saveFailed: "Agaara olkaa'uu hin dandeenye",
    toggleFailed: "Mul'ata barattootaaf haaromsuu hin dandeenye",
    deleteFailed: "Agaara haquu hin dandeenye",
    saved: "Agaarri olkaa'ameera",
    deleted: "Agaarri haqameera",
    forbidden: "Gareen keessan agaaroota bulchuu hin danda'u.",
    nameRequired: "Maqaan barbaachisa.",
  },
}

interface Partner {
  name: string
  tagline?: string | null
  description?: string | null
  logo?: string | null
  url?: string | null
  active?: boolean
  start_at?: string | null
  end_at?: string | null
  sort_order?: number
}

interface FormState {
  name: string
  tagline: string
  description: string
  logo: string
  url: string
  sort_order: string
  active: boolean
}

const EMPTY_FORM: FormState = {
  name: "", tagline: "", description: "", logo: "", url: "", sort_order: "0", active: true,
}

function toForm(partner: Partner): FormState {
  return {
    name: partner.name || "",
    tagline: partner.tagline || "",
    description: partner.description || "",
    logo: partner.logo || "",
    url: partner.url || "",
    sort_order: String(partner.sort_order ?? 0),
    active: partner.active !== false,
  }
}

function toBody(form: FormState): Partner {
  const order = Number.parseInt(form.sort_order, 10)
  return {
    name: form.name.trim(),
    tagline: form.tagline.trim() || null,
    description: form.description.trim() || null,
    logo: form.logo.trim() || null,
    url: form.url.trim() || null,
    active: form.active,
    sort_order: Number.isFinite(order) ? order : 0,
  }
}

function errorDetail(res: any, fallback: string, tx: { forbidden: string }): string {
  if (res?.status === 403) return tx.forbidden
  if (typeof res?.detail === "string") {
    try {
      const parsed = JSON.parse(res.detail)
      const detail = parsed?.detail
      if (typeof detail === "string") return detail
      if (Array.isArray(detail) && detail[0]?.msg) return String(detail[0].msg)
    } catch {
      // Not JSON: fall through to the fallback copy.
    }
  }
  return fallback
}

function PartnersContent() {
  const [lang] = useLang()
  const tx = pick(COPY, lang)
  const { apiFetch } = useAuth()
  const { showToast } = useToast()
  const [partners, setPartners] = useState<Partner[]>([])
  const [showToStudents, setShowToStudents] = useState(false)
  const [loading, setLoading] = useState(true)
  const [forbidden, setForbidden] = useState(false)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState<number | null>(null)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)

  const load = useCallback(async () => {
    setLoading(true)
    setError("")
    const res = await apiFetch("/partners")
    if (res && !res.__error) {
      setPartners(res.partners || [])
      setShowToStudents(!!res.show_to_students)
      setForbidden(false)
    } else {
      if (res?.status === 403) {
        setForbidden(true)
        setCreating(false)
        setEditing(null)
      }
      setError(errorDetail(res, tx.loadFailed, tx))
    }
    setLoading(false)
  }, [apiFetch, tx])

  useEffect(() => { void load() }, [load])

  const jsonHeaders = { "Content-Type": "application/json" }

  const toggleShowToStudents = async () => {
    if (busy || loading || forbidden) return
    setBusy(true)
    setError("")
    const next = !showToStudents
    const res = await apiFetch("/partners", {
      method: "PUT",
      headers: jsonHeaders,
      body: JSON.stringify({ partners, show_to_students: next }),
    })
    if (res && !res.__error) {
      setPartners(res.partners || partners)
      setShowToStudents(!!res.show_to_students)
      showToast({ type: "success", title: tx.saved })
    } else {
      if (res?.status === 403) setForbidden(true)
      setError(errorDetail(res, tx.toggleFailed, tx))
    }
    setBusy(false)
  }

  const startCreate = () => {
    if (loading || forbidden) return
    setCreating(true)
    setEditing(null)
    setForm(EMPTY_FORM)
    setError("")
  }

  const startEdit = (index: number) => {
    if (loading || forbidden) return
    setCreating(false)
    setEditing(index)
    setForm(toForm(partners[index]))
    setError("")
  }

  const cancelForm = () => {
    setCreating(false)
    setEditing(null)
    setForm(EMPTY_FORM)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || forbidden) return
    const body = toBody(form)
    if (!body.name) {
      setError(tx.nameRequired)
      return
    }
    setBusy(true)
    setError("")
    const res =
      editing !== null
        ? await apiFetch(`/partners/${editing}`, { method: "PATCH", headers: jsonHeaders, body: JSON.stringify(body) })
        : await apiFetch("/partners", { method: "POST", headers: jsonHeaders, body: JSON.stringify(body) })
    if (res && !res.__error) {
      showToast({ type: "success", title: tx.saved })
      cancelForm()
      await load()
    } else {
      if (res?.status === 403) {
        setForbidden(true)
        cancelForm()
      }
      setError(errorDetail(res, tx.saveFailed, tx))
    }
    setBusy(false)
  }

  const remove = async (index: number) => {
    if (busy || forbidden) return
    if (typeof window !== "undefined" && !window.confirm(tx.removeConfirm)) return
    setBusy(true)
    setError("")
    const res = await apiFetch(`/partners/${index}`, { method: "DELETE" })
    if (res && !res.__error) {
      setPartners(res.partners || [])
      setShowToStudents(!!res.show_to_students)
      if (editing === index) cancelForm()
      else if (editing !== null && editing > index) setEditing(editing - 1)
      showToast({ type: "success", title: tx.deleted })
    } else {
      if (res?.status === 403) setForbidden(true)
      setError(errorDetail(res, tx.deleteFailed, tx))
    }
    setBusy(false)
  }

  const scheduled = (p: Partner) => {
    if (p.active === false) return tx.statusInactive
    const now = Date.now()
    const start = p.start_at ? Date.parse(p.start_at) : NaN
    const end = p.end_at ? Date.parse(p.end_at) : NaN
    if ((Number.isFinite(start) && now < start) || (Number.isFinite(end) && now > end)) return tx.statusScheduled
    return tx.statusActive
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-h3">{tx.title}</h1>
        <p className="mt-0.5 text-body-sm text-slate-500 dark:text-slate-400">{tx.subtitle}</p>
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-900/20 dark:text-red-300">
          {error}
        </p>
      )}

      <div className="card">
        <div className="card-body space-y-3">
          <p className="text-body-sm text-slate-500 dark:text-slate-400">{tx.intro}</p>
          {!forbidden && (
            <div className="flex items-start justify-between gap-4 border-t border-slate-200 pt-4 dark:border-slate-700">
              <div>
                <p className="text-body-sm font-medium text-slate-900 dark:text-white">{tx.showToStudents}</p>
                <p className="text-caption text-slate-500 dark:text-slate-400">{tx.showToStudentsNote}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={showToStudents}
                aria-label={tx.showToStudents}
                disabled={busy || loading || forbidden}
                onClick={() => void toggleShowToStudents()}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50
                  ${showToStudents ? "bg-brand-600" : "bg-slate-300 dark:bg-slate-600"}`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform
                    ${showToStudents ? "translate-x-5" : "translate-x-0.5"}`}
                />
              </button>
            </div>
          )}
        </div>
      </div>

      {!forbidden && (creating || editing !== null) && (
        <form className="card" onSubmit={submit}>
          <div className="card-header">
            <h2 className="text-h4">{editing !== null ? tx.edit : tx.add}</h2>
          </div>
          <div className="card-body grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="form-field sm:col-span-2" htmlFor="partner-name">
              <span className="form-label">{tx.name}</span>
              <input
                id="partner-name"
                required
                className="form-input"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </label>
            <label className="form-field" htmlFor="partner-tagline">
              <span className="form-label">{tx.tagline}</span>
              <input
                id="partner-tagline"
                className="form-input"
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              />
            </label>
            <label className="form-field" htmlFor="partner-order">
              <span className="form-label">{tx.order}</span>
              <input
                id="partner-order"
                type="number"
                className="form-input"
                value={form.sort_order}
                onChange={(e) => setForm({ ...form, sort_order: e.target.value })}
              />
            </label>
            <label className="form-field sm:col-span-2" htmlFor="partner-description">
              <span className="form-label">{tx.description}</span>
              <textarea
                id="partner-description"
                className="form-textarea"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </label>
            <label className="form-field" htmlFor="partner-logo">
              <span className="form-label">{tx.logo}</span>
              <input
                id="partner-logo"
                type="url"
                className="form-input"
                value={form.logo}
                onChange={(e) => setForm({ ...form, logo: e.target.value })}
              />
            </label>
            <label className="form-field" htmlFor="partner-url">
              <span className="form-label">{tx.url}</span>
              <input
                id="partner-url"
                type="url"
                className="form-input"
                value={form.url}
                onChange={(e) => setForm({ ...form, url: e.target.value })}
              />
            </label>
            <label className="form-field flex flex-row items-center gap-2 sm:col-span-2" htmlFor="partner-active">
              <input
                id="partner-active"
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm({ ...form, active: e.target.checked })}
              />
              <span className="text-body-sm font-medium text-slate-900 dark:text-white">{tx.active}</span>
            </label>
            <div className="flex gap-2 sm:col-span-2">
              <button type="submit" className="btn btn-primary btn-md" disabled={busy}>
                {tx.save}
              </button>
              <button type="button" className="btn btn-secondary btn-md" onClick={cancelForm} disabled={busy}>
                {tx.cancel}
              </button>
            </div>
          </div>
        </form>
      )}

      {!forbidden && (
        <div>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-h4">{tx.list}</h2>
            {editing === null && !creating && (
              <button type="button" className="btn btn-primary btn-md" onClick={startCreate} disabled={loading || forbidden}>
                {tx.add}
              </button>
            )}
          </div>
          <div className="card overflow-hidden">
            {loading ? (
              <div className="p-8"><div className="skeleton h-24" /></div>
            ) : partners.length === 0 ? (
              <div className="empty-state">
                <Handshake className="empty-state-icon" />
                <p className="empty-state-title">{tx.empty}</p>
                <p className="empty-state-desc">{tx.emptyDesc}</p>
              </div>
            ) : (
              <div className="table-container">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{tx.colOrder}</th>
                      <th>{tx.colName}</th>
                      <th>{tx.colTagline}</th>
                      <th>{tx.colStatus}</th>
                      <th>{tx.colActions}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {partners.map((p, index) => (
                      <tr key={`${p.name}-${index}`}>
                        <td>{p.sort_order ?? 0}</td>
                        <td className="font-medium">{p.name}</td>
                        <td className="max-w-xs break-words">{p.tagline || "—"}</td>
                        <td>
                          <span className={`badge ${p.active === false ? "badge-neutral" : "badge-success"}`}>
                            {scheduled(p)}
                          </span>
                        </td>
                        <td>
                          <div className="flex gap-2">
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => startEdit(index)} disabled={busy}>
                              {tx.edit}
                            </button>
                            <button type="button" className="btn btn-danger btn-sm" onClick={() => void remove(index)} disabled={busy}>
                              {tx.delete}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default function PartnersPage() {
  const { token, ready } = useAuth()
  const [lang] = useLang()
  const tx = pick(COPY, lang)
  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-900">
        <div className="animate-spin h-8 w-8 border-2 border-brand-600 border-t-transparent rounded-full" aria-label="Loading" />
      </div>
    )
  }
  if (!token) return <LoginScreen />
  return (
    <AppShell title={tx.title} subtitle={tx.subtitle}>
      <PartnersContent />
    </AppShell>
  )
}
