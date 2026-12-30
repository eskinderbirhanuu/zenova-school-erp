"use client"

import { maskLicenseKey } from "../../lib/mask";
import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { Key, Plus } from "lucide-react"
import { AppShell } from "../components/AppShell"
import { LoginScreen } from "../components/LoginScreen"
import { DataTable, Column } from "../components/DataTable"
import { ConfirmModal, useConfirm } from "../components/ConfirmModal"
import { useAuth } from "../hooks/useAuth"
import { useDialogA11y } from "../hooks/useDialogA11y"
import { useToast } from "../components/Toast"
import { pick, useLang } from "@/lib/i18n"

export interface LicenseRow {
  id: number
  customer_id: number
  license_key: string
  license_type: string
  plan: string
  seats: number
  status: string
  // Server-derived: a stored "active" row past its expiry reads "expired".
  effective_status: string
  expires_at: string
  notes: string
}

const EMPTY_LICENSE_CREATE = { customer_id: 0, license_type: "main", plan: "standard", seats: 500, expires_at: "", notes: "" }

const COPY = {
  en: {
    title: "Licenses", subtitle: "License inventory, issuance, and lifecycle management",
    loadFailed: "Could not load licenses", checkServer: "Check the Control Center server.",
    selectSchool: "Select a school.", expiryRequired: "Expiry date is required.",
    createFailed: "Failed to create license.", created: "License created",
    createdBody: "License is pending — activate it when ready.",
    serverFailed: "License server could not generate a license.",
    issued: "License issued via license server", issuedBody: "Active and ready to install.",
    operationFailed: "Operation failed", serverUnreachable: "The license server may be unreachable.",
    renewalFailed: "Renewal failed", renewalFailedBody: "Check the expiry date and server connection.",
    renewed: "License renewed", newExpiry: "New expiry: {date}",
    key: "License Key", school: "School", seats: "Seats", status: "Status", expires: "Expires",
    suspend: "Suspend", revoke: "Revoke", renew: "Renew", activate: "Activate",
    suspendTitle: "Suspend license?",
    suspendBody: "Suspension stops validation for {name} immediately (propagated to the license server). You can re-activate later.",
    suspended: "License suspended", suspendedBody: "The license server was notified.",
    revokeTitle: "Revoke license?",
    revokeBody: "Revocation is permanent and cannot be undone. {name} will lose access immediately.",
    revoked: "License revoked", revokedBody: "The license server was notified.",
    generate: "Generate License", generateTitle: "Generate New License",
    createPending: "Create License (Pending)", issueActive: "Issue via License Server (Active)",
    working: "Working…", schoolSelect: "Select school…",
    licenseType: "License type", plan: "Plan", notes: "Notes", optionalNotes: "Optional notes",
    renewTitle: "Renew license", newExpiryDate: "New expiry date", renewButton: "Renew License",
    renewDesc: "Extend the expiry for {name}. Current expiry: {date}. Expired licenses are re-activated on renewal.",
    cancel: "Cancel", noLicenses: "No licenses issued yet. Generate one from the button above.",
    licensesCount: "{n} licenses",
    main: "Main", branch: "Branch", trial: "Trial", monthly: "Monthly", yearly: "Yearly", lifetime: "Lifetime",
    standard: "Standard", premium: "Premium", enterprise: "Enterprise",
    type: "Type", activated: "License activated", activatedBody: "Validation is enabled again.",
    schoolFallback: "School #{id}", loading: "Loading",
  },
  am: {
    title: "ፍቃዶች", subtitle: "የፍቃድ ክምችት፣ አሰጣጥና የሕይወት ዑደት አስተዳደር",
    loadFailed: "ፍቃዶችን መጫን አልተቻለም", checkServer: "የቁጥጥር ማዕከል አገልጋዩን ያረጋግጡ።",
    selectSchool: "ትምህርት ቤት ይምረጡ።", expiryRequired: "የማብቂያ ቀን ያስፈልጋል።",
    createFailed: "ፍቃድ መፍጠር አልተሳካም።", created: "ፍቃድ ተፈጥሯል",
    createdBody: "ፍቃዱ በመጠባበቅ ላይ ነው — ዝግጁ ሲሆኑ ያንቁት።",
    serverFailed: "የፍቃድ አገልጋዩ ፍቃድ ማመንጨት አልቻለም።",
    issued: "ፍቃድ በአገልጋዩ በኩል ተሰጥቷል", issuedBody: "ንቁ ነው፤ ለመትከል ዝግጁ ነው።",
    operationFailed: "ክንውኑ አልተሳካም", serverUnreachable: "የፍቃድ አገልጋዩ ላይደረስበት ሊሆን ይችላል።",
    renewalFailed: "ማደስ አልተሳካም", renewalFailedBody: "የማብቂያ ቀኑንና ግንኙነቱን ያረጋግጡ።",
    renewed: "ፍቃድ ታድሷል", newExpiry: "አዲስ ማብቂያ፦ {date}",
    key: "የፍቃድ ቁልፍ", school: "ትምህርት ቤት", seats: "ወንበሮች", status: "ሁኔታ", expires: "የሚያልቅበት",
    suspend: "አቁም", revoke: "ሰርዝ", renew: "አድስ", activate: "አንቃ",
    suspendTitle: "ፍቃዱን ያቁሙ?",
    suspendBody: "ማቆም ለ{name} ማረጋገጫን ወዲያውኑ ያቆማል (ወደ ፍቃድ አገልጋዩ ይላካል)። በኋላ እንደገና ማንቃት ይችላሉ።",
    suspended: "ፍቃድ ተቋሟል", suspendedBody: "የፍቃድ አገልጋዩ ተመስጥቷል።",
    revokeTitle: "ፍቃዱን ይሰርዙ?",
    revokeBody: "መሰረዝ ቋሚ ነው፤ መመለስ አይቻልም። {name} ወዲያውኑ መዳረሻውን ያጣል።",
    revoked: "ፍቃድ ተሰርዟል", revokedBody: "የፍቃድ አገልጋዩ ተመስጥቷል።",
    generate: "ፍቃድ አመንጭ", generateTitle: "አዲስ ፍቃድ አመንጭ",
    createPending: "ፍቃድ ፍጠር (በመጠባበቅ)", issueActive: "በአገልጋዩ አስተላልፍ (ንቁ)",
    working: "በስራ ላይ…", schoolSelect: "ትምህርት ቤት ይምረጡ…",
    licenseType: "የፍቃድ ዓይነት", plan: "ጥቅል", notes: "ማስታወሻ", optionalNotes: "አማራጭ ማስታወሻ",
    renewTitle: "ፍቃድ አድስ", newExpiryDate: "አዲስ የማብቂያ ቀን", renewButton: "ፍቃድ አድስ",
    renewDesc: "የ{name}ን ማብቂያ ያራዝሙ። አሁናዊ ማብቂያ፦ {date}። ያለፈባቸው ፍቃዶች በማደስ ይነቃሉ።",
    cancel: "ተወው", noLicenses: "እስካሁን ፍቃድ አልተሰጠም። ከላይ ካለው ቁልፍ አንዱን ያመንጩ።",
    licensesCount: "{n} ፍቃዶች",
    main: "ዋና", branch: "ቅርንጫፍ", trial: "የሙከራ", monthly: "ወርሃዊ", yearly: "ዓመታዊ", lifetime: "የዕድሜ ልክ",
    standard: "መደበኛ", premium: "ፕሪሚየም", enterprise: "ኢንተርፕራይዝ",
    type: "ዓይነት", activated: "ፍቃድ ተነቅቷል", activatedBody: "ማረጋገጫ እንደገና ተጀምሯል።",
    schoolFallback: "ትምህርት ቤት #{id}", loading: "በመጫን ላይ",
  },
  om: {
    title: "Eeyyama", subtitle: "Kuusaa eeyyamaa, kennuu fi bulchiinsa jireenya isaa",
    loadFailed: "Eeyyama fe'uu hin dandeenye", checkServer: "Seervara giddu-gala to'annoo ilaalaa.",
    selectSchool: "Mana barnootaa filadhaa.", expiryRequired: "Guyyaan dhumaa barbaachisa.",
    createFailed: "Eeyyama uumuu hin dandeenye.", created: "Eeyyamni uumameera",
    createdBody: "Eeyyamni eeggachaa jira — yeroo qophaa'aniin bansi.",
    serverFailed: "Seervarri eeyyamaa eeyyama uumuu hin dandeenye.",
    issued: "Eeyyamni seervara irraa kennamne", issuedBody: "Hojii irra jira; dhaabbachuuf qophii dha.",
    operationFailed: "Gochuun hin milkoofne", serverUnreachable: "Seervarri eeyyamaa hin dhaqqabamu ta'a.",
    renewalFailed: "Haaromsuun hin milkoofne", renewalFailedBody: "Guyyaa dhumaa fi walitti hidhamiinsa ilaalaa.",
    renewed: "Eeyyamni haaromfame", newExpiry: "Dhumti haaraan: {date}",
    key: "Furtuu Eeyyamaa", school: "Mana Barnootaa", seats: "Teessuma", status: "Haala", expires: "Dhumu",
    suspend: "Dhaabsi", revoke: "Haqu", renew: "Haaromsi", activate: "Bansi",
    suspendTitle: "Eeyyama dhaabsisuu?",
    suspendBody: "Dhaabsisuun {name} mirkaneessuu battalumatti dhaabsisa (seervara eeyyamaatti ergama). Booda deebi'ii banuu dandeessa.",
    suspended: "Eeyyamni dhaabbateera", suspendedBody: "Seervarri eeyyamaa beeksifameera.",
    revokeTitle: "Eeyyama haquu?",
    revokeBody: "Haquun dhaabbataa dha; hin deebi'u. {name} battalumatti dhaqqabama dhaba.",
    revoked: "Eeyyamni haqameera", revokedBody: "Seervarri eeyyamaa beeksifameera.",
    generate: "Eeyyama uumi", generateTitle: "Eeyyama haaraa uumi",
    createPending: "Eeyyama uumi (eeggachaa)", issueActive: "Seervara irraa dabarsi (hojii irra)",
    working: "Hoji irra jira…", schoolSelect: "Mana barnootaa filadhaa…",
    licenseType: "Gosa eeyyamaa", plan: "Karoora", notes: "Yaadannoo", optionalNotes: "Yaadannoo filannoo",
    renewTitle: "Eeyyama haaromsi", newExpiryDate: "Guyyaa dhumaa haaraa", renewButton: "Eeyyama haaromsi",
    renewDesc: "Dhumaa {name} dheeressi. Dhumti ammaa: {date}. Eeyyamni darbe haaromsuun ni banama.",
    cancel: "Dhiisi", noLicenses: "Ammaaf eeyyamni hin kennamne. Button gubaa irraa tokko uumi.",
    licensesCount: "Eeyyama {n}",
    main: "Murameessa", branch: "Damee", trial: "Yaalii", monthly: "Ji'oota", yearly: "Waggaa", lifetime: "Guyyaa jireenyaa",
    standard: "Idilee", premium: "Pireemiyemii", enterprise: "Intarpriizee",
    type: "Gosa", activated: "Eeyyamni banameera", activatedBody: "Mirkaneessuun irra deebi'ee eegaleera.",
    schoolFallback: "Mana barnootaa #{id}", loading: "Fe'aa jira",
  },

  ti: {
    title: "ፍቓዳት", subtitle: "መዝገብ ፍቓዳት፣ ምውሃብን ኣስተዳደር ዑደት ህይወትን",
    loadFailed: "ፍቓዳት ክጽዕኑ ኣይተኻእለን", checkServer: "ኣገልጋሊ ማእከል ቁጥጥር ኣረጋግጹ።",
    selectSchool: "ቤት ትምህርቲ ምረጹ።", expiryRequired: "ዕለት መወዳእታ ኣድላዪ እዩ።",
    createFailed: "ፍቓድ ክፍጠር ኣይተኻእለን።", created: "ፍቓድ ተፈጢሩ",
    createdBody: "ፍቓድ ኣብ ምጽባይ ኣሎ — ምስ ተዳለዉ ኣነቓቕሕዎ።",
    serverFailed: "ኣገልጋሊ ፍቓድ ፍቓድ ክፈጥር ኣይከኣለን።",
    issued: "ፍቓድ ብኣገልጋሊ ፍቓድ ተውሂቡ", issuedBody: "ንቑሕን ንምትካል ዝተዳለወን እዩ።",
    operationFailed: "ክንውን ፈሺሉ", serverUnreachable: "ኣገልጋሊ ፍቓድ ክበጽሖ ኣይከኣልን ይኸውን።",
    renewalFailed: "ምሕዳስ ፈሺሉ", renewalFailedBody: "ዕለት መወዳእታን ርክብ ኣገልጋልን ኣረጋግጹ።",
    renewed: "ፍቓድ ተሓዲሱ", newExpiry: "ሓድሽ መወዳእታ: {date}",
    key: "መፍትሕ ፍቓድ", school: "ቤት ትምህርቲ", seats: "ቦታታት", status: "ኩነታት", expires: "ዝውዳእ",
    suspend: "ኣገድፍ", revoke: "ስረዝ", renew: "ኣሓድስ", activate: "ኣነቓቕሕ",
    suspendTitle: "ፍቓድ ክግደፍ?",
    suspendBody: "ምግዳፍ ን{name} ምርግጋጽ ብቕድሚ የግድፍ (ናብ ኣገልጋሊ ፍቓድ ይመሓላለፍ)። ድሕሪ ግዜ መሊስኩም ክተነቓቕሕዎ ትኽእሉ።",
    suspended: "ፍቓድ ተገዲፉ", suspendedBody: "ኣገልጋሊ ፍቓድ ተሓቢሩ።",
    revokeTitle: "ፍቓድ ክስረዝ?",
    revokeBody: "ምስራዝ ቀዋሚ እዩ ክሕወስ ኣይከኣልን። {name} ብቕድሚ መእተዊኡ ክጠፍኦ እዩ።",
    revoked: "ፍቓድ ተሰሪዙ", revokedBody: "ኣገልጋሊ ፍቓድ ተሓቢሩ።",
    generate: "ፍቓድ ኣፍልጥ", generateTitle: "ሓድሽ ፍቓድ ኣፍልጥ",
    createPending: "ፍቓድ ፍጠር (ኣብ ምጽባይ)", issueActive: "ብኣገልጋሊ ፍቓድ ኣውህብ (ንቑሕ)",
    working: "ይሰርሕ ኣሎ…", schoolSelect: "ቤት ትምህርቲ ምረጹ…",
    licenseType: "ዓይነት ፍቓድ", plan: "ውጥን", notes: "መተሓሳሰቢ", optionalNotes: "ኣማራጺ መተሓሳሰቢ",
    renewTitle: "ፍቓድ ኣሓድስ", newExpiryDate: "ሓድሽ ዕለት መወዳእታ", renewButton: "ፍቓድ ኣሓድስ",
    renewDesc: "መወዳእታ {name} ኣርዝም። ህሉው መወዳእታ: {date}። ዝተወዳኡ ፍቓዳት ብምሕዳስ ይነቓቕሑ።",
    cancel: "ሰርዝ", noLicenses: "ክሳብ ሕጂ ፍቓድ ኣይተውሃበን። ካብ ኣብ ላዕሊ ዘሎ ቁልፊ ሓደ ኣፍልጥዎ።",
    licensesCount: "{n} ፍቓዳት",
    main: "ቀንዲ", branch: "ጨንፈር", trial: "ፈተነ", monthly: "ወርሓዊ", yearly: "ዓመታዊ", lifetime: "ናይ ዕድሜ ልክኒ",
    standard: "ማዕረ", premium: "ፕሪሚየም", enterprise: "ኢንተርፕራይዝ",
    type: "ዓይነት", activated: "ፍቓድ ተነቒሑ", activatedBody: "ምርግጋጽ እንደገና ተኸፊቱ።",
    schoolFallback: "ቤት ትምህርቲ #{id}", loading: "ይጽዕን",
  },
}

