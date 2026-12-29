"use client"

import { useCallback, useEffect, useState } from "react"
import { Package, Upload } from "lucide-react"
import { AppShell } from "../components/AppShell"
import { LoginScreen } from "../components/LoginScreen"
import { DataTable, Column } from "../components/DataTable"
import { useAuth, getStoredToken } from "../hooks/useAuth"
import { useToast } from "../components/Toast"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Updates", subtitle: "ERP version management and distribution",
    downloadFailed: "Download failed", networkError: "Network error.",
    loadFailed: "Could not load updates", checkServer: "Check the Control Center server.",
    uploadFailed: "Upload failed", checkFile: "Check the file and try again.",
    uploaded: "Update uploaded", uploadedBody: "The new version is available to schools.",
    version: "Version", minVersion: "Min Version", size: "Size", download: "Download",
    downloading: "Downloading…", mandatory: "Mandatory", optional: "Optional", date: "Date",
    packageFile: "Package file", upload: "Upload", uploading: "Uploading…",
    noUpdates: "No updates uploaded yet.",
    pageSubtitle: "Upload and manage ERP versions distributed to schools",
    uploadTitle: "Upload New Version", minVersionLabel: "Min version",
    mandatoryUpdate: "Mandatory update", changelog: "Changelog",
    changelogPlaceholder: "What changed in this version?", serverStatus: "Server returned {status}.",
    loading: "Loading",
  },
  am: {
    title: "ዝማኔዎች", subtitle: "የ ERP ስሪት አስተዳደርና ስርጭት",
    downloadFailed: "ማውረድ አልተሳካም", networkError: "የኔትወርክ ስህተት።",
    loadFailed: "ዝማኔዎችን መጫን አልተቻለም", checkServer: "የቁጥጥር ማዕከል አገልጋዩን ያረጋግጡ።",
    uploadFailed: "መጫን አልተሳካም", checkFile: "ፋይሉን አረጋግጠው እንደገና ይሞክሩ።",
    uploaded: "ዝማኔ ተጭኗል", uploadedBody: "አዲሱ ስሪት ለትምህርት ቤቶች ተገኝቷል።",
    version: "ስሪት", minVersion: "አነስተኛ ስሪት", size: "መጠን", download: "አውርድ",
    downloading: "በማውረድ ላይ…", mandatory: "አስገዳጅ", optional: "አማራጭ", date: "ቀን",
    packageFile: "የጥቅል ፋይል", upload: "ጫን", uploading: "በመጫን ላይ…",
    noUpdates: "እስካሁን ዝማኔ አልተጫነም።",
    pageSubtitle: "ለትምህርት ቤቶች የሚሰራጩ የ ERP ስሪቶችን ይጫኑና ያስተዳድሩ",
    uploadTitle: "አዲስ ስሪት ጫን", minVersionLabel: "አነስተኛ ስሪት",
    mandatoryUpdate: "አስገዳጅ ዝማኔ", changelog: "የለውጥ መዝገብ",
    changelogPlaceholder: "በዚህ ስሪት ምን ተለወጠ?", serverStatus: "አገልጋዩ {status} መለሰ።",
    loading: "በመጫን ላይ",
  },
  om: {
    title: "Haaromsa", subtitle: "Bulchiinsa fooyya'insa ERP fi raabsa",
    downloadFailed: "Buusuu hin dandeenye", networkError: "Dogoggora neetworkii.",
    loadFailed: "Haaromsa fe'uu hin dandeenye", checkServer: "Seervara giddu-gala to'annoo ilaalaa.",
    uploadFailed: "Olkaa'uun hin milkoofne", checkFile: "Faayilii ilaalaatii irra deebi'ii yaalaa.",
    uploaded: "Haaromsi olkaa'ameera", uploadedBody: "Fooyya'insi haaraan manneen barnootaatiif argameera.",
    version: "Fooyya'insa", minVersion: "Fooyya'insa xiqqaa", size: "Guddina", download: "Buusi",
    downloading: "Buusaa jira…", mandatory: "Dirqama", optional: "Filannoo", date: "Guyyaa",
    packageFile: "Faayilii paakejii", upload: "Olkaa'i", uploading: "Olkaa'aa jira…",
    noUpdates: "Ammaaf haaromsi hin olkaa'amne.",
    pageSubtitle: "Fooyya'insa ERP manneen barnootaatti raabsamu olkaa'ii fi bulchi",
    uploadTitle: "Fooyya'insa Haaraa Olkaa'i", minVersionLabel: "Fooyya'insa xiqqaa",
    mandatoryUpdate: "Haaromsa dirqamaa", changelog: "Galmee jijjiiramaa",
    changelogPlaceholder: "Fooyya'insa kana keessatti maaltu jijjiirame?", serverStatus: "Seervarri {status} deebise.",
    loading: "Fe'aa jira",
  },
  ti: {
    title: "ምዕባለታት", subtitle: "ምሕዳርን ስርጭትን ናይ ERP ቅዳሕ",
    downloadFailed: "ምውራድ ኣይተዓወተን", networkError: "ስህተት መርበብ።",
    loadFailed: "ምዕባለታት ክጽዓኑ ኣይከኣለን", checkServer: "ኣገልጋሊ ቤት ቁጽጽር ኣረጋግጽ።",
    uploadFailed: "ምጽዓን ኣይተዓወተን", checkFile: "ፋይል ኣረጋግጽ እሞ እንደገና ፈትን።",
    uploaded: "ምዕባለ ተጸዕነ", uploadedBody: "እዚ ሓድሽ ቅዳሕ ንቤት ትምህርቲ ይርከብ።",
    version: "ቅዳሕ", minVersion: "ትሑት ቅዳሕ", size: "ዓቐን", download: "ኣውርድ",
    downloading: "ይውርድ ኣሎ…", mandatory: "ግዴታ", optional: "ኣማራጺ", date: "ዕለት",
    packageFile: "ፋይል ፓኬጅ", upload: "ጽዓን", uploading: "ይጽዕን ኣሎ…",
    noUpdates: "ክሳብ ሕጂ ዝተጸዕነ ምዕባለ የለን።",
    pageSubtitle: "ቅዳሓት ERP ንቤት ትምህርቲ ዝርከቡ ጽዓንን ኣመሓድርን",
    uploadTitle: "ሓድሽ ቅዳሕ ጽዓን", minVersionLabel: "ትሑት ቅዳሕ",
    mandatoryUpdate: "ግዴታ ምዕባለ", changelog: "መዝገብ ለውጢ",
    changelogPlaceholder: "ኣብዚ ቅዳሕ እዚ እንታይ ተቐይሩ?", serverStatus: "ኣገልጋሊ {status} መለሰ።",
    loading: "ይጽዕን ኣሎ",
  },
}

