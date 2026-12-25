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
  const set = (k: keyof typeof EMPTY_SCHOOL_FORM) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [k]: e.target.value })
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div>
        <label className="form-label" htmlFor="sf-name">School name <span className="text-error-500" aria-hidden="true">*</span></label>
        <input id="sf-name" className="form-input" value={form.name} onChange={set("name")} required />
      </div>
      <div>
        <label className="form-label" htmlFor="sf-domain">Domain <span className="text-error-500" aria-hidden="true">*</span></label>
        <input id="sf-domain" className="form-input" placeholder="school.example.com" value={form.domain} onChange={set("domain")} required />
      </div>
      <div>
        <label className="form-label" htmlFor="sf-email">Email <span className="text-error-500" aria-hidden="true">*</span></label>
        <input id="sf-email" className="form-input" type="email" value={form.email} onChange={set("email")} required />
      </div>
      <div>
        <label className="form-label" htmlFor="sf-phone">Phone</label>
        <input id="sf-phone" className="form-input" value={form.phone} onChange={set("phone")} />
      </div>
      <div>
        <label className="form-label" htmlFor="sf-code">School code</label>
        <input id="sf-code" className="form-input font-mono" placeholder="SCH-001" value={form.school_code} onChange={e => setForm({ ...form, school_code: e.target.value.toUpperCase() })} />
      </div>
      <div>
        <label className="form-label" htmlFor="sf-type">School type</label>
        <select id="sf-type" className="form-input" value={form.school_type} onChange={e => setForm({ ...form, school_type: e.target.value })}>
          <option value="main">Main</option>
          <option value="branch">Branch</option>
          <option value="demo">Demo</option>
        </select>
      </div>
      <div>
        <label className="form-label" htmlFor="sf-country">Country</label>
        <input id="sf-country" className="form-input" value={form.country} onChange={set("country")} />
      </div>
      <div>
        <label className="form-label" htmlFor="sf-city">City</label>
        <input id="sf-city" className="form-input" value={form.city} onChange={set("city")} />
      </div>
      <div className="sm:col-span-2">
        <label className="form-label" htmlFor="sf-address">Address</label>
        <input id="sf-address" className="form-input" value={form.address} onChange={set("address")} />
      </div>
      <div className="sm:col-span-2">
        <label className="form-label" htmlFor="sf-notes">Notes</label>
        <input id="sf-notes" className="form-input" placeholder="Optional notes" value={form.notes} onChange={set("notes")} />
      </div>
    </div>
  )
}

