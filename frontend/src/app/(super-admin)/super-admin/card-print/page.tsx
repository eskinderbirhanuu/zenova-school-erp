"use client"

import { useState } from "react"
import { PageHeader } from "@/components/ui/page-header"
import { KPICard } from "@/components/ui/kpi-card"
import { TokenBadge } from "@/components/ui/token-badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { useNfcPrintRequests, useNfcProcessPrintRequest, useSchoolList } from "@/hooks/queries"
import { nfcV2Service } from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { Printer, Clock, CheckCircle2, XCircle, Download, QrCode, PrinterCheck } from "lucide-react"
import { timeAgo } from "@/lib/time-ago"

const CARD_TYPES = ["student", "staff", "parent", "employee"] as const

function cardTypeVariant(t: string): "info" | "purple" | "success" | "warning" {
  if (t === "student") return "info"
  if (t === "staff") return "purple"
  if (t === "parent") return "success"
  return "warning"
}

function statusVariant(s: string): "warning" | "success" | "destructive" | "neutral" {
  if (s === "pending") return "warning"
  if (s === "approved" || s === "printed") return "success"
  if (s === "rejected") return "destructive"
  return "neutral"
}

const CARD_TYPE_DESIGNS = [
  {
    key: "student",
    label: "Student Card",
    tagline: "Blue scholar tier — library, cafeteria, attendance",
    badge: "info" as const,
    cardClass: "bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-900",
    chipClass: "bg-white/20 text-white",
  },
  {
    key: "parent",
    label: "Parent Card",
    tagline: "Emerald guardian tier — pickup authorization & wallet",
    badge: "success" as const,
    cardClass: "bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-900",
    chipClass: "bg-white/20 text-white",
  },
  {
    key: "staff",
    label: "Teacher / Staff Card",
    tagline: "Premium amber tier — staff rooms & privileged access",
    badge: "warning" as const,
    cardClass: "bg-gradient-to-br from-amber-500 via-orange-600 to-rose-900",
    chipClass: "bg-black/20 text-white",
  },
  {
    key: "employee",
    label: "ZENOVA Employee Card",
    tagline: "Violet corporate tier — ZENOVA staff & corporate sites",
    badge: "purple" as const,
    cardClass: "bg-gradient-to-br from-violet-600 via-purple-700 to-slate-900",
    chipClass: "bg-white/20 text-white",
  },
]

