"use client"

import { useState } from "react"
import { PageHeader } from "@/components/ui/page-header"
import { KPICard } from "@/components/ui/kpi-card"
import { TokenBadge } from "@/components/ui/token-badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { useNfcPrintRequests, useNfcProcessPrintRequest, useSchoolLookup } from "@/hooks/queries"
import { nfcV2Service } from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { Printer, Clock, CheckCircle2, XCircle, Download, QrCode, PrinterCheck } from "lucide-react"
import { timeAgo } from "@/lib/time-ago"
import { useLanguage } from "@/lib/i18n"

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

// Audience tier identity comes from design tokens (--tier-* in globals.css), not raw palette classes.
const CARD_TYPE_DESIGNS = [
  {
    key: "student",
    label: "Student Card",
    audience: "Student",
    tagline: "Scholar tier — library, cafeteria, attendance",
    tier: "--tier-student",
  },
  {
    key: "parent",
    label: "Parent Card",
    audience: "Parent",
    tagline: "Guardian tier — pickup authorization & wallet",
    tier: "--tier-parent",
  },
  {
    key: "staff",
    label: "Teacher / Staff Card",
    audience: "Staff",
    tagline: "Staff tier — staff rooms & privileged access",
    tier: "--tier-staff",
  },
  {
    key: "employee",
    label: "ZENOVA Employee Card",
    audience: "Employee",
    tagline: "Corporate tier — ZENOVA staff & corporate sites",
    tier: "--tier-employee",
  },
] as const

