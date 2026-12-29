"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useLeaveRequests, useApproveLeaveRequest, useRejectLeaveRequest } from "@/hooks/queries"
import { StatusBadge } from "@/components/ui/status-badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Plus, Check, X, Loader2 } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "Leave Requests",
    subheading: "Manage employee leave requests.",
    allStatus: "All status",
    pending: "Pending",
    approved: "Approved",
    rejected: "Rejected",
    newRequest: "New Request",
    noRequests: "No leave requests found.",
    dateTo: "to",
    daysCount: "{count} days",
    approve: "Approve",
    reject: "Reject",
  },
  am: {
    heading: "የፈቃድ ጥያቄዎች",
    subheading: "የሰራተኛ ፈቃድ ጥያቄዎችን ያስተዳድሩ።",
    allStatus: "ሁሉም ሁኔታ",
    pending: "በመጠበቅ ላይ",
    approved: "ተፈቅዷል",
    rejected: "ውድቅ ተደርጓል",
    newRequest: "አዲስ ጥያቄ",
    noRequests: "ምንም የፈቃድ ጥያቄ አልተገኘም።",
    dateTo: "እስከ",
    daysCount: "{count} ቀናት",
    approve: "ፈቅድ",
    reject: "ውድቅ አድርግ",
  },
  om: {
    heading: "Gaaffiiwwan Boqonnaa",
    subheading: "Gaaffiiwwan boqonnaa hojjettootaa bulchaa.",
    allStatus: "Haala hunda",
    pending: "Eegaa jira",
    approved: "Hayyamameera",
    rejected: "Didameera",
    newRequest: "Gaaffii Haaraa",
    noRequests: "Gaaffiin boqonnaa hin argamne.",
    dateTo: "hanga",
    daysCount: "guyyaa {count}",
    approve: "Hayyami",
    reject: "Diddi",
  },
  ti: {
    heading: "ሕቶታት ፈቃድ",
    subheading: "ሕቶታት ፈቃድ ሰራሕተኛታት ኣካይድ።",
    allStatus: "ኩሉ ኩነታት",
    pending: "ኣብ ትጽቢት",
    approved: "ተፈቒዱ",
    rejected: "ተነጺጉ",
    newRequest: "ሓድሽ ሕቶ",
    noRequests: "ሕቶታት ፈቃድ ኣይተረኽቡን።",
    dateTo: "ክሳብ",
    daysCount: "{count} መዓልታት",
    approve: "ፍቐድ",
    reject: "ንጸግ",
  },
}

export default function LeaveRequestsPage() {
  const router = useRouter()
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [statusFilter, setStatusFilter] = useState("")
  const { data: requests, isLoading, refetch } = useLeaveRequests({ limit: 200, ...(statusFilter ? { status: statusFilter } : {}) } as any)
  const { mutateAsync: approveLeave } = useApproveLeaveRequest()
  const { mutateAsync: rejectLeave } = useRejectLeaveRequest()

  const handleAction = async (id: string, action: "approve" | "reject") => {
    try {
      if (action === "approve") await approveLeave(id)
      else await rejectLeave(id)
      refetch()
    } catch {}
  }

  const requestsList = requests || []

  const normalized = requestsList.map((r: any) => ({
    id: r.id,
    staff: r.staff_profile_id || "—",
    type: r.leave_type?.name || r.leave_type_id || "—",
    dates: `${r.start_date} ${t.dateTo} ${r.end_date}`,
    days: r.days || "—",
    status: r.status || "pending",
    reason: r.reason || "",
  }))

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t.heading}</h1>
          <p className="text-gray-600">{t.subheading}</p>
        </div>
        <div className="flex gap-2">
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 border rounded-lg text-sm">
            <option value="">{t.allStatus}</option>
            <option value="pending">{t.pending}</option>
            <option value="approved">{t.approved}</option>
            <option value="rejected">{t.rejected}</option>
          </select>
          <Button onClick={() => router.push("/hr/leave-requests/new")}>
            <Plus className="h-4 w-4 mr-1" /> {t.newRequest}
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-gray-400" /></div>
      ) : normalized.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-gray-500">{t.noRequests}</CardContent></Card>
      ) : (
        <div className="space-y-3">
          {normalized.map((r: any) => (
            <Card key={r.id}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3">
                      <span className="font-medium">{r.staff}</span>
                      <StatusBadge status={r.status} />
                    </div>
                    <p className="text-sm text-gray-500 mt-1">{r.type} — {r.dates} ({t.daysCount.replace("{count}", String(r.days))})</p>
                    {r.reason && <p className="text-xs text-gray-400 mt-0.5">{r.reason}</p>}
                  </div>
                  <div className="flex gap-2 shrink-0">
                    {r.status === "pending" && (
                      <>
                        <button onClick={() => handleAction(r.id, "approve")} aria-label={t.approve}
                          className="p-2 bg-green-50 text-green-700 rounded-lg hover:bg-green-100">
                          <Check className="h-4 w-4" />
                        </button>
                        <button onClick={() => handleAction(r.id, "reject")} aria-label={t.reject}
                          className="p-2 bg-red-50 text-red-700 rounded-lg hover:bg-red-100">
                          <X className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
