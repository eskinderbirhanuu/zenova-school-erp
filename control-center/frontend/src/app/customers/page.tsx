"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { Building2, Key, Plus, Trash2 } from "lucide-react"
import { AppShell } from "../components/AppShell"
import { LoginScreen } from "../components/LoginScreen"
import { DataTable, Column } from "../components/DataTable"
import { ConfirmModal, useConfirm } from "../components/ConfirmModal"
import { LastSeen, LicenseBadge } from "../components/FleetStatus"
import { useAuth } from "../hooks/useAuth"
import { useToast } from "../components/Toast"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Schools", subtitle: "Registered schools and their license status",
    name: "School name", domain: "Domain", email: "Email", phone: "Phone", code: "School code",
    type: "School type", country: "Country", city: "City", address: "Address", notes: "Notes",
    main: "Main", branch: "Branch", demo: "Demo", trial: "Trial",
    loadFailed: "Could not load schools", checkServer: "Check the Control Center server.",
    nameEmailRequired: "School name and a valid email are required.",
    expiryRequired: "License expiry date is required.",
    createFailed: "Failed to create school.", createLicenseFailed: "Failed to create school with license.",
    created: "School created", createdBody: "{name} was registered.",
    createdWithLicense: "School created with license",
    createdWithLicenseBody: "Share the license key with the school for installation.",
    deleteTitle: "Delete school?",
    deleteBody: 'This permanently removes "{name}". Schools with licenses cannot be deleted — revoke their licenses first, or deactivate the school instead.',
    deleteFailed: "Delete failed", deleteFailedBody: "Failed to delete school.",
    deleted: "School deleted", deletedBody: "{name} was removed.",
    delete: "Delete", updateFailed: "Update failed", updateFailedBody: "Could not change school status.",
    deactivated: "School deactivated", activated: "School activated",
    school: "School", version: "Version", lastSeen: "Last Seen", licence: "Licence", status: "Status",
    deactivate: "Deactivate", activate: "Activate",
    addSchool: "Add School", createSchoolLicense: "Create School + License",
    addSchoolTitle: "Add School (without license)", createSchoolTitle: "Create School + Generate License",
    saveSchool: "Save School", creating: "Creating…", saving: "Saving…", cancel: "Cancel",
    licenseType: "License type", plan: "Plan", seats: "Seats", expires: "Expires",
    licenseIssued: "License issued", dismiss: "Dismiss", optionalNotes: "Optional notes",
    monthly: "Monthly", yearly: "Yearly", lifetime: "Lifetime",
    standard: "Standard", premium: "Premium", enterprise: "Enterprise",
    noSchools: "No schools found. Add your first school to get started.",
    registeredSchools: "{n} registered schools",
    codeCol: "Code", typeCol: "Type", active: "Active", inactive: "Inactive",
    deleteSchoolAria: "Delete {name}", loading: "Loading",
  },
  am: {
    title: "ትምህርት ቤቶች", subtitle: "የተመዘገቡ ትምህርት ቤቶችና የፍቃድ ሁኔታቸው",
    name: "የትምህርት ቤት ስም", domain: "ዶሜይን", email: "ኢሜይል", phone: "ስልክ", code: "የትምህርት ቤት ኮድ",
    type: "የትምህርት ቤት ዓይነት", country: "ሀገር", city: "ከተማ", address: "አድራሻ", notes: "ማስታወሻ",
    main: "ዋና", branch: "ቅርንጫፍ", demo: "ማሳያ", trial: "የሙከራ",
    loadFailed: "ትምህርት ቤቶችን መጫን አልተቻለም", checkServer: "የቁጥጥር ማዕከል አገልጋዩን ያረጋግጡ።",
    nameEmailRequired: "የትምህርት ቤት ስምና ትክክለኛ ኢሜይል ያስፈልጋሉ።",
    expiryRequired: "የፍቃድ ማብቂያ ቀን ያስፈልጋል።",
    createFailed: "ትምህርት ቤት መፍጠር አልተሳካም።", createLicenseFailed: "ትምህርት ቤትና ፍቃድ መፍጠር አልተሳካም።",
    created: "ትምህርት ቤት ተፈጥሯል", createdBody: "{name} ተመዝግቧል።",
    createdWithLicense: "ትምህርት ቤት ከፍቃድ ጋር ተፈጥሯል",
    createdWithLicenseBody: "የፍቃድ ቁልፉን ለመትከል ለትምህርት ቤቱ ያጋሩ።",
    deleteTitle: "ትምህርት ቤቱን ይሰርዙ?",
    deleteBody: 'ይህ "{name}"ን በቋሚነት ያስወግዳል። ፍቃድ ያላቸው ትምህርት ቤቶች ሊሰረዙ አይችሉም — መጀመሪያ ፍቃዶቻቸውን ይሰርዙ ወይም ትምህርት ቤቱን ያቁሙ።',
    deleteFailed: "መሰረዝ አልተሳካም", deleteFailedBody: "ትምህርት ቤቱን መሰረዝ አልተሳካም።",
    deleted: "ትምህርት ቤት ተሰርዟል", deletedBody: "{name} ተወግዷል።",
    delete: "ሰርዝ", updateFailed: "ማዘመን አልተሳካም", updateFailedBody: "የትምህርት ቤቱን ሁኔታ መቀየር አልተቻለም።",
    deactivated: "ትምህርት ቤት ተቋሟል", activated: "ትምህርት ቤት ተጀምሯል",
    school: "ትምህርት ቤት", version: "ስሪት", lastSeen: "የመጨረሻ ንክኪ", licence: "ፍቃድ", status: "ሁኔታ",
    deactivate: "አቁም", activate: "አስጀምር",
    addSchool: "ትምህርት ቤት ጨምር", createSchoolLicense: "ትምህርት ቤት + ፍቃድ ፍጠር",
    addSchoolTitle: "ትምህርት ቤት ጨምር (ያለ ፍቃድ)", createSchoolTitle: "ትምህርት ቤት ፍጠር + ፍቃድ አመንጭ",
    saveSchool: "ትምህርት ቤት አስቀምጥ", creating: "በመፍጠር ላይ…", saving: "በማስቀመጥ ላይ…", cancel: "ተወው",
    licenseType: "የፍቃድ ዓይነት", plan: "ጥቅል", seats: "ወንበሮች", expires: "የሚያልቅበት",
    licenseIssued: "ፍቃድ ተሰጥቷል", dismiss: "ዝጋ", optionalNotes: "አማራጭ ማስታወሻ",
    monthly: "ወርሃዊ", yearly: "ዓመታዊ", lifetime: "የዕድሜ ልክ",
    standard: "መደበኛ", premium: "ፕሪሚየም", enterprise: "ኢንተርፕራይዝ",
    noSchools: "ትምህርት ቤት አልተገኘም። ለመጀመር የመጀመሪያውን ትምህርት ቤት ያክሉ።",
    registeredSchools: "{n} የተመዘገቡ ትምህርት ቤቶች",
    codeCol: "ኮድ", typeCol: "ዓይነት", active: "ንቁ", inactive: "ያልነቃ",
    deleteSchoolAria: "ትምህርት ቤት ሰርዝ {name}", loading: "በመጫን ላይ",
  },
  om: {
    title: "Manneen Barnootaa", subtitle: "Manneen barnootaa galmaa'anii fi haala eeyyama isaanii",
    name: "Maqaa mana barnootaa", domain: "Domeenii", email: "Imeelii", phone: "Bilbila", code: "Koodii mana barnootaa",
    type: "Gosa mana barnootaa", country: "Biyyee", city: "Magaalaa", address: "Teessoo", notes: "Yaadannoo",
    main: "Murameessa", branch: "Damee", demo: "Agarsiisa", trial: "Yaalii",
    loadFailed: "Manneen barnootaa fe'uu hin dandeenye", checkServer: "Seervara giddu-gala to'annoo ilaalaa.",
    nameEmailRequired: "Maqaa mana barnootaa fi imeelii sirrii barbaachisu.",
    expiryRequired: "Guyyaan dhumaa eeyyamaa barbaachisa.",
    createFailed: "Mana barnootaa uumuu hin dandeenye.", createLicenseFailed: "Mana barnootaa eeyyama waliin uumuu hin dandeenye.",
    created: "Mana barnootaa uumameera", createdBody: "{name} galmaa'eera.",
    createdWithLicense: "Mana barnootaa eeyyama waliin uumameera",
    createdWithLicenseBody: "Furtuu eeyyamaa mana barnootaatiif dhaabbachuuf qoodaa.",
    deleteTitle: "Mana barnootaa haquu?",
    deleteBody: 'Kun "{name}" guutummaatti balleessa. Manneen barnootaa eeyyama qaban hin haqaman — dura eeyyama isaanii haqaa yookaan mana barnootaa dhaabsisaa.',
    deleteFailed: "Haquun hin milkoofne", deleteFailedBody: "Mana barnootaa haquun hin milkoofne.",
    deleted: "Mana barnootaa haqameera", deletedBody: "{name} haqameera.",
    delete: "Haqu", updateFailed: "Haaromsuun hin milkoofne", updateFailedBody: "Haala mana barnootaa jijjiiruu hin dandeenye.",
    deactivated: "Mana barnootaa dhaabbateera", activated: "Mana barnootaa ka'eera",
    school: "Mana Barnootaa", version: "Fooyya'insa", lastSeen: "Nyaata dhumaa", licence: "Eeyyama", status: "Haala",
    deactivate: "Dhaabsi", activate: "Kaasi",
    addSchool: "Mana barnootaa dabali", createSchoolLicense: "Mana barnootaa + Eeyyama uumi",
    addSchoolTitle: "Mana barnootaa dabali (eeyyama malee)", createSchoolTitle: "Mana barnootaa uumii eeyyama uumi",
    saveSchool: "Mana barnootaa olkaa'i", creating: "Uumaa jira…", saving: "Olkaa'aa jira…", cancel: "Dhiisi",
    licenseType: "Gosa eeyyamaa", plan: "Karoora", seats: "Teessuma", expires: "Dhumu",
    licenseIssued: "Eeyyamni kennamne", dismiss: "Cufi", optionalNotes: "Yaadannoo filannoo",
    monthly: "Ji'oota", yearly: "Waggaa", lifetime: "Guyyaa jireenyaa",
    standard: "Idilee", premium: "Pireemiyemii", enterprise: "Intarpriizee",
    noSchools: "Mana barnootaa hin argamne. Jalqabuuf mana barnootaa keessan jalqabaa dabalaa.",
    registeredSchools: "Manneen barnootaa {n} galmaa'anii jiru",
    codeCol: "Koodii", typeCol: "Gosa", active: "Hojii irra", inactive: "Hojii irra hin jiru",
    deleteSchoolAria: "Mana barnootaa haqi {name}", loading: "Fe'aa jira",
  },

  ti: {
    title: "ኣብያተ ትምህርቲ", subtitle: "ዝተመዝገቡ ኣብያተ ትምህርቲን ኩነታት ፍቓዶምን",
    name: "ስም ቤት ትምህርቲ", domain: "ዶሜይን", email: "ኢመይል", phone: "ስልኪ", code: "ኮድ ቤት ትምህርቲ",
    type: "ዓይነት ቤት ትምህርቲ", country: "ሃገር", city: "ከተማ", address: "ኣድራሻ", notes: "መተሓሳሰቢ",
    main: "ቀንዲ", branch: "ጨንፈር", demo: "ማሳያ", trial: "ፈተነ",
    loadFailed: "ኣብያተ ትምህርቲ ክጽዕኑ ኣይተኻእለን", checkServer: "ኣገልጋሊ ማእከል ቁጥጥር ኣረጋግጹ።",
    nameEmailRequired: "ስም ቤት ትምህርቲን ቅኑዕ ኢመይልን ኣድላዪ እዩ።",
    expiryRequired: "ዕለት መወዳእታ ፍቓድ ኣድላዪ እዩ።",
    createFailed: "ቤት ትምህርቲ ክፍጠር ኣይተኻእለን።", createLicenseFailed: "ቤት ትምህርቲ ምስ ፍቓድ ክፍጠር ኣይተኻእለን።",
    created: "ቤት ትምህርቲ ተፈጢሩ", createdBody: "{name} ተመዝጊቡ።",
    createdWithLicense: "ቤት ትምህርቲ ምስ ፍቓድ ተፈጢሩ",
    createdWithLicenseBody: "መፍትሕ ፍቓድ ንምትካል ንቤት ትምህርቲ ኣካፍልዎ።",
    deleteTitle: "ቤት ትምህርቲ ክጠፍእ?",
    deleteBody: 'እዚ ነ"{name}" ንሓዋሩ ይጥፍኦ። ፍቓድ ዘለዎም ኣብያተ ትምህርቲ ክጠፍኡ ኣይከኣሉን — መጀመርታ ፍቓዳቶም ሰርዙ፣ ወይስ ቤት ትምህርቲ ኣቋርጽዎ።',
    deleteFailed: "ምጥፋእ ፈሺሉ", deleteFailedBody: "ቤት ትምህርቲ ክጠፍእ ኣይተኻእለን።",
    deleted: "ቤት ትምህርቲ ተጠፊኡ", deletedBody: "{name} ተወጊዱ።",
    delete: "ኣጥፍእ", updateFailed: "ምሕዳስ ፈሺሉ", updateFailedBody: "ኩነታት ቤት ትምህርቲ ክቕየር ኣይተኻእለን።",
    deactivated: "ቤት ትምህርቲ ተቛሪጹ", activated: "ቤት ትምህርቲ ተነቒሑ",
    school: "ቤት ትምህርቲ", version: "ስሪት", lastSeen: "ናይ መወዳእታ ምልከታ", licence: "ፍቓድ", status: "ኩነታት",
    deactivate: "ኣቋርጽ", activate: "ኣነቓቕሕ",
    addSchool: "ቤት ትምህርቲ ወስኽ", createSchoolLicense: "ቤት ትምህርቲ + ፍቓድ ፍጠር",
    addSchoolTitle: "ቤት ትምህርቲ ወስኽ (ብዘይ ፍቓድ)", createSchoolTitle: "ቤት ትምህርቲ ፍጠር + ፍቓድ ኣፍልጥ",
    saveSchool: "ቤት ትምህርቲ ኣቐምጥ", creating: "ይፈጥር ኣሎ…", saving: "ይዕቅብ ኣሎ…", cancel: "ሰርዝ",
    licenseType: "ዓይነት ፍቓድ", plan: "ውጥን", seats: "ቦታታት", expires: "ዝውዳእ",
    licenseIssued: "ፍቓድ ተውሂቡ", dismiss: "ዕጸው", optionalNotes: "ኣማራጺ መተሓሳሰቢ",
    monthly: "ወርሓዊ", yearly: "ዓመታዊ", lifetime: "ናይ ዕድሜ ልክኒ",
    standard: "ማዕረ", premium: "ፕሪሚየም", enterprise: "ኢንተርፕራይዝ",
    noSchools: "ቤት ትምህርቲ ኣይተረኽበን። ንምጅማር መጀመርታ ቤት ትምህርትኩም ወስኹ።",
    registeredSchools: "{n} ዝተመዝገቡ ኣብያተ ትምህርቲ",
    codeCol: "ኮድ", typeCol: "ዓይነት", active: "ንቑሕ", inactive: "ዘይንቑሕ",
    deleteSchoolAria: "{name} ኣጥፍእ", loading: "ይጽዕን",
  },
}