function LicensesContent() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { apiFetch } = useAuth()
  const { showToast } = useToast()
  const confirm = useConfirm()
  const [licenses, setLicenses] = useState<LicenseRow[]>([])
  const [customers, setCustomers] = useState<{ id: number; name: string; school_code: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ ...EMPTY_LICENSE_CREATE })
  const [formError, setFormError] = useState("")
  const [saving, setSaving] = useState(false)
  const [renewTarget, setRenewTarget] = useState<LicenseRow | null>(null)
  const [renewDate, setRenewDate] = useState("")

  const load = useCallback(async () => {
    setLoading(true)
    const [l, c] = await Promise.all([
      apiFetch("/licenses?limit=200"),
      apiFetch("/customers?limit=200"),
    ])
    if (l && !l.__error) setLicenses(Array.isArray(l) ? l : l.items || [])
    else showToast({ type: "error", title: t.loadFailed, message: t.checkServer })
    if (c && !c.__error) setCustomers(c.items || [])
    setLoading(false)
  }, [apiFetch, showToast])

  useEffect(() => { load() }, [load])

  const parseError = (raw: unknown, fallback: string) => {
    try { return JSON.parse(String(raw)).detail || fallback } catch { return fallback }
  }

  const create = async () => {
    setFormError("")
    if (!form.customer_id) { setFormError(t.selectSchool); return }
    if (!form.expires_at) { setFormError(t.expiryRequired); return }
    setSaving(true)
    const res = await apiFetch("/licenses", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form),
    })
    setSaving(false)
    if (res && res.__error) { setFormError(parseError(res.detail, t.createFailed)); return }
    showToast({ type: "success", title: t.created, message: t.createdBody })
    setShowForm(false)
    setForm({ ...EMPTY_LICENSE_CREATE })
    load()
  }

  const generateKey = async () => {
    setFormError("")
    if (!form.customer_id) { setFormError(t.selectSchool); return }
    if (!form.expires_at) { setFormError(t.expiryRequired); return }
    setSaving(true)
    const res = await apiFetch("/licenses/generate-key", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form),
    })
    setSaving(false)
    if (res && res.__error) { setFormError(parseError(res.detail, t.serverFailed)); return }
    showToast({ type: "success", title: t.issued, message: t.issuedBody })
    setShowForm(false)
    setForm({ ...EMPTY_LICENSE_CREATE })
    load()
  }

  const post = async (id: number, path: string, successTitle: string, successMessage: string) => {
    const res = await apiFetch(`/licenses/${id}/${path}`, { method: "POST" })
    if (res && res.__error) {
      showToast({ type: "error", title: t.operationFailed, message: parseError(res.detail, t.serverUnreachable) })
      return
    }
    showToast({ type: "success", title: successTitle, message: successMessage })
    load()
  }

  const renew = async () => {
    if (!renewTarget || !renewDate) return
    const target = renewTarget
    setRenewTarget(null)
    const res = await apiFetch(`/licenses/${target.id}/renew`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expires_at: new Date(`${renewDate}T23:59:59`).toISOString() }),
    })
    if (res && res.__error) {
      showToast({ type: "error", title: t.renewalFailed, message: parseError(res.detail, t.renewalFailedBody) })
      return
    }
    showToast({ type: "success", title: t.renewed, message: t.newExpiry.replace("{date}", renewDate) })
    load()
  }

  const getCustomerName = (id: number) => customers.find(c => c.id === id)?.name || t.schoolFallback.replace("{id}", String(id))

  const statusBadge = (status: string) => {
    const allowed = ["active", "expired", "suspended", "revoked", "pending"]
    const cls = allowed.includes(status) ? `status-${status}` : "status-inactive"
    return <span className={`status-badge ${cls}`}>{status}</span>
  }

  const columns: Column<LicenseRow>[] = [
    {
      key: "license_key", header: t.key, sortable: true,
      render: (row) => (
        <Link href={`/licenses/${row.id}`} className="font-mono text-xs text-brand-600 hover:text-brand-700 dark:text-brand-400">
          {maskLicenseKey(row.license_key)}
        </Link>
      ),
    },
    { key: "customer_id", header: t.school, sortable: true, render: (row) => getCustomerName(row.customer_id) },
    { key: "license_type", header: t.type, sortable: true, render: (row) => <span className="capitalize">{row.license_type}</span> },
    { key: "plan", header: t.plan, sortable: true, render: (row) => <span className="capitalize">{row.plan}</span> },
    { key: "seats", header: t.seats, align: "center" },
    { key: "status", header: t.status, sortable: true, render: (row) => statusBadge(row.effective_status || row.status) },
    {
      key: "expires_at", header: t.expires, sortable: true,
      render: (row) => row.expires_at ? new Date(row.expires_at).toLocaleDateString() : "—",
    },
    {
      key: "actions", header: "", sortable: false, align: "right",
      render: (row) => {
        // Lifecycle actions follow the effective status: an expired licence
        // cannot be activated back to life, only renewed.
        const eff = row.effective_status || row.status
        return (
        <div className="flex items-center justify-end gap-1" onClick={e => e.stopPropagation()}>
          {eff === "active" && (
            <>
              <button className="btn btn-ghost btn-sm" onClick={() => setRenewTarget(row)}>{t.renew}</button>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => confirm.open(t.suspendTitle, t.suspendBody.replace("{name}", getCustomerName(row.customer_id)),
                  () => post(row.id, "suspend", t.suspended, t.suspendedBody),
                  { variant: "warning", confirmText: t.suspend })}
              >{t.suspend}</button>
              <button
                className="btn btn-ghost btn-sm text-error-600 hover:text-error-700"
                onClick={() => confirm.open(t.revokeTitle, t.revokeBody.replace("{name}", getCustomerName(row.customer_id)),
                  () => post(row.id, "revoke", t.revoked, t.revokedBody),
                  { variant: "danger", confirmText: t.revoke })}
              >{t.revoke}</button>
            </>
          )}
          {(eff === "pending" || eff === "suspended") && (
            <button className="btn btn-ghost btn-sm" onClick={() => post(row.id, "activate", t.activated, t.activatedBody)}>
              {t.activate}
            </button>
          )}
          {eff !== "active" && (
            <button className="btn btn-ghost btn-sm" onClick={() => { setRenewTarget(row); setRenewDate("") }}>{t.renew}</button>
          )}
        </div>
        )
      },
    },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-h3">{t.title}</h1>
          <p className="mt-0.5 text-body-sm text-slate-500 dark:text-slate-400">{t.licensesCount.replace("{n}", String(licenses.length))}</p>
        </div>
        <button className="btn btn-primary" onClick={() => { setShowForm(!showForm); setFormError("") }}>
          <Plus className="h-4 w-4" /> {t.generate}
        </button>
      </div>

      {showForm && (
        <div className="card">
          <div className="card-header"><h3 className="text-h4">{t.generateTitle}</h3></div>
          <div className="card-body space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="form-label" htmlFor="lic-school">{t.school} <span className="text-error-500" aria-hidden="true">*</span></label>
                <select id="lic-school" className="form-input" value={form.customer_id} onChange={e => setForm({ ...form, customer_id: +e.target.value })}>
                  <option value={0}>{t.schoolSelect}</option>
                  {customers.map(c => <option key={c.id} value={c.id}>{c.name} ({c.school_code || `#${c.id}`})</option>)}
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor="lic-type">{t.licenseType}</label>
                <select id="lic-type" className="form-input" value={form.license_type} onChange={e => setForm({ ...form, license_type: e.target.value })}>
                  <option value="main">{t.main}</option><option value="branch">{t.branch}</option><option value="trial">{t.trial}</option>
                  <option value="monthly">{t.monthly}</option><option value="yearly">{t.yearly}</option><option value="lifetime">{t.lifetime}</option>
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor="lic-plan">{t.plan}</label>
                <select id="lic-plan" className="form-input" value={form.plan} onChange={e => setForm({ ...form, plan: e.target.value })}>
                  <option value="standard">{t.standard}</option><option value="premium">{t.premium}</option><option value="enterprise">{t.enterprise}</option>
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor="lic-seats">{t.seats}</label>
                <input id="lic-seats" className="form-input" type="number" min={1} value={form.seats} onChange={e => setForm({ ...form, seats: +e.target.value })} />
              </div>
              <div>
                <label className="form-label" htmlFor="lic-expires">{t.expires} <span className="text-error-500" aria-hidden="true">*</span></label>
                <input id="lic-expires" className="form-input" type="date" value={form.expires_at} onChange={e => setForm({ ...form, expires_at: e.target.value })} required />
              </div>
              <div>
                <label className="form-label" htmlFor="lic-notes">{t.notes}</label>
                <input id="lic-notes" className="form-input" placeholder={t.optionalNotes} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} />
              </div>
            </div>
            {formError && <p className="form-error" role="alert">{formError}</p>}
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-secondary" onClick={create} disabled={saving}>
                {saving ? t.working : t.createPending}
              </button>
              <button className="btn btn-primary" onClick={generateKey} disabled={saving}>
                {saving ? t.working : t.issueActive}
              </button>
              <button className="btn btn-ghost" onClick={() => setShowForm(false)} disabled={saving}>{t.cancel}</button>
            </div>
          </div>
        </div>
      )}

      <DataTable
        data={licenses}
        columns={columns}
        loading={loading}
        filterable
        pageSize={10}
        emptyMessage={t.noLicenses}
        emptyIcon={<Key className="empty-state-icon" />}
      />

      <ConfirmModal
        isOpen={confirm.isOpen} onClose={confirm.close} onConfirm={confirm.onConfirm}
        title={confirm.title} message={confirm.message}
        confirmText={confirm.confirmText} cancelText={confirm.cancelText} variant={confirm.variant}
      />

      {renewTarget && (
        <RenewLicenseModal
          customerName={getCustomerName(renewTarget.customer_id)}
          currentExpiry={renewTarget.expires_at}
          renewDate={renewDate}
          onDateChange={setRenewDate}
          onClose={() => setRenewTarget(null)}
          onRenew={renew}
        />
      )}
    </div>
  )
}