export default function SuperAdminCardPrint() {
  const { t } = useLanguage()
  const [statusFilter, setStatusFilter] = useState<string | undefined>()
  const { data: rawRequests, isLoading } = useNfcPrintRequests(statusFilter)
  const processMutation = useNfcProcessPrintRequest()
  const { data: schools = [] } = useSchoolLookup()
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
        title: action === "approve" ? t("Print approved") : t("Print rejected"),
        description: action === "approve"
          ? t("The card PDF is now ready to download and print.")
          : t("The print request was rejected."),
      })
    } catch (err: any) {
      toast({ title: t("Error"), description: err.response?.data?.detail || err.message, variant: "destructive" })
    }
  }

  const processLifecycle = async (requestId: string, action: "print") => {
    try {
      await processMutation.mutateAsync({ requestId, action })
      toast({ title: t("Marked as printed"), description: t("The request moved to the printed archive.") })
    } catch (err: any) {
      toast({ title: t("Error"), description: err.response?.data?.detail || err.message, variant: "destructive" })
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
      toast({ title: t("Card PDF downloaded"), description: t("Send it to the card printer.") })
    } catch (err: any) {
      toast({ title: t("Download failed"), description: err.response?.data?.detail || err.message, variant: "destructive" })
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Card Printing")}
        description={t("Control-center-only card production — schools request, ZENOVA approves and prints")}
      />

      <div className="grid gap-4 md:grid-cols-4">
        <KPICard title={t("Pending")} value={counts.pending} icon={Clock} iconColor={counts.pending > 0 ? "text-amber-600" : undefined} />
        <KPICard title={t("Approved")} value={counts.approved} icon={CheckCircle2} iconColor="text-emerald-600" />
        <KPICard title={t("Printed")} value={counts.printed} icon={Printer} />
        <KPICard title={t("Rejected")} value={counts.rejected} icon={XCircle} iconColor={counts.rejected > 0 ? "text-red-600 dark:text-red-400" : undefined} />
      </div>

      <div className="flex gap-2 flex-wrap">
        {[undefined, "pending", "approved", "printed", "rejected"].map((s) => (
          <Button key={s ?? "all"} variant={statusFilter === s ? "default" : "outline"} size="sm" onClick={() => setStatusFilter(s)}>
            {s ? t(s) : t("All")}
          </Button>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t("Card Designs by Audience")}</CardTitle>
          <CardDescription>
            {t("Every printed card follows its tier design — schools may override colors per school via card design settings; PDFs are produced here only.")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CARD_TYPE_DESIGNS.map((d) => (
              <div
                key={d.key}
                className="relative overflow-hidden rounded-2xl p-5 text-white ring-1 ring-inset ring-foreground/10 shadow-[0_20px_40px_-24px_hsl(0_0%_0%/0.8)]"
                style={{
                  background: `linear-gradient(155deg, hsl(var(${d.tier}) / 0.95) 0%, hsl(var(${d.tier}) / 0.72) 50%, hsl(var(${d.tier}) / 0.5) 100%)`,
                }}
              >
                <div
                  className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full ring-1 ring-inset ring-white/10"
                  aria-hidden="true"
                />
                <div
                  className="pointer-events-none absolute -right-6 -top-6 h-32 w-32 rounded-full ring-1 ring-inset ring-white/10"
                  aria-hidden="true"
                />
                <div className="relative flex items-center justify-between">
                  <span className="rounded-full bg-black/25 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.16em] text-white ring-1 ring-inset ring-white/20">
                    {t(d.audience)}
                  </span>
                  <span className="text-[10px] font-semibold uppercase tracking-[0.3em] text-white/90">ZENOVA</span>
                </div>
                <p className="relative mt-8 text-base font-semibold tracking-tight">{t(d.label)}</p>
                <p className="relative mt-1 text-[11px] leading-snug text-white/80">{t(d.tagline)}</p>
                <div className="relative mt-6 flex items-center justify-between border-t border-white/15 pt-3">
                  <span className="font-mono text-xs tabular-nums tracking-[0.25em] text-white/90">•••• 8207</span>
                  <QrCode className="h-4 w-4 text-white/85" aria-hidden="true" />
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Printer className="h-4 w-4 text-primary" aria-hidden="true" /> {t("Print Queue")}
          </CardTitle>
          <CardDescription>
            {t("Card PDFs are generated by the control center only — school servers cannot print directly.")}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center py-12"><Printer className="h-6 w-6 animate-pulse text-muted-foreground" aria-hidden="true" /></div>
          ) : requests.length === 0 ? (
            <div className="flex flex-col items-center py-12">
              <Printer className="h-12 w-12 text-muted-foreground mb-3 opacity-30" aria-hidden="true" />
              <p className="font-medium">{t("No print requests")}</p>
              <p className="text-sm text-muted-foreground mt-1">
                {t("Schools submit card print requests from the registrar NFC station; they appear here for approval.")}
              </p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-4 py-3 font-medium">{t("Card Type")}</th>
                  <th className="px-4 py-3 font-medium">{t("School")}</th>
                  <th className="px-4 py-3 font-medium">{t("Reference")}</th>
                  <th className="px-4 py-3 font-medium">{t("Notes")}</th>
                  <th className="px-4 py-3 font-medium">{t("Status")}</th>
                  <th className="px-4 py-3 font-medium">{t("Requested")}</th>
                  <th className="px-4 py-3 font-medium text-right">{t("Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r: any) => (
                  <tr key={r.id} className="border-b last:border-0 hover:bg-muted/50">
                    <td className="px-4 py-3">
                      <TokenBadge variant={cardTypeVariant(r.card_type)}>{t(r.card_type)}</TokenBadge>
                    </td>
                    <td className="px-4 py-3">{schoolName(r.school_id)}</td>
                    <td className="px-4 py-3 font-mono text-xs">{r.reference_id?.slice(0, 13)}…</td>
                    <td className="px-4 py-3 max-w-[180px] truncate text-muted-foreground" title={r.notes || undefined}>{r.notes || "—"}</td>
                    <td className="px-4 py-3"><TokenBadge variant={statusVariant(r.status)}>{t(r.status)}</TokenBadge></td>
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap" title={r.created_at ? new Date(r.created_at).toLocaleString() : undefined}>
                      {timeAgo(r.created_at || r.requested_at, t)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        {r.status === "pending" && (
                          <>
                            <Button size="sm" variant="outline" className="text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10" onClick={() => process(r.id, "approve")} disabled={processMutation.isPending}>
                              <CheckCircle2 className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> {t("Approve")}
                            </Button>
                            <Button size="sm" variant="outline" className="text-destructive border-destructive/30 hover:bg-destructive/10" onClick={() => process(r.id, "reject")} disabled={processMutation.isPending}>
                              <XCircle className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> {t("Reject")}
                            </Button>
                          </>
                        )}
                        {(r.status === "approved" || r.status === "printed") && (
                          <>
                            <Button size="sm" variant="outline" onClick={() => downloadPdf(r.card_type, r.reference_id)}>
                              <Download className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> {t("Card PDF")}
                            </Button>
                            {r.status === "approved" && (
                              <Button
                                size="sm"
                                variant="outline"
                                title={t("Mark as physically printed")}
                                onClick={() => processLifecycle(r.id, "print")}
                                disabled={processMutation.isPending}
                              >
                                <PrinterCheck className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> {t("Mark printed")}
                              </Button>
                            )}
                            <Button size="sm" variant="ghost" title={t("Card QR preview")} onClick={() => window.open(`/api/v1/nfc/card-qr/${encodeURIComponent(r.reference_id)}`, "_blank")}>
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