interface UpdateRow {
  id: number
  version: string
  min_version: string
  file_size: number
  is_mandatory: boolean
  changelog: string
  created_at: string
}

function UpdatesContent() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { token, ready, apiFetch, apiBase } = useAuth()
  const { showToast } = useToast()
  const [updates, setUpdates] = useState<UpdateRow[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [downloadingId, setDownloadingId] = useState<number | null>(null)

  const download = async (row: UpdateRow) => {
    setDownloadingId(row.id)
    try {
      const res = await fetch(`${apiBase}/updates/${row.id}/download`, {
        headers: { Authorization: `Bearer ${getStoredToken()}` },
      })
      if (!res.ok) {
        showToast({ type: "error", title: t.downloadFailed, message: t.serverStatus.replace("{status}", String(res.status)) })
        return
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `zenova-${row.version}.tar.gz`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch {
      showToast({ type: "error", title: t.downloadFailed, message: t.networkError })
    } finally {
      setDownloadingId(null)
    }
  }

  const load = useCallback(async () => {
    setLoading(true)
    const res = await apiFetch("/updates")
    if (res && !res.__error) setUpdates(Array.isArray(res) ? res : res.items || [])
    else showToast({ type: "error", title: t.loadFailed, message: t.checkServer })
    setLoading(false)
  }, [apiFetch, showToast])

  useEffect(() => {
    if (ready && token) load()
  }, [ready, token, load])

  const upload = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setUploading(true)
    const fd = new FormData(e.currentTarget)
    const res = await apiFetch("/updates", { method: "POST", body: fd })
    setUploading(false)
    if (res && res.__error) {
      showToast({ type: "error", title: t.uploadFailed, message: t.checkFile })
      return
    }
    showToast({ type: "success", title: t.uploaded, message: t.uploadedBody })
    e.currentTarget.reset()
    load()
  }

  const columns: Column<UpdateRow>[] = [
    { key: "version", header: t.version, sortable: true, render: (row) => <span className="font-medium">v{row.version}</span> },
    { key: "min_version", header: t.minVersion, render: (row) => <span className="font-mono text-xs">v{row.min_version}</span> },
    { key: "file_size", header: t.size, render: (row) => `${(row.file_size / 1024 / 1024).toFixed(1)} MB` },
    {
      key: "download", header: "", sortable: false,
      render: (row) => (
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={downloadingId === row.id}
          onClick={() => download(row)}
        >
          {downloadingId === row.id ? t.downloading : t.download}
        </button>
      ),
    },
    {
      key: "is_mandatory", header: t.mandatory, sortable: true,
      render: (row) => row.is_mandatory
        ? <span className="badge badge-error">{t.mandatory}</span>
        : <span className="badge badge-neutral">{t.optional}</span>,
    },
    { key: "created_at", header: t.date, sortable: true, render: (row) => new Date(row.created_at).toLocaleDateString() },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-h3">{t.title}</h1>
        <p className="mt-0.5 text-body-sm text-slate-500 dark:text-slate-400">{t.pageSubtitle}</p>
      </div>

      <div className="card">
        <div className="card-header"><h2 className="text-h4 flex items-center gap-2"><Upload className="h-4 w-4 text-brand-600" /> {t.uploadTitle}</h2></div>
        <div className="card-body">
          <form onSubmit={upload} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="form-label" htmlFor="up-version">{t.version} <span className="text-error-500" aria-hidden="true">*</span></label>
                <input id="up-version" name="version" className="form-input" placeholder="1.1.0" required />
              </div>
              <div>
                <label className="form-label" htmlFor="up-min">{t.minVersionLabel}</label>
                <input id="up-min" name="min_version" className="form-input" placeholder="0.0.0" defaultValue="0.0.0" />
              </div>
              <label className="flex items-end gap-2 pb-2 text-body-sm text-slate-700 dark:text-slate-300">
                <input type="checkbox" name="is_mandatory" value="true" className="h-4 w-4 rounded border-slate-300" />
                {t.mandatoryUpdate}
              </label>
            </div>
            <div>
              <label className="form-label" htmlFor="up-changelog">{t.changelog}</label>
              <textarea id="up-changelog" name="changelog" className="form-input" placeholder={t.changelogPlaceholder} rows={3} />
            </div>
            <div>
              <label className="form-label" htmlFor="up-file">{t.packageFile} <span className="text-error-500" aria-hidden="true">*</span></label>
              <input id="up-file" type="file" name="file" className="form-input" required accept=".tar.gz,.tgz" />
            </div>
            <button type="submit" className="btn btn-primary" disabled={uploading || !ready || !token}>
              {uploading ? t.uploading : t.upload}
            </button>
          </form>
        </div>
      </div>

      <DataTable
        data={updates}
        columns={columns}
        loading={loading}
        pageSize={10}
        emptyMessage={t.noUpdates}
        emptyIcon={<Package className="empty-state-icon" />}
      />
    </div>
  )
}

export default function UpdatesPage() {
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
      <UpdatesContent />
    </AppShell>
  )
}