function RenewLicenseModal({ customerName, currentExpiry, renewDate, onDateChange, onClose, onRenew }: {
  customerName: string
  currentExpiry: string | null
  renewDate: string
  onDateChange: (v: string) => void
  onClose: () => void
  onRenew: () => void
}) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const dialogRef = useDialogA11y<HTMLDivElement>(true, onClose)
  return (
    <div className="fixed inset-0 z-[500] flex items-center justify-center p-4 animate-fade-in">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm animate-fade-in" onClick={onClose} />
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="renew-modal-title" aria-describedby="renew-modal-desc" tabIndex={-1} className="relative w-full max-w-md card p-6 animate-scale-in">
        <h3 id="renew-modal-title" className="text-h4">{t.renewTitle}</h3>
        <p id="renew-modal-desc" className="mt-1.5 text-body-sm text-slate-600 dark:text-slate-400">
          {t.renewDesc
            .replace("{name}", customerName)
            .replace("{date}", currentExpiry ? new Date(currentExpiry).toLocaleDateString() : "—")}
        </p>
        <label className="form-label mt-4" htmlFor="renew-date">{t.newExpiryDate} <span className="text-error-500" aria-hidden="true">*</span></label>
        <input id="renew-date" className="form-input" type="date" value={renewDate} onChange={e => onDateChange(e.target.value)} />
        <div className="mt-5 flex justify-end gap-3">
          <button className="btn btn-secondary" onClick={onClose}>{t.cancel}</button>
          <button className="btn btn-primary" onClick={onRenew} disabled={!renewDate}>{t.renewButton}</button>
        </div>
      </div>
    </div>
  )
}

export default function LicensesPage() {
  const { token, ready } = useAuth()
  const [lang] = useLang()
  const t = pick(COPY, lang)
  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-900">
        <div className="animate-spin h-8 w-8 border-2 border-brand-600 border-t-transparent rounded-full" aria-label={t.loading} />
      </div>
    )
  }
  if (!token) return <LoginScreen />
  return (
    <AppShell title={t.title} subtitle={t.subtitle}>
      <LicensesContent />
    </AppShell>
  )
}
