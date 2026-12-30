"use client"

/**
 * Director approvals inbox — the short "what needs my decision today" list.
 * Currently: pending leave requests with inline approve/reject. Additional
 * approval queues (grades, transfers) can register here later without
 * changing the dashboard layout.
 */

import { useState } from "react"
import Link from "next/link"
import { useLeaveRequests, useApproveLeaveRequest, useRejectLeaveRequest } from "@/hooks/queries"
import { StatusBadge } from "@/components/ui/status-badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { toast } from "@/hooks/use-toast"
import { Check, X, ClipboardCheck, Loader2, ArrowRight } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Approvals inbox",
    description: "Decisions waiting for you",
    allRequests: "All requests",
    nothing: "Nothing to approve",
    nothingDescription: "Leave requests and other queues will appear here when they need your decision.",
    staffMember: "Staff member",
    request: "Request",
    leave: "leave",
    days: "{count} day(s)",
    leaveApproved: "Leave approved",
    leaveRejected: "Leave rejected",
    actionFailed: "Action failed",
    approve: "Approve",
    reject: "Reject",
  },
  am: {
    title: "የማጽደቂያ መግቢያ",
    description: "ለእርስዎ የሚጠብቁ ውሳኔዎች",
    allRequests: "ሁሉም ጥያቄዎች",
    nothing: "የሚጸድቅ ነገር የለም",
    nothingDescription: "የፈቃድ ጥያቄዎችና ሌሎች ወረፊዎች ውሳኔዎን ሲፈልጉ እዚህ ይታያሉ።",
    staffMember: "ሰራተኛ",
    request: "ጥያቄ",
    leave: "ፈቃድ",
    days: "{count} ቀን",
    leaveApproved: "ፈቃዱ ጸድቋል",
    leaveRejected: "ፈቃዱ ውድቅ ተደርጓል",
    actionFailed: "ተግባሩ አልተሳካም",
    approve: "አጽድቅ",
    reject: "ውድቅ አድርግ",
  },
  om: {
    title: "Sanduuqa Eeyyamoota",
    description: "Murtoowwan si eeggatan",
    allRequests: "Gaaffiiwwan hunda",
    nothing: "Kan eeyyamamu hin jiru",
    nothingDescription: "Gaaffiiwwan boqonnaa fi tarreewwan biroo yeroo murtii kee barbaadan asitti mul'atu.",
    staffMember: "Hojjetaa",
    request: "Gaaffii",
    leave: "boqonnaa",
    days: "guyyaa {count}",
    leaveApproved: "Boqonnaan eeyyamameera",
    leaveRejected: "Boqonnaan didameera",
    actionFailed: "Gochaan hin milkoofne",
    approve: "Mirkaneessi",
    reject: "Didi",
  },
  ti: {
    title: "ሳጹን መጽደቂ",
    description: "ንዓኻ ዝጽበዩ ውሳነታት",
    allRequests: "ኩሎም ሕቶታት",
    nothing: "ዝጸድቕ የለን",
    nothingDescription: "ናይ ፈቃድ ሕቶታትን ካልኦት ወረፎታትን ውሳኔኻ ምስ ዝደልዩ ኣብዚ ክትርአዩ እዮም።",
    staffMember: "ሰራሕተኛ",
    request: "ሕቶ",
    leave: "ፈቃድ",
    days: "{count} መዓልቲ",
    leaveApproved: "ፈቃድ ተጸዲቑ",
    leaveRejected: "ፈቃድ ተነጺጉ",
    actionFailed: "ተግባር ኣይተዓወተን",
    approve: "ኣጽድቕ",
    reject: "ንጸግ",
  },
}

export function ApprovalsInbox() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [busyId, setBusyId] = useState<string | null>(null)
  const { data: requests, isLoading } = useLeaveRequests({ status: "pending", limit: 5 } as any)
  const { mutateAsync: approveLeave } = useApproveLeaveRequest()
  const { mutateAsync: rejectLeave } = useRejectLeaveRequest()

  const pending = (requests || []).slice(0, 5)

  const act = async (id: string, action: "approve" | "reject") => {
    setBusyId(id)
    try {
      if (action === "approve") await approveLeave(id)
      else await rejectLeave(id)
      toast({ title: action === "approve" ? t.leaveApproved : t.leaveRejected })
    } catch (err: any) {
      toast({ title: err.response?.data?.detail || t.actionFailed, variant: "destructive" })
    }
    setBusyId(null)
  }

  return (
    <Card className="h-full">
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5" /> {t.title}
          </CardTitle>
          <CardDescription>{t.description}</CardDescription>
        </div>
        <Link href="/hr/leave-requests" className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1">
          {t.allRequests} <ArrowRight className="h-3 w-3" />
        </Link>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : pending.length === 0 ? (
          <EmptyState
            title={t.nothing}
            description={t.nothingDescription}
          />
        ) : (
          <ul className="space-y-2">
            {pending.map((r: any) => (
              <li key={r.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {r.staff_profile_id ? t.staffMember : t.request} · {r.leave_type?.name || r.leave_type_id || t.leave}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {r.start_date} → {r.end_date}
                    {r.days ? ` · ${t.days.replace("{count}", String(r.days))}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <StatusBadge status={r.status || "pending"} />
                  <Button size="sm" variant="outline" disabled={busyId === r.id} onClick={() => act(r.id, "approve")} aria-label={t.approve}>
                    {busyId === r.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5 text-emerald-600" />}
                  </Button>
                  <Button size="sm" variant="ghost" disabled={busyId === r.id} onClick={() => act(r.id, "reject")} aria-label={t.reject}>
                    <X className="h-3.5 w-3.5 text-red-600" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