interface CustomerRow {
  id: number
  name: string
  domain: string
  email: string
  phone: string
  school_code: string
  school_type: string
  country: string
  city: string
  address: string
  notes: string
  version: string
  is_active: boolean
  last_seen_at: string | null
  license_status: string
}

const EMPTY_SCHOOL_FORM = {
  name: "", domain: "", email: "", phone: "", address: "", notes: "",
  school_code: "", school_type: "main", country: "", city: "",
}

function SchoolFormFields({ form, setForm }: {
  form: typeof EMPTY_SCHOOL_FORM
  setForm: (f: typeof EMPTY_SCHOOL_FORM) => void
}) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const set = (k: keyof typeof EMPTY_SCHOOL_FORM) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [k]: e.target.value })
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div>
        <label className="form-label" htmlFor="sf-name">{t.name} <span className="text-error-500" aria-hidden="true">*</span></label>
        <input id="sf-name" className="form-input" value={form.name} onChange={set("name")} required />
      </div>
      <div>
        <label className="form-label" htmlFor="sf-domain">{t.domain} <span className="text-error-500" aria-hidden="true">*</span></label>
        <input id="sf-domain" className="form-input" placeholder="school.example.com" value={form.domain} onChange={set("domain")} required />
      </div>
      <div>
        <label className="form-label" htmlFor="sf-email">{t.email} <span className="text-error-500" aria-hidden="true">*</span></label>
        <input id="sf-email" className="form-input" type="email" value={form.email} onChange={set("email")} required />
      </div>
      <div>
        <label className="form-label" htmlFor="sf-phone">{t.phone}</label>
        <input id="sf-phone" className="form-input" value={form.phone} onChange={set("phone")} />
      </div>
      <div>
        <label className="form-label" htmlFor="sf-code">{t.code}</label>
        <input id="sf-code" className="form-input font-mono" placeholder="SCH-001" value={form.school_code} onChange={e => setForm({ ...form, school_code: e.target.value.toUpperCase() })} />
      </div>
      <div>
        <label className="form-label" htmlFor="sf-type">{t.type}</label>
        <select id="sf-type" className="form-input" value={form.school_type} onChange={e => setForm({ ...form, school_type: e.target.value })}>
          <option value="main">{t.main}</option>
          <option value="branch">{t.branch}</option>
          <option value="demo">{t.demo}</option>
        </select>
      </div>
      <div>
        <label className="form-label" htmlFor="sf-country">{t.country}</label>
        <input id="sf-country" className="form-input" value={form.country} onChange={set("country")} />
      </div>
      <div>
        <label className="form-label" htmlFor="sf-city">{t.city}</label>
        <input id="sf-city" className="form-input" value={form.city} onChange={set("city")} />
      </div>
      <div className="sm:col-span-2">
        <label className="form-label" htmlFor="sf-address">{t.address}</label>
        <input id="sf-address" className="form-input" value={form.address} onChange={set("address")} />
      </div>
      <div className="sm:col-span-2">
        <label className="form-label" htmlFor="sf-notes">{t.notes}</label>
        <input id="sf-notes" className="form-input" placeholder={t.optionalNotes} value={form.notes} onChange={set("notes")} />
      </div>
    </div>
  )
}

