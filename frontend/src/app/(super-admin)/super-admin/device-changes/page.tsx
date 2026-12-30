"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { StatusBadge } from "@/components/ui/status-badge"
import { KPICard } from "@/components/ui/kpi-card"
import { PageHeader } from "@/components/ui/page-header"
import { useDeviceReviews, useApproveDeviceReview, useRejectDeviceReview, useSchoolList } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import { CheckCircle2, XCircle, HardDrive, Clock, ShieldCheck, ShieldAlert } from "lucide-react"
import { timeAgo } from "@/lib/time-ago"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Device Change Requests",
    description: "Review and approve hardware change requests across all schools",
    pendingReview: "Pending Review",
    approved: "Approved",
    rejected: "Rejected",
    totalRequests: "Total Requests",
    approve: "Approve",
    reject: "Reject",
    approvedToastTitle: "Approved",
    approvedToastBody: "Device change approved",
    rejectedToastTitle: "Rejected",
    rejectedToastBody: "Device change rejected",
    error: "Error",
    rejectedNote: "Rejected by admin",
    noRequests: "No device change requests",
    noRequestsHint: "All hardware matches are within tolerance",
    school: "School",
    license: "License",
    match: "Match",
    components: "components",
    expires: "Expires",
    note: "Note",
    statusPending: "pending",
    statusApproved: "approved",
    statusRejected: "rejected",
    statusAutoApproved: "auto approved",
  },
  am: {
    title: "የመሣሪያ ለውጥ ጥያቄዎች",
    description: "በሁሉም ትምህርት ቤቶች ያሉ የሃርድዌር ለውጥ ጥያቄዎችን ይመልከቱ እና ያጽድቁ",
    pendingReview: "በግምገማ ላይ",
    approved: "ጸድቋል",
    rejected: "ተቀባይነት አልተሰጠውም",
    totalRequests: "ጠቅላላ ጥያቄዎች",
    approve: "አጽድቅ",
    reject: "አትቀበል",
    approvedToastTitle: "ጸድቋል",
    approvedToastBody: "የመሣሪያ ለውጥ ጸድቋል",
    rejectedToastTitle: "ተቀባይነት አልተሰጠውም",
    rejectedToastBody: "የመሣሪያ ለውጥ ተከልክሏል",
    error: "ስህተት",
    rejectedNote: "በአስተዳዳሪ ተከልክሏል",
    noRequests: "የመሣሪያ ለውጥ ጥያቄ የለም",
    noRequestsHint: "ሁሉም የሃርድዌር ውዝግቦች በተፈቀደው ገደብ ውስጥ ናቸው",
    school: "ትምህርት ቤት",
    license: "ፈቃድ",
    match: "ውዝግብ",
    components: "ክፍሎች",
    expires: "ያበቃል",
    note: "ማስታወሻ",
    statusPending: "በመጠባበቅ ላይ",
    statusApproved: "ጸድቋል",
    statusRejected: "ተከልክሏል",
    statusAutoApproved: "በራስ-ሰር ጸድቋል",
  },
  om: {
    title: "Gaaffiiwwan Jijjiirama Meeshaa",
    description: "Gaaffiiwwan jijjiirama haardweerii mana barumsaa hunda keessaa ilaaliitii mirkaneessi",
    pendingReview: "Gamaggama Eegaa",
    approved: "Mirkanaa'e",
    rejected: "Kufe",
    totalRequests: "Waliigala Gaaffiiwwan",
    approve: "Mirkaneessi",
    reject: "Kufi",
    approvedToastTitle: "Mirkanaa'e",
    approvedToastBody: "Jijjiiramni meeshaa mirkanaa'e",
    rejectedToastTitle: "Kufe",
    rejectedToastBody: "Jijjiiramni meeshaa kufe",
    error: "Dogoggora",
    rejectedNote: "Bulchaan kuffee",
    noRequests: "Gaaffiin jijjiirama meeshaa hin jiru",
    noRequestsHint: "Walsimuun haardweerii hundi daangaa eeyyamame keessa jira",
    school: "Mana barumsaa",
    license: "Eeyyama",
    match: "Walsimuu",
    components: "qabiyyee",
    expires: "Xumurama",
    note: "Yaadannoo",
    statusPending: "eegaa",
    statusApproved: "mirkanaa'e",
    statusRejected: "kufe",
    statusAutoApproved: "ofumaan mirkanaa'e",
  },
  ti: {
    title: "ሕቶታት ለውጢ መሳሪሕ",
    description: "ኣብ ኩሎም ኣብያተ ትምህርቲ ዘለዉ ሕቶታት ለውጢ ሃርድዌር ተርእዩ ኣጽድቑ",
    pendingReview: "ኣብ ምግምጋም",
    approved: "ተጸዲቑ",
    rejected: "ተኸልኪሉ",
    totalRequests: "ጠቅላላ ሕቶታት",
    approve: "ኣጽድቕ",
    reject: "ኣኽልክል",
    approvedToastTitle: "ተጸዲቑ",
    approvedToastBody: "ለውጢ መሳሪሕ ተጸዲቑ",
    rejectedToastTitle: "ተኸልኪሉ",
    rejectedToastBody: "ለውጢ መሳሪሕ ተኸልኪሉ",
    error: "ጌጋ",
    rejectedNote: "ብኣስተዳዳሪ ተኸልኪሉ",
    noRequests: "ሕቶታት ለውጢ መሳሪሕ የለን",
    noRequestsHint: "ኩሎም ምስማማዕ ሃርድዌር ኣብ ዝተፈቐደ ገደብ እዮም",
    school: "ቤት ትምህርቲ",
    license: "ፈቃድ",
    match: "ምስማማዕ",
    components: "ክፍልታት",
    expires: "ይውዳእ",
    note: "መዘክር",
    statusPending: "ኣብ ምጽባይ",
    statusApproved: "ተጸዲቑ",
    statusRejected: "ተኸልኪሉ",
    statusAutoApproved: "ብራሱ ተጸዲቑ",
  },
}

