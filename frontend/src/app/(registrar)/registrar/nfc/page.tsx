"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { nfcV2Service } from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { CreditCard, CheckCircle, XCircle } from "lucide-react"
import { PageHeader } from "@/components/ui/page-header"
import { StatusBadge } from "@/components/ui/status-badge"
import { EmptyState } from "@/components/ui/empty-state"

interface RecentCard {
  card_type: string
  card_id: string
  reference_id: string
  card_uid: string
  card_tier: string
  status: string
  assigned_at: string | null
}

export default function NFCPage() {
  const [studentId, setStudentId] = useState("")
  const [cardUid, setCardUid] = useState("")
  const [assigning, setAssigning] = useState(false)
  const [validateUid, setValidateUid] = useState("")
  const [validationResult, setValidationResult] = useState<any>(null)
  const [validating, setValidating] = useState(false)
  const [recentAssignments, setRecentAssignments] = useState<RecentCard[]>([])
  const [loadingRecent, setLoadingRecent] = useState(true)

  const loadRecent = useCallback(async () => {
    try {
      const res = await nfcV2Service.listRecentCards(10)
      setRecentAssignments(res.data)
    } catch { /* permission or network — panel shows empty state */ }
    setLoadingRecent(false)
  }, [])

  useEffect(() => { loadRecent() }, [loadRecent])

  const doAssign = async () => {
    if (!studentId || !cardUid) { toast({ title: "Fill in student ID and card UID", variant: "destructive" }); return }
    setAssigning(true)
    try {
      await nfcV2Service.assignStudent({ student_id: studentId, card_uid: cardUid })
      toast({ title: "NFC card assigned" })
      setStudentId(""); setCardUid("")
      loadRecent()
    } catch (err: any) {
      toast({ title: "Assignment failed", description: err.response?.data?.detail || "Check card UID", variant: "destructive" })
    }
    setAssigning(false)
  }

  const doValidate = async () => {
    if (!validateUid) { toast({ title: "Enter a card UID to validate", variant: "destructive" }); return }
    setValidating(true)
    try {
      const res = await nfcV2Service.getStudentByCard(validateUid)
      setValidationResult({ valid: true, student_id: res.data.student_id, student_name: res.data.first_name + " " + res.data.last_name })
    } catch (err: any) {
      setValidationResult({ valid: false, error: err.response?.data?.detail || "Card not found or invalid" })
    }
    setValidating(false)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="NFC Card Management"
        description="Assign NFC cards to students, validate them at the gate, and review recent assignments."
      />
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><CreditCard className="h-5 w-5" /> Assign Card</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium">Student ID</label>
              <Input value={studentId} onChange={e => setStudentId(e.target.value)} placeholder="e.g. STU-001" />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium">Card UID</label>
              <Input value={cardUid} onChange={e => setCardUid(e.target.value)} placeholder="Scan or enter NFC card UID" />
            </div>
            <Button onClick={doAssign} disabled={assigning}>
              {assigning ? "Assigning..." : "Assign Card"}
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><CheckCircle className="h-5 w-5" /> Validate Card</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium">Card UID</label>
              <Input value={validateUid} onChange={e => setValidateUid(e.target.value)} placeholder="Enter card UID to validate" />
            </div>
            <Button onClick={doValidate} disabled={validating}>
              {validating ? "Validating..." : "Validate"}
            </Button>
            {validationResult && (
              <div className={`flex items-center gap-2 rounded-lg border p-3 text-sm ${validationResult.valid !== false ? "bg-green-50 border-green-200" : "bg-red-50 border-red-200"}`}>
                {validationResult.valid !== false ? (
                  <><CheckCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" /><span>Valid — assigned to {validationResult.student_name || validationResult.student_id}</span></>
                ) : (
                  <><XCircle className="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" /><span>{validationResult.error || "Invalid card"}</span></>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Recent Assignments</CardTitle>
            <Button variant="outline" size="sm" onClick={loadRecent} disabled={loadingRecent}>
              {loadingRecent ? "Loading..." : "Refresh"}
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {recentAssignments.length === 0 ? (
            <EmptyState
              variant={loadingRecent ? "loading" : "empty"}
              title={loadingRecent ? "Loading recent assignments" : "No cards assigned yet"}
              description={loadingRecent ? "Fetching the latest card assignments from the server…" : "Assign a card above — it will appear here after it is saved."}
            />
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="pb-3 font-medium">Type</th>
                  <th className="pb-3 font-medium">Reference</th>
                  <th className="pb-3 font-medium">Card UID (hashed)</th>
                  <th className="pb-3 font-medium">Status</th>
                  <th className="pb-3 font-medium">Assigned At</th>
                </tr>
              </thead>
              <tbody>
                {recentAssignments.map((a) => (
                  <tr key={`${a.card_type}-${a.card_id}`} className="border-b last:border-0">
                    <td className="py-3 capitalize">{a.card_type}</td>
                    <td className="py-3 font-mono text-xs">{a.reference_id}</td>
                    <td className="py-3 font-mono text-xs">{a.card_uid.slice(0, 16)}…</td>
                    <td className="py-3"><StatusBadge status={a.status} /></td>
                    <td className="py-3">{a.assigned_at ? new Date(a.assigned_at).toLocaleString() : "—"}</td>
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