function CustomersContent() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { apiFetch } = useAuth()
  const { showToast } = useToast()
  const confirm = useConfirm()
  const [customers, setCustomers] = useState<CustomerRow[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [showLicenseForm, setShowLicenseForm] = useState(false)
  const [form, setForm] = useState({ ...EMPTY_SCHOOL_FORM })
  const [licenseForm, setLicenseForm] = useState({ license_type: "main", plan: "standard", seats: 500, expires_at: "", notes: "" })
  const [formError, setFormError] = useState("")
  const [saving, setSaving] = useState(false)
  const [issuedKey, setIssuedKey] = useState("")

  const load = useCallback(async () => {
    setLoading(true)
    const res = await apiFetch("/customers?limit=100")
    if (res && !res.__error) setCustomers(res.items || [])
    else showToast({ type: "error", title: t.loadFailed, message: t.checkServer })
    setLoading(false)
  }, [apiFetch, showToast])

  useEffect(() => { load() }, [load])

  const parseError = (raw: unknown, fallback: string) => {
    try { return JSON.parse(String(raw)).detail || fallback } catch { return fallback }
  }

  const create = async () => {
    setFormError("")
    if (!form.name.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) {
      setFormError(t.nameEmailRequired); return
    }
    setSaving(true)
    const res = await apiFetch("/customers", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form),
    })
    setSaving(false)
    if (res && res.__error) { setFormError(parseError(res.detail, t.createFailed)); return }
    showToast({ type: "success", title: t.created, message: t.createdBody.replace("{name}", form.name) })
    setShowForm(false)
    setForm({ ...EMPTY_SCHOOL_FORM })
    load()
  }

  const createSchoolWithLicense = async () => {
    setFormError("")
    if (!form.name.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) {
      setFormError(t.nameEmailRequired); return
    }
    if (!licenseForm.expires_at) { setFormError(t.expiryRequired); return }
    setSaving(true)
    const res = await apiFetch("/customers/school-with-license", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, ...licenseForm }),
    })
    setSaving(false)
    if (res && res.__error) { setFormError(parseError(res.detail, t.createLicenseFailed)); return }
    setIssuedKey(res.license_key)
    showToast({ type: "success", title: t.createdWithLicense, message: t.createdWithLicenseBody })
    setShowLicenseForm(false)
    setForm({ ...EMPTY_SCHOOL_FORM })
    setLicenseForm({ license_type: "main", plan: "standard", seats: 500, expires_at: "", notes: "" })
    load()
  }

  const deleteSchool = (row: CustomerRow) => {
    confirm.open(
      t.deleteTitle,
      t.deleteBody.replace("{name}", row.name),
      async () => {
        const res = await apiFetch(`/customers/${row.id}`, { method: "DELETE" })
        if (res && res.__error) {
          showToast({ type: "error", title: t.deleteFailed, message: parseError(res.detail, t.deleteFailedBody) })
          return
        }
        showToast({ type: "success", title: t.deleted, message: t.deletedBody.replace("{name}", row.name) })
        load()
      },
      { variant: "danger", confirmText: t.delete }
    )
  }

  const toggleActive = async (row: CustomerRow) => {
    const res = await apiFetch(`/customers/${row.id}`, {
      method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ is_active: !row.is_active }),
    })
    if (res && res.__error) {
      showToast({ type: "error", title: t.updateFailed, message: t.updateFailedBody }); return
    }
    showToast({ type: "success", title: row.is_active ? t.deactivated : t.activated, message: row.name })
    load()
  }

  const columns: Column<CustomerRow>[] = [
    {
      key: "name", header: t.school, sortable: true,
      render: (row) => (
        <Link href={`/customers/${row.id}`} className="font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400">
          {row.name}
        </Link>
      ),
    },
    { key: "domain", header: t.domain, sortable: true },
    { key: "email", header: t.email },
    { key: "school_code", header: t.codeCol, render: (row) => <span className="font-mono text-xs">{row.school_code || "—"}</span> },
    { key: "school_type", header: t.typeCol, sortable: true, render: (row) => <span className="capitalize">{row.school_type}</span> },
    { key: "version", header: t.version },
    { key: "last_seen_at", header: t.lastSeen, render: (row) => <LastSeen at={row.last_seen_at} dot /> },
    { key: "license_status", header: t.licence, render: (row) => <LicenseBadge status={row.license_status} /> },
    {
      key: "is_active", header: t.status, sortable: true,
      render: (row) => <span className={`status-badge ${row.is_active ? "status-active" : "status-inactive"}`}>{row.is_active ? t.active : t.inactive}</span>,
    },
    {
      key: "actions", header: "", sortable: false, align: "right",
      render: (row) => (
        <div className="flex items-center justify-end gap-1" onClick={e => e.stopPropagation()}>
          <button onClick={() => toggleActive(row)} className="btn btn-ghost btn-sm">
            {row.is_active ? t.deactivate : t.activate}
          </button>
          <button onClick={() => deleteSchool(row)} className="btn btn-ghost btn-sm text-error-600 hover:text-error-700" aria-label={t.deleteSchoolAria.replace("{name}", row.name)}>
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-h3">{t.title}</h1>
          <p className="mt-0.5 text-body-sm text-slate-500 dark:text-slate-400">{t.registeredSchools.replace("{n}", String(customers.length))}</p>
        </div>
        <div className="flex gap-2">
          <button className="btn btn-secondary" onClick={() => { setShowForm(!showForm); setShowLicenseForm(false); setFormError("") }}>
            <Plus className="h-4 w-4" /> {t.addSchool}
          </button>
          <button className="btn btn-primary whitespace-nowrap" onClick={() => { setShowLicenseForm(!showLicenseForm); setShowForm(false); setFormError("") }}>
            <Key className="h-4 w-4 shrink-0" /> {t.createSchoolLicense}
          </button>
        </div>
      </div>

      {issuedKey && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-success-200 bg-success-50 px-4 py-3 dark:border-success-800 dark:bg-success-900/20">
          <div className="text-body-sm text-success-800 dark:text-success-200">
            <p className="font-semibold">{t.licenseIssued}</p>
            <p className="mt-1 break-all font-mono text-xs">{issuedKey}</p>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => setIssuedKey("")} aria-label={t.dismiss}>×</button>
        </div>
      )}

      {showForm && (
        <div className="card">
          <div className="card-header"><h3 className="text-h4">{t.addSchoolTitle}</h3></div>
          <div className="card-body space-y-4">
            <SchoolFormFields form={form} setForm={setForm} />
            {formError && <p className="form-error" role="alert">{formError}</p>}
            <div className="flex gap-2">
              <button className="btn btn-primary" onClick={create} disabled={saving}>{saving ? t.saving : t.saveSchool}</button>
              <button className="btn btn-secondary" onClick={() => setShowForm(false)} disabled={saving}>{t.cancel}</button>
            </div>
          </div>
        </div>
      )}

      {showLicenseForm && (
        <div className="card">
          <div className="card-header"><h3 className="text-h4">{t.createSchoolTitle}</h3></div>
          <div className="card-body space-y-4">
            <SchoolFormFields form={form} setForm={setForm} />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="form-label" htmlFor="lf-type">{t.licenseType}</label>
                <select id="lf-type" className="form-input" value={licenseForm.license_type} onChange={e => setLicenseForm({ ...licenseForm, license_type: e.target.value })}>
                  <option value="main">{t.main}</option><option value="branch">{t.branch}</option><option value="trial">{t.trial}</option>
                  <option value="monthly">{t.monthly}</option><option value="yearly">{t.yearly}</option><option value="lifetime">{t.lifetime}</option>
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor="lf-plan">{t.plan}</label>
                <select id="lf-plan" className="form-input" value={licenseForm.plan} onChange={e => setLicenseForm({ ...licenseForm, plan: e.target.value })}>
                  <option value="standard">{t.standard}</option><option value="premium">{t.premium}</option><option value="enterprise">{t.enterprise}</option>
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor="lf-seats">{t.seats}</label>
                <input id="lf-seats" className="form-input" type="number" min={1} value={licenseForm.seats} onChange={e => setLicenseForm({ ...licenseForm, seats: +e.target.value })} />
              </div>
              <div>
                <label className="form-label" htmlFor="lf-expires">{t.expires} <span className="text-error-500" aria-hidden="true">*</span></label>
                <input id="lf-expires" className="form-input" type="date" value={licenseForm.expires_at} onChange={e => setLicenseForm({ ...licenseForm, expires_at: e.target.value })} required />
              </div>
              <div className="sm:col-span-2">
                <label className="form-label" htmlFor="lf-notes">{t.notes}</label>
                <input id="lf-notes" className="form-input" placeholder={t.optionalNotes} value={licenseForm.notes} onChange={e => setLicenseForm({ ...licenseForm, notes: e.target.value })} />
              </div>
            </div>
            {formError && <p className="form-error" role="alert">{formError}</p>}
            <div className="flex gap-2">
              <button className="btn btn-primary" onClick={createSchoolWithLicense} disabled={saving}>
                {saving ? t.creating : t.createSchoolLicense}
              </button>
              <button className="btn btn-secondary" onClick={() => setShowLicenseForm(false)} disabled={saving}>{t.cancel}</button>
            </div>
          </div>
        </div>
      )}

      <DataTable
        data={customers}
        columns={columns}
        loading={loading}
        filterable
        pageSize={10}
        emptyMessage={t.noSchools}
        emptyIcon={<Building2 className="empty-state-icon" />}
      />

      <ConfirmModal
        isOpen={confirm.isOpen} onClose={confirm.close} onConfirm={confirm.onConfirm}
        title={confirm.title} message={confirm.message}
        confirmText={confirm.confirmText} cancelText={confirm.cancelText} variant={confirm.variant}
      />
    </div>
  )
}

export default function CustomersPage() {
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
      <CustomersContent />
    </AppShell>
  )
}