export default function SuperAdminCardPrint() {
  const [statusFilter, setStatusFilter] = useState<string | undefined>()
  const { data: rawRequests, isLoading } = useNfcPrintRequests(statusFilter)
  const processMutation = useNfcProcessPrintRequest()
  const { data: schoolsData } = useSchoolList({ limit: 200 } as any)
  const schools = ((schoolsData as any)?.schools ?? schoolsData ?? []) as any[]
  const schoolName = (id: string | null | undefined) =>
    (id && schools.find((s: any) => s.id === id)?.name) || "—"

  const requests = (rawRequests ?? []) as any[]
  const counts = {
    pending: requests.filter((r) => r.status === "pending").length,
    approved: requests.filter((r) => r.status === "approved").length,
    printed: requests.filter((r) => r.status === "printed").length,
    rejected: requests.filter((r) => r.status === "rejected").length,
  }

  const process = async (requestId: string, action: "approve" | "reject") => {
    try {
      await processMutation.mutateAsync({ requestId, action })
      toast({
        title: action === "approve" ? "Print approved" : "Print rejected",
        description: action === "approve"
          ? "The card PDF is now ready to download and print."
          : "The print request was rejected.",
      })
    } catch (err: any) {
      toast({ title: "Error", description: err.response?.data?.detail || err.message, variant: "destructive" })
    }
  }

  const processLifecycle = async (requestId: string, action: "print") => {
    try {
      await processMutation.mutateAsync({ requestId, action })
      toast({ title: "Marked as printed", description: "The request moved to the printed archive." })
    } catch (err: any) {
      toast({ title: "Error", description: err.response?.data?.detail || err.message, variant: "destructive" })
    }
  }

  const downloadPdf = async (cardType: string, referenceId: string) => {
    try {
      const res = await nfcV2Service.downloadCardPdf(cardType, referenceId)
      const blob = (res as any)?.data || res
      const url = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }))
      const a = document.createElement("a")
      a.href = url
      a.download = `${cardType}_${referenceId}.pdf`
      a.click()
      URL.revokeObjectURL(url)
      toast({ title: "Card PDF downloaded", description: "Send it to the card printer." })
    } catch (err: any) {
      toast({ title: "Download failed", description: err.response?.data?.detail || err.message, variant: "destructive" })
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Card Printing"
        description="Control-center-only card production — schools request, ZENOVA approves and prints"
      />

      <div className="grid gap-4 md:grid-cols-4">
        <KPICard title="Pending" value={counts.pending} icon={Clock} iconColor={counts.pending > 0 ? "text-amber-600" : undefined} />
        <KPICard title="Approved" value={counts.approved} icon={CheckCircle2} iconColor="text-emerald-600" />
        <KPICard title="Printed" value={counts.printed} icon={Printer} />
        <KPICard title="Rejected" value={counts.rejected} icon={XCircle} iconColor={counts.rejected > 0 ? "text-red-600 dark:text-red-400" : undefined} />
      </div>

      <div className="flex gap-2 flex-wrap">
        {[undefined, "pending", "approved", "printed", "rejected"].map((s) => (
          <Button key={s ?? "all"} variant={statusFilter === s ? "default" : "outline"} size="sm" onClick={() => setStatusFilter(s)}>
            {s ? s.replace("_", " ") : "All"}
          </Button>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Card Designs by Audience</CardTitle>
          <CardDescription>
            Every printed card follows its tier design — schools may override colors per school via card design settings; PDFs are produced here only.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CARD_TYPE_DESIGNS.map((d) => (
              <div key={d.key} className={`relative overflow-hidden rounded-xl p-4 text-white shadow-md ${d.cardClass}`}>
                <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-white/10" aria-hidden="true" />
                <div className="flex items-center justify-between">
                  <TokenBadge variant={d.badge}>{d.key}</TokenBadge>
                  <span className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest ${d.chipClass}`}>ZENOVA</span>
                </div>
                <p className="mt-5 font-semibold">{d.label}</p>
                <p className="mt-1 text-[11px] leading-snug opacity-80">{d.tagline}</p>
                <div className="mt-4 flex items-center justify-between">
                  <span className="font-mono text-xs tracking-[0.25em] opacity-85">•••• 8207</span>
                  <QrCode className="h-4 w-4 opacity-85" aria-hidden="true" />
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Printer className="h-4 w-4 text-primary" aria-hidden="true" /> Print Queue
          </CardTitle>
          <CardDescription>
            Card PDFs are generated by the control center only — school servers cannot print directly.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center py-12"><Printer className="h-6 w-6 animate-pulse text-muted-foreground" aria-hidden="true" /></div>
          ) : requests.length === 0 ? (
            <div className="flex flex-col items-center py-12">
              <Printer className="h-12 w-12 text-muted-foreground mb-3 opacity-30" aria-hidden="true" />
              <p className="font-medium">No print requests</p>
              <p className="text-sm text-muted-foreground mt-1">
                Schools submit card print requests from the registrar NFC station; they appear here for approval.
              </p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Card Type</th>
                  <th className="px-4 py-3 font-medium">School</th>
                  <th className="px-4 py-3 font-medium">Reference</th>
                  <th className="px-4 py-3 font-medium">Notes</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Requested</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r: any) => (
                  <tr key={r.id} className="border-b last:border-0 hover:bg-muted/50">
                    <td className="px-4 py-3">
                      <TokenBadge variant={cardTypeVariant(r.card_type)}>{r.card_type}</TokenBadge>
                    </td>
                    <td className="px-4 py-3">{schoolName(r.school_id)}</td>
                    <td className="px-4 py-3 font-mono text-xs">{r.reference_id?.slice(0, 13)}…</td>
                    <td className="px-4 py-3 max-w-[180px] truncate text-muted-foreground" title={r.notes || undefined}>{r.notes || "—"}</td>
                    <td className="px-4 py-3"><TokenBadge variant={statusVariant(r.status)}>{r.status}</TokenBadge></td>
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap" title={r.created_at ? new Date(r.created_at).toLocaleString() : undefined}>
                      {timeAgo(r.created_at || r.requested_at)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        {r.status === "pending" && (
                          <>
                            <Button size="sm" variant="outline" className="text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10" onClick={() => process(r.id, "approve")} disabled={processMutation.isPending}>
                              <CheckCircle2 className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> Approve
                            </Button>
                            <Button size="sm" variant="outline" className="text-destructive border-destructive/30 hover:bg-destructive/10" onClick={() => process(r.id, "reject")} disabled={processMutation.isPending}>
                              <XCircle className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> Reject
                            </Button>
                          </>
                        )}
                        {(r.status === "approved" || r.status === "printed") && (
                          <>
                            <Button size="sm" variant="outline" onClick={() => downloadPdf(r.card_type, r.reference_id)}>
                              <Download className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> Card PDF
                            </Button>
                            {r.status === "approved" && (
                              <Button
                                size="sm"
                                variant="outline"
                                title="Mark as physically printed"
                                onClick={() => processLifecycle(r.id, "print")}
                                disabled={processMutation.isPending}
                              >
                                <PrinterCheck className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> Mark printed
                              </Button>
                            )}
                            <Button size="sm" variant="ghost" title="Card QR preview" onClick={() => window.open(`/api/v1/nfc/card-qr/${encodeURIComponent(r.reference_id)}`, "_blank")}>
                              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