function CustomersContent() {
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
    else showToast({ type: "error", title: "Could not load schools", message: "Check the Control Center server." })
    setLoading(false)
  }, [apiFetch, showToast])

  useEffect(() => { load() }, [load])

  const parseError = (raw: unknown, fallback: string) => {
    try { return JSON.parse(String(raw)).detail || fallback } catch { return fallback }
  }

  const create = async () => {
    setFormError("")
    if (!form.name.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) {
      setFormError("School name and a valid email are required."); return
    }
    setSaving(true)
    const res = await apiFetch("/customers", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form),
    })
    setSaving(false)
    if (res && res.__error) { setFormError(parseError(res.detail, "Failed to create school.")); return }
    showToast({ type: "success", title: "School created", message: `${form.name} was registered.` })
    setShowForm(false)
    setForm({ ...EMPTY_SCHOOL_FORM })
    load()
  }

  const createSchoolWithLicense = async () => {
    setFormError("")
    if (!form.name.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) {
      setFormError("School name and a valid email are required."); return
    }
    if (!licenseForm.expires_at) { setFormError("License expiry date is required."); return }
    setSaving(true)
    const res = await apiFetch("/customers/school-with-license", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, ...licenseForm }),
    })
    setSaving(false)
    if (res && res.__error) { setFormError(parseError(res.detail, "Failed to create school with license.")); return }
    setIssuedKey(res.license_key)
    showToast({ type: "success", title: "School created with license", message: "Share the license key with the school for installation." })
    setShowLicenseForm(false)
    setForm({ ...EMPTY_SCHOOL_FORM })
    setLicenseForm({ license_type: "main", plan: "standard", seats: 500, expires_at: "", notes: "" })
    load()
  }

  const deleteSchool = (row: CustomerRow) => {
    confirm.open(
      "Delete school?",
      `This permanently removes "${row.name}". Schools with licenses cannot be deleted — revoke their licenses first, or deactivate the school instead.`,
      async () => {
        const res = await apiFetch(`/customers/${row.id}`, { method: "DELETE" })
        if (res && res.__error) {
          showToast({ type: "error", title: "Delete failed", message: parseError(res.detail, "Failed to delete school.") })
          return
        }
        showToast({ type: "success", title: "School deleted", message: `${row.name} was removed.` })
        load()
      },
      { variant: "danger", confirmText: "Delete" }
    )
  }

  const toggleActive = async (row: CustomerRow) => {
    const res = await apiFetch(`/customers/${row.id}`, {
      method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ is_active: !row.is_active }),
    })
    if (res && res.__error) {
      showToast({ type: "error", title: "Update failed", message: "Could not change school status." }); return
    }
    showToast({ type: "success", title: row.is_active ? "School deactivated" : "School activated", message: row.name })
    load()
  }

  const columns: Column<CustomerRow>[] = [
    {
      key: "name", header: "School", sortable: true,
      render: (row) => (
        <Link href={`/customers/${row.id}`} className="font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400">
          {row.name}
        </Link>
      ),
    },
    { key: "domain", header: "Domain", sortable: true },
    { key: "email", header: "Email" },
    { key: "school_code", header: "Code", render: (row) => <span className="font-mono text-xs">{row.school_code || "—"}</span> },
    { key: "school_type", header: "Type", sortable: true, render: (row) => <span className="capitalize">{row.school_type}</span> },
    { key: "version", header: "Version" },
    { key: "last_seen_at", header: "Last Seen", render: (row) => <LastSeen at={row.last_seen_at} dot /> },
    { key: "license_status", header: "Licence", render: (row) => <LicenseBadge status={row.license_status} /> },
    {
      key: "is_active", header: "Status", sortable: true,
      render: (row) => <span className={`status-badge ${row.is_active ? "status-active" : "status-inactive"}`}>{row.is_active ? "Active" : "Inactive"}</span>,
    },
    {
      key: "actions", header: "", sortable: false, align: "right",
      render: (row) => (
        <div className="flex items-center justify-end gap-1" onClick={e => e.stopPropagation()}>
          <button onClick={() => toggleActive(row)} className="btn btn-ghost btn-sm">
            {row.is_active ? "Deactivate" : "Activate"}
          </button>
          <button onClick={() => deleteSchool(row)} className="btn btn-ghost btn-sm text-error-600 hover:text-error-700" aria-label={`Delete ${row.name}`}>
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
          <h1 className="text-h3">Schools</h1>
          <p className="mt-0.5 text-body-sm text-slate-500 dark:text-slate-400">{customers.length} registered schools</p>
        </div>
        <div className="flex gap-2">
          <button className="btn btn-secondary" onClick={() => { setShowForm(!showForm); setShowLicenseForm(false); setFormError("") }}>
            <Plus className="h-4 w-4" /> Add School
          </button>
          <button className="btn btn-primary whitespace-nowrap" onClick={() => { setShowLicenseForm(!showLicenseForm); setShowForm(false); setFormError("") }}>
            <Key className="h-4 w-4 shrink-0" /> Create School + License
          </button>
        </div>
      </div>

      {issuedKey && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-success-200 bg-success-50 px-4 py-3 dark:border-success-800 dark:bg-success-900/20">
          <div className="text-body-sm text-success-800 dark:text-success-200">
            <p className="font-semibold">License issued</p>
            <p className="mt-1 break-all font-mono text-xs">{issuedKey}</p>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => setIssuedKey("")} aria-label="Dismiss">×</button>
        </div>
      )}

      {showForm && (
        <div className="card">
          <div className="card-header"><h3 className="text-h4">Add School (without license)</h3></div>
          <div className="card-body space-y-4">
            <SchoolFormFields form={form} setForm={setForm} />
            {formError && <p className="form-error" role="alert">{formError}</p>}
            <div className="flex gap-2">
              <button className="btn btn-primary" onClick={create} disabled={saving}>{saving ? "Saving…" : "Save School"}</button>
              <button className="btn btn-secondary" onClick={() => setShowForm(false)} disabled={saving}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {showLicenseForm && (
        <div className="card">
          <div className="card-header"><h3 className="text-h4">Create School + Generate License</h3></div>
          <div className="card-body space-y-4">
            <SchoolFormFields form={form} setForm={setForm} />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="form-label" htmlFor="lf-type">License type</label>
                <select id="lf-type" className="form-input" value={licenseForm.license_type} onChange={e => setLicenseForm({ ...licenseForm, license_type: e.target.value })}>
                  <option value="main">Main</option><option value="branch">Branch</option><option value="trial">Trial</option>
                  <option value="monthly">Monthly</option><option value="yearly">Yearly</option><option value="lifetime">Lifetime</option>
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor="lf-plan">Plan</label>
                <select id="lf-plan" className="form-input" value={licenseForm.plan} onChange={e => setLicenseForm({ ...licenseForm, plan: e.target.value })}>
                  <option value="standard">Standard</option><option value="premium">Premium</option><option value="enterprise">Enterprise</option>
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor="lf-seats">Seats</label>
                <input id="lf-seats" className="form-input" type="number" min={1} value={licenseForm.seats} onChange={e => setLicenseForm({ ...licenseForm, seats: +e.target.value })} />
              </div>
              <div>
                <label className="form-label" htmlFor="lf-expires">Expires <span className="text-error-500" aria-hidden="true">*</span></label>
                <input id="lf-expires" className="form-input" type="date" value={licenseForm.expires_at} onChange={e => setLicenseForm({ ...licenseForm, expires_at: e.target.value })} required />
              </div>
              <div className="sm:col-span-2">
                <label className="form-label" htmlFor="lf-notes">Notes</label>
                <input id="lf-notes" className="form-input" placeholder="Optional notes" value={licenseForm.notes} onChange={e => setLicenseForm({ ...licenseForm, notes: e.target.value })} />
              </div>
            </div>
            {formError && <p className="form-error" role="alert">{formError}</p>}
            <div className="flex gap-2">
              <button className="btn btn-primary" onClick={createSchoolWithLicense} disabled={saving}>
                {saving ? "Creating…" : "Create School + Generate License"}
              </button>
              <button className="btn btn-secondary" onClick={() => setShowLicenseForm(false)} disabled={saving}>Cancel</button>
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
        emptyMessage="No schools found. Add your first school to get started."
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
  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-900">
        <div className="animate-spin h-8 w-8 border-2 border-brand-600 border-t-transparent rounded-full" aria-label="Loading" />
      </div>
    )
  }
  if (!token) return <LoginScreen />
  return (
    <AppShell title="Schools" subtitle="Registered schools and their license status">
      <CustomersContent />
    </AppShell>
  )
}
