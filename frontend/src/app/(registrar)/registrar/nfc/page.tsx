"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PageHeader } from "@/components/ui/page-header"
import { EmptyState } from "@/components/ui/empty-state"
import { StatusBadge } from "@/components/ui/status-badge"
import { nfcV2Service } from "@/services/api"
import { useStudents } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import { CreditCard, CheckCircle, XCircle, Search, RefreshCw, Printer } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "NFC Card Requests",
    description: "Registrar requests an NFC card; the Control Center printing team writes the card and assigns the UID.",
    requestCard: "Request NFC Card",
    student: "Student",
    searchStudent: "Search student by name or ID...",
    selectStudent: "Select a student",
    request: "Send NFC request",
    requesting: "Sending...",
    requests: "NFC / Card Request Status",
    validateCard: "Validate Card (read only)",
    validate: "Validate",
    validating: "Checking...",
    cardUid: "Card UID",
    validAssigned: "Card is valid — assigned to {name}",
    invalidCard: "Card is not assigned or invalid",
    enterUid: "Enter a card UID",
    recentAssignments: "Recent Card Assignments",
    refresh: "Refresh",
    loading: "Loading...",
    noCards: "No cards assigned yet",
    noCardsDesc: "The printing team's assignments appear here.",
    colType: "Type", colReference: "Reference", colUid: "Card UID", colStatus: "Status", colAssignedAt: "Assigned",
    enterStudent: "Select a student first",
    sent: "NFC card request sent to the Control Center printing team",
    failed: "Could not send the request",
    noRequests: "No print requests yet",
    note: "Only the Control Center printing team can write NFC cards and assign UIDs.",
  },
  am: {
    title: "የNFC ካርድ ጥያቄዎች",
    description: "ሬጅስትራሩ የNFC ካርድ ጥያቄ ይልካል፤ የኮንትሮል ሴንተር ፕሪንቲንግ ቡድን ካርዱን ጽፎ UID ይሰይማል።",
    requestCard: "የNFC ካርድ ጠይቅ",
    student: "ተማሪ",
    searchStudent: "ተማሪ በስም ወይም በመለያ ፈልግ...",
    selectStudent: "ተማሪ ይምረጡ",
    request: "የNFC ጥያቄ ላክ",
    requesting: "በመላክ ላይ...",
    requests: "የNFC / ካርድ ጥያቄ ሁኔታ",
    validateCard: "ካርድ አረጋግጥ (ንባብ ብቻ)",
    validate: "አረጋግጥ",
    validating: "በመፈተሽ ላይ...",
    cardUid: "የካርድ UID",
    validAssigned: "ካርዱ ትክክል ነው — የተመደበው ለ {name}",
    invalidCard: "ካርዱ አልተመደበም ወይም ትክክል አይደለም",
    enterUid: "የካርድ UID ያስገቡ",
    recentAssignments: "የቅርብ ካርድ ምዝገባዎች",
    refresh: "አድስ",
    loading: "በመጫን ላይ...",
    noCards: "እስካሁን ካርድ አልተመደበም",
    noCardsDesc: "የፕሪንቲንግ ቡድኑ ምዝገባዎች እዚህ ይታያሉ።",
    colType: "ዓይነት", colReference: "ማጣቀሻ", colUid: "የካርድ UID", colStatus: "ሁኔታ", colAssignedAt: "የተመደበበት",
    enterStudent: "መጀመሪያ ተማሪ ይምረጡ",
    sent: "የNFC ካርድ ጥያቄ ወደ ኮንትሮል ሴንተር ፕሪንቲንግ ቡድን ተልኳል",
    failed: "ጥያቄውን መላክ አልተቻለም",
    noRequests: "እስካሁን የማተም ጥያቄ የለም",
    note: "NFC ካርድ የመጻፍና UID የመስየም ሥልጣን ያለው የኮንትሮል ሴንተር ፕሪንቲንግ ቡድን ብቻ ነው።",
  },
}

interface RecentCard {
  card_type: string
  card_id: string
  reference_id: string
  card_uid: string
  card_tier: string
  status: string
  assigned_at: string | null
}