export default function SuperAdminDeviceChanges() {
  const [statusFilter, setStatusFilter] = useState<string | undefined>()
  const { data, isLoading } = useDeviceReviews(statusFilter)
  const approveMutation = useApproveDeviceReview()
  const rejectMutation = useRejectDeviceReview()
  const { data: schoolsData } = useSchoolList({ limit: 200 } as any)
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const schools = ((schoolsData as any)?.schools ?? schoolsData ?? []) as any[]
  const schoolName = (id: string | null | undefined) =>
    (id && schools.find((s: any) => s.id === id)?.name) || "—"

  const requests = (data as any)?.requests || []
  const counts = {
    pending: requests.filter((r: any) => r.status === "pending").length,
    approved: requests.filter((r: any) => ["approved", "auto_approved"].includes(r.status)).length,
    rejected: requests.filter((r: any) => r.status === "rejected").length,
    total: requests.length,
  }

  const statusLabel = (s: string) =>
    s === "pending" ? t.statusPending : s === "approved" ? t.statusApproved : s === "rejected" ? t.statusRejected : t.statusAutoApproved

  const handleApprove = async (id: string) => {
    try {
      await approveMutation.mutateAsync({ id })
      toast({ title: t.approvedToastTitle, description: t.approvedToastBody })
    } catch (err: any) {
      toast({ title: t.error, description: err.response?.data?.detail || err.message, variant: "destructive" })
    }
  }

  const handleReject = async (id: string) => {
    try {
      await rejectMutation.mutateAsync({ id, note: t.rejectedNote })
      toast({ title: t.rejectedToastTitle, description: t.rejectedToastBody })
    } catch (err: any) {
      toast({ title: t.error, description: err.response?.data?.detail || err.message, variant: "destructive" })
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t.title} description={t.description} />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <KPICard title={t.pendingReview} value={counts.pending} icon={Clock} iconColor={counts.pending > 0 ? "text-amber-600" : undefined} />
        <KPICard title={t.approved} value={counts.approved} icon={ShieldCheck} iconColor="text-emerald-600" />
        <KPICard title={t.rejected} value={counts.rejected} icon={ShieldAlert} iconColor={counts.rejected > 0 ? "text-red-600 dark:text-red-400" : undefined} />
        <KPICard title={t.totalRequests} value={counts.total} icon={HardDrive} />
      </div>

      <div className="flex gap-2 flex-wrap">
        {["pending", "approved", "rejected", "auto_approved"].map((s: any) => (
          <button
            key={s}
            onClick={() => setStatusFilter(statusFilter === s ? undefined : s)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
              statusFilter === s ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:bg-muted"
            }`}
          >
            {statusLabel(s)}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="space-y-3">{[1, 2, 3].map((i: any) => <div key={i} className="h-16 rounded-xl bg-muted/40 animate-pulse" />)}</div>
      ) : requests.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <HardDrive className="h-12 w-12 mx-auto mb-3 opacity-30" aria-hidden="true" />
          <p className="font-medium">{t.noRequests}</p>
          <p className="text-sm">{t.noRequestsHint}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map((req: any) => (
            <div key={req.id} className="rounded-xl border bg-card p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-muted-foreground">{req.id}</span>
                  <StatusBadge status={req.status} />
                </div>
                {req.status === "pending" && (
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" className="text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10"
                      onClick={() => handleApprove(req.id)} disabled={approveMutation.isPending}>
                      <CheckCircle2 className="h-4 w-4 mr-1" aria-hidden="true" /> {t.approve}
                    </Button>
                    <Button size="sm" variant="outline" className="text-destructive border-destructive/30 hover:bg-destructive/10"
                      onClick={() => handleReject(req.id)} disabled={rejectMutation.isPending}>
                      <XCircle className="h-4 w-4 mr-1" aria-hidden="true" /> {t.reject}
                    </Button>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                <div>
                  <span className="text-muted-foreground text-xs">{t.school}</span>
                  <p className="text-sm">{schoolName(req.school_id)}</p>
                </div>
                <div>
                  <span className="text-muted-foreground text-xs">{t.license}</span>
                  <p className="font-mono text-xs">{req.license_id}</p>
                </div>
                <div>
                  <span className="text-muted-foreground text-xs">{t.match}</span>
                  <p>{req.match_count}/{req.total_components} {t.components}</p>
                </div>
                <div>
                  <span className="text-muted-foreground text-xs">{t.expires}</span>
                  <p title={req.expires_at ? new Date(req.expires_at).toLocaleString() : undefined}>{timeAgo(req.expires_at)}</p>
                </div>
              </div>
              {req.review_note && <p className="text-xs text-muted-foreground border-t pt-2 mt-1">{t.note}: {req.review_note}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
