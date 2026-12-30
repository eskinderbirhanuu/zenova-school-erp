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
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "NFC Card Management",
    subtitle: "Assign NFC cards to students, validate them at the gate, and review recent assignments.",
    assignCard: "Assign Card",
    studentId: "Student ID",
    studentIdPlaceholder: "e.g. STU-001",
    cardUid: "Card UID",
    cardUidPlaceholder: "Scan or enter NFC card UID",
    assigning: "Assigning...",
    validateCard: "Validate Card",
    validateUidPlaceholder: "Enter card UID to validate",
    validating: "Validating...",
    validate: "Validate",
    validAssigned: "Valid — assigned to {name}",
    invalidCard: "Invalid card",
    recentAssignments: "Recent Assignments",
    loading: "Loading...",
    refresh: "Refresh",
    loadingRecent: "Loading recent assignments",
    noCards: "No cards assigned yet",
    loadingRecentDesc: "Fetching the latest card assignments from the server…",
    noCardsDesc: "Assign a card above — it will appear here after it is saved.",
    colType: "Type",
    colReference: "Reference",
    colUid: "Card UID (hashed)",
    colStatus: "Status",
    colAssignedAt: "Assigned At",
    fillFields: "Fill in student ID and card UID",
    assigned: "NFC card assigned",
    assignFailed: "Assignment failed",
    checkUid: "Check card UID",
    enterUid: "Enter a card UID to validate",
    notFound: "Card not found or invalid",
  },
  am: {
    title: "የNFC ካርድ አስተዳደር",
    subtitle: "የNFC ካርዶችን ለተማሪዎች ይስጡ፣ በበሩ ያረጋግጡ፣ እና የቅርብ ጊዜ ለዋጮችን ይመልከቱ።",
    assignCard: "ካርድ ስጥ",
    studentId: "የተማሪ መለያ",
    studentIdPlaceholder: "ለምሳሌ STU-001",
    cardUid: "የካርድ UID",
    cardUidPlaceholder: "የNFC ካርድ UID ይቃኙ ወይም ያስገቡ",
    assigning: "በመስጠት ላይ...",
    validateCard: "ካርድ አረጋግጥ",
    validateUidPlaceholder: "ለማረጋገጥ የካርድ UID ያስገቡ",
    validating: "በማረጋገጥ ላይ...",
    validate: "አረጋግጥ",
    validAssigned: "ትክክል — ለ{name} ተመድቧል",
    invalidCard: "ልክ ያልሆነ ካርድ",
    recentAssignments: "የቅርብ ጊዜ ለዋጮች",
    loading: "በመጫን ላይ...",
    refresh: "አድስ",
    loadingRecent: "የቅርብ ጊዜ ለዋጮችን በመጫን ላይ",
    noCards: "እስካሁን ምንም ካርድ አልተሰጠም",
    loadingRecentDesc: "ከአገልጋዩ የቅርብ ጊዜ የካርድ ለዋጮችን በማምጣት ላይ…",
    noCardsDesc: "ከላይ ካርድ ይስጡ — ከተቀመጠ በኋላ እዚህ ይታያል።",
    colType: "ዓይነት",
    colReference: "ማጣቀሻ",
    colUid: "የካርድ UID (የተሸፈነ)",
    colStatus: "ሁኔታ",
    colAssignedAt: "የተሰጠበት ጊዜ",
    fillFields: "የተማሪ መለያና የካርድ UID ይሙሉ",
    assigned: "የNFC ካርድ ተሰጥቷል",
    assignFailed: "ምደባው አልተሳካም",
    checkUid: "የካርድ UID ያረጋግጡ",
    enterUid: "ለማረጋገጥ የካርድ UID ያስገቡ",
    notFound: "ካርዱ አልተገኘም ወይም ልክ አይደለም",
  },
  om: {
    title: "Bulchiinsa Kaardii NFC",
    subtitle: "Kaardii NFC barattootaaf kennuuf, karra irratti mirkaneessuuf, fi kennoota dhiyoo ilaaluuf.",
    assignCard: "Kaardii Kenni",
    studentId: "ID Barataa",
    studentIdPlaceholder: "fkn STU-001",
    cardUid: "UID Kaardii",
    cardUidPlaceholder: "UID kaardii NFC iskaanii yookaan galchi",
    assigning: "Kennamaa jira...",
    validateCard: "Kaardii Mirkaneessi",
    validateUidPlaceholder: "Mirkaneessuuf UID kaardii galchi",
    validating: "Mirkaneessaa jira...",
    validate: "Mirkaneessi",
    validAssigned: "Sirrii — {name}ff kennamneera",
    invalidCard: "Kaardii sirrii hin taane",
    recentAssignments: "Kennoota Dhiyoo",
    loading: "Fe'aa jira...",
    refresh: "Haaromsi",
    loadingRecent: "Kennoota dhiyoo fe'aa jira",
    noCards: "Ammaaf kaardiin hin kennamne",
    loadingRecentDesc: "Kennoota kaardii dhiyoo sevaa irraa fidaa jira…",
    noCardsDesc: "Kaardii gubbaa kenni — yoo olkaa'ame booda asitti mul'ata.",
    colType: "Gosa",
    colReference: "Wabiinsa",
    colUid: "UID Kaardii (hash ta'e)",
    colStatus: "Haala",
    colAssignedAt: "Yeroo Kenname",
    fillFields: "ID barataa fi UID kaardii guuti",
    assigned: "Kaardiin NFC kennamneera",
    assignFailed: "Kenniinsi hin milkoofne",
    checkUid: "UID kaardii ilaali",
    enterUid: "Mirkaneessuuf UID kaardii galchi",
    notFound: "Kaardiin hin argamne yookaan sirrii hin taane",
  },
  ti: {
    title: "ምሕደራ ካርድ NFC",
    subtitle: "ካርድ NFC ንተማሃሮ ምሃብ፣ ኣብ ደገ ምርግጋጽ፣ ከምኡውን ናይ ቀረባ እዋን ምሃባት ምርኣይ።",
    assignCard: "ካርድ ሃብ",
    studentId: "መለለዪ ተማሃራይ",
    studentIdPlaceholder: "ኣብነት STU-001",
    cardUid: "UID ካርድ",
    cardUidPlaceholder: "UID ካርድ NFC ስካን ግበር ወይ ኣእቱ",
    assigning: "ኣብ ምሃብ...",
    validateCard: "ካርድ ኣረጋግጽ",
    validateUidPlaceholder: "ንምርግጋጽ UID ካርድ ኣእቱ",
    validating: "ኣብ ምርግጋጽ...",
    validate: "ኣረጋግጽ",
    validAssigned: "ትክክል — ን{name} ተሰዊሩ",
    invalidCard: "ዘይግቡእ ካርድ",
    recentAssignments: "ናይ ቀረባ እዋን ምሃባት",
    loading: "ኣብ ምጽዓን...",
    refresh: "ኣሓድስ",
    loadingRecent: "ናይ ቀረባ እዋን ምሃባት ኣብ ምጽዓን",
    noCards: "ክሳብ ሕጂ ዝተሃበ ካርድ የለን",
    loadingRecentDesc: "ናይ መወዳእታ ምሃባት ካርድ ካብ ሰርቨር ኣብ ምምጻእ…",
    noCardsDesc: "ኣብ ላዕሊ ካርድ ሃብ — ምስ ተዓቀበ ኣብዚ ይኸውን።",
    colType: "ዓይነት",
    colReference: "መወከሲ",
    colUid: "UID ካርድ (ዝተሓሸወ)",
    colStatus: "ኩነታት",
    colAssignedAt: "ዝተሃበሉ እዋን",
    fillFields: "መለለዪ ተማሃራይን UID ካርድን ምልኡ",
    assigned: "ካርድ NFC ተሃቢቡ",
    assignFailed: "ምሃብ ኣይተኻእለን",
    checkUid: "UID ካርድ ኣረጋግጽ",
    enterUid: "ንምርግጋጽ UID ካርድ ኣእቱ",
    notFound: "ካርድ ኣይተረኽበን ወይ ዘይግቡእ",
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

export default function NFCPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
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
    if (!studentId || !cardUid) { toast({ title: t.fillFields, variant: "destructive" }); return }
    setAssigning(true)
    try {
      await nfcV2Service.assignStudent({ student_id: studentId, card_uid: cardUid })
      toast({ title: t.assigned })
      setStudentId(""); setCardUid("")
      loadRecent()
    } catch (err: any) {
      toast({ title: t.assignFailed, description: err.response?.data?.detail || t.checkUid, variant: "destructive" })
    }
    setAssigning(false)
  }

  const doValidate = async () => {
    if (!validateUid) { toast({ title: t.enterUid, variant: "destructive" }); return }
    setValidating(true)
    try {
      const res = await nfcV2Service.getStudentByCard(validateUid)
      setValidationResult({ valid: true, student_id: res.data.student_id, student_name: res.data.first_name + " " + res.data.last_name })
    } catch (err: any) {
      setValidationResult({ valid: false, error: err.response?.data?.detail || t.notFound })
    }
    setValidating(false)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.title}
        description={t.subtitle}
      />
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><CreditCard className="h-5 w-5" /> {t.assignCard}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium">{t.studentId}</label>
              <Input value={studentId} onChange={e => setStudentId(e.target.value)} placeholder={t.studentIdPlaceholder} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium">{t.cardUid}</label>
              <Input value={cardUid} onChange={e => setCardUid(e.target.value)} placeholder={t.cardUidPlaceholder} />
            </div>
            <Button onClick={doAssign} disabled={assigning}>
              {assigning ? t.assigning : t.assignCard}
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><CheckCircle className="h-5 w-5" /> {t.validateCard}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium">{t.cardUid}</label>
              <Input value={validateUid} onChange={e => setValidateUid(e.target.value)} placeholder={t.validateUidPlaceholder} />
            </div>
            <Button onClick={doValidate} disabled={validating}>
              {validating ? t.validating : t.validate}
            </Button>
            {validationResult && (
              <div className={`flex items-center gap-2 rounded-lg border p-3 text-sm ${validationResult.valid !== false ? "bg-green-50 border-green-200" : "bg-red-50 border-red-200"}`}>
                {validationResult.valid !== false ? (
                  <><CheckCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" /><span>{t.validAssigned.replace("{name}", validationResult.student_name || validationResult.student_id)}</span></>
                ) : (
                  <><XCircle className="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" /><span>{validationResult.error || t.invalidCard}</span></>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>{t.recentAssignments}</CardTitle>
            <Button variant="outline" size="sm" onClick={loadRecent} disabled={loadingRecent}>
              {loadingRecent ? t.loading : t.refresh}
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {recentAssignments.length === 0 ? (
            <EmptyState
              variant={loadingRecent ? "loading" : "empty"}
              title={loadingRecent ? t.loadingRecent : t.noCards}
              description={loadingRecent ? t.loadingRecentDesc : t.noCardsDesc}
            />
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