export default function RegistrarNfcPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang) as typeof COPY.en
  const { data: students = [] } = useStudents({ page_size: 200 })

  const [query, setQuery] = useState("")
  const [selectedStudent, setSelectedStudent] = useState("")
  const [requesting, setRequesting] = useState(false)

  const [validateUid, setValidateUid] = useState("")
  const [validationResult, setValidationResult] = useState<any>(null)
  const [validating, setValidating] = useState(false)

  const [recentAssignments, setRecentAssignments] = useState<RecentCard[]>([])
  const [loadingRecent, setLoadingRecent] = useState(true)
  const [requests, setRequests] = useState<any[]>([])

  const loadRecent = useCallback(async () => {
    setLoadingRecent(true)
    try {
      const res = await nfcV2Service.listRecentCards(10)
      setRecentAssignments((res.data as any) || [])
    } catch {
      setRecentAssignments([])
    } finally { setLoadingRecent(false) }
  }, [])

  const loadRequests = useCallback(async () => {
    try {
      const res = await nfcV2Service.listPrintRequests()
      setRequests(res.data || [])
    } catch { setRequests([]) }
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- mount-only fetch; the loaders flip their loading flag before awaiting.
  useEffect(() => { loadRecent(); loadRequests() }, [loadRecent, loadRequests])

  const filteredStudents = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = (students || []).filter((s: any) => s.status !== "transferred" && s.status !== "withdrawn")
    if (!q) return list
    return list.filter((s: any) =>
      `${s.first_name} ${s.middle_name || ""} ${s.last_name} ${s.student_id}`.toLowerCase().includes(q),
    )
  }, [students, query])

  const selected = useMemo(
    () => (students || []).find((s: any) => s.id === selectedStudent),
    [students, selectedStudent],
  )

  const doRequest = async () => {
    if (!selectedStudent) {
      toast({ title: t.enterStudent, variant: "destructive" })
      return
    }
    setRequesting(true)
    try {
      await nfcV2Service.createPrintRequest({ card_type: "student", reference_id: selectedStudent } as any)
      toast({ title: t.sent })
      setSelectedStudent("")
      loadRequests()
    } catch (err: any) {
      toast({ title: t.failed, description: err?.response?.data?.detail, variant: "destructive" })
    } finally { setRequesting(false) }
  }

  const doValidate = async () => {
    if (!validateUid.trim()) { toast({ title: t.enterUid, variant: "destructive" }); return }
    setValidating(true)
    try {
      const res = await nfcV2Service.getStudentByCard(validateUid.trim())
      setValidationResult({ valid: true, student_id: res.data.student_id, student_name: `${res.data.first_name} ${res.data.last_name}` })
    } catch (err: any) {
      setValidationResult({ valid: false, error: err?.response?.data?.detail || t.invalidCard })
    }
    setValidating(false)
  }

  const studentLabel = (refId: string) => {
    const s: any = (students || []).find((st: any) => st.id === refId)
    return s ? `${s.first_name} ${s.last_name} (${s.student_id})` : refId
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t.title} description={t.description} />

      <div className="flex items-start gap-2 rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-primary">
        <Printer className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{t.note}</span>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><CreditCard className="h-5 w-5" /> {t.requestCard}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.searchStudent} className="pl-9" />
            </div>
            <select
              aria-label={t.student}
              value={selectedStudent}
              onChange={(e) => setSelectedStudent(e.target.value)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="">{t.selectStudent}</option>
              {filteredStudents.map((s: any) => (
                <option key={s.id} value={s.id}>{s.first_name} {s.last_name} — {s.student_id}</option>
              ))}
            </select>
            {selected && (
              <p className="text-xs text-muted-foreground">
                {t.student}: {(selected as any).first_name} {(selected as any).last_name} ({(selected as any).student_id})
              </p>
            )}
            <Button onClick={doRequest} disabled={requesting || !selectedStudent}>
              {requesting ? t.requesting : t.request}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><CheckCircle className="h-5 w-5" /> {t.validateCard}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="validate-uid">{t.cardUid}</label>
              <Input id="validate-uid" value={validateUid} onChange={(e) => setValidateUid(e.target.value)} placeholder="04:A2:..." />
            </div>
            <Button onClick={doValidate} disabled={validating}>
              {validating ? t.validating : t.validate}
            </Button>
            {validationResult && (
              <div className={`flex items-center gap-2 rounded-lg border p-3 text-sm ${validationResult.valid ? "bg-green-50 border-green-200" : "bg-red-50 border-red-200"}`}>
                {validationResult.valid ? (
                  <><CheckCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    <span>{t.validAssigned.replace("{name}", validationResult.student_name || validationResult.student_id)}</span></>
                ) : (
                  <><XCircle className="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
                    <span>{validationResult.error || t.invalidCard}</span></>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>{t.requests}</CardTitle>
          <Button variant="outline" size="sm" onClick={loadRequests}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> {t.refresh}
          </Button>
        </CardHeader>
        <CardContent>
          {requests.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.noRequests}</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="pb-2 font-medium">{t.student}</th>
                  <th className="pb-2 font-medium">{t.colType}</th>
                  <th className="pb-2 font-medium">{t.colStatus}</th>
                  <th className="pb-2 font-medium">{t.colAssignedAt}</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r: any) => (
                  <tr key={r.id} className="border-b last:border-0">
                    <td className="py-2.5">{studentLabel(r.reference_id)}</td>
                    <td className="py-2.5 text-xs capitalize">{r.card_type}</td>
                    <td className="py-2.5"><StatusBadge status={r.status} /></td>
                    <td className="py-2.5 text-xs text-muted-foreground">
                      {r.created_at ? new Date(r.created_at).toLocaleString() : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>{t.recentAssignments}</CardTitle>
          <Button variant="outline" size="sm" onClick={loadRecent} disabled={loadingRecent}>
            {loadingRecent ? t.loading : t.refresh}
          </Button>
        </CardHeader>
        <CardContent>
          {recentAssignments.length === 0 ? (
            <EmptyState variant={loadingRecent ? "loading" : "empty"} title={loadingRecent ? t.loading : t.noCards}
              description={loadingRecent ? t.loading : t.noCardsDesc} />
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="pb-3 font-medium">{t.colType}</th>
                  <th className="pb-3 font-medium">{t.colReference}</th>
                  <th className="pb-3 font-medium">{t.colUid}</th>
                  <th className="pb-3 font-medium">{t.colStatus}</th>
                  <th className="pb-3 font-medium">{t.colAssignedAt}</th>
                </tr>
              </thead>
              <tbody>
                {recentAssignments.map((a) => (
                  <tr key={`${a.card_type}-${a.card_id}`} className="border-b last:border-0">
                    <td className="py-3 capitalize">{a.card_type}</td>
                    <td className="py-3 font-mono text-xs">{studentLabel(a.reference_id)}</td>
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
