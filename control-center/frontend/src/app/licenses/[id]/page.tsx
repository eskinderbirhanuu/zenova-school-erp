"use client"

import { maskLicenseKey } from "../../../lib/mask";
import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, Key, ShieldCheck } from "lucide-react"
import { AppShell } from "../../components/AppShell"
import { LoginScreen } from "../../components/LoginScreen"
import { ConfirmModal, useConfirm } from "../../components/ConfirmModal"
import { useAuth } from "../../hooks/useAuth"
import { useDialogA11y } from "../../hooks/useDialogA11y"
import { useToast } from "../../components/Toast"
import { pick, useLang } from "@/lib/i18n"

interface License {
  id: number
  customer_id: number
  license_key: string
  license_type: string
  plan: string
  seats: number
  status: string
  // Server-derived: a stored "active" row past its expiry reads "expired".
  effective_status: string
  expires_at: string
  issued_at: string
  activated_at: string
  last_validated: string
  revoked_at: string
  notes: string
}

interface AuditEvent {
  id: number
  actor: string
  action: string
  entity_type: string
  entity_id: number
  detail: string
  created_at: string
}

const COPY = {
  en: {
    title: "License Details", subtitle: "Status, lifecycle actions, and audit history",
    notFound: "License not found", notFoundBody: "This license may have been deleted or the link is incorrect.",
    back: "Back to Licenses", details: "License Details",
    school: "School", issued: "Issued", activated: "Activated", expires: "Expires",
    lastValidated: "Last validated", revoked: "Revoked", notes: "Notes",
    lifecycle: "Lifecycle Actions", activate: "Activate", activateTitle: "License activated",
    activateBody: "Validation is enabled again.",
    expiredNote: "This licence is past its expiry date, so the school cannot validate it. Renew to set a new expiry date.",
    suspend: "Suspend License", suspendTitle: "Suspend license?",
    suspendBody: "Suspension stops validation for this school immediately (propagated to the license server). You can re-activate later.",
    suspended: "License suspended", notified: "The license server was notified.",
    revoke: "Revoke License", revokeTitle: "Revoke license?",
    revokeBody: "Revocation is permanent and cannot be undone. The school will lose access immediately and the license server will reject the key.",
    revokeConfirm: "Revoke permanently", revokedTitle: "License revoked",
    operationFailed: "Operation failed", serverUnreachable: "The license server may be unreachable.",
    renewalFailed: "Renewal failed", renewalFailedBody: "Check the expiry date and server connection.",
    renewed: "License renewed", newExpiry: "New expiry: {date}",
    renew: "Renew", renewedButton: "Renew License", renewTitle: "Renew license",
    renewDesc: "Current expiry: {date}. Expired licenses are re-activated on renewal.",
    newExpiryDate: "New expiry date", cancel: "Cancel",
    auditHistory: "License Audit History", noAudit: "No audit events",
    noAuditDesc: "State changes for this license appear here, newest first.",
    time: "Time", action: "Action", detail: "Detail",
    renewExtend: "Renew / Extend Expiry",
    stateNote: "All state changes are recorded in the Control Center audit log and propagated to the license server, which is the validation authority.",
    seats: "{n} seats", schoolFallback: "School #{id}", loading: "Loading",
    reveal: "Reveal key", revealTitle: "Confirm your password to show the licence key",
    revealHint: "Enter your own password. This is recorded in the audit log.",
    revealFailed: "Could not reveal the key", revealDenied: "Your team cannot view licence keys.",
    copyKey: "Copy key", keyCopied: "Key copied", copyManual: "Copy manually (select the text and press Ctrl+C)",
    hideKey: "Hide key",
    handover: "Handover sheet", handoverHint: "Opens a printable sheet (print or save as PDF).",
    reissue: "Re-issue key", reissueTitle: "Re-issue this licence key?",
    reissueBody: "A new key is issued and the old key stops working. Copy the new key now.",
    reissued: "Licence re-issued",
  },
  am: {
    title: "የፍቃድ ዝርዝር", subtitle: "ሁኔታ፣ የሕይወት ዑደት እርምጃዎችና የኦዲት ታሪክ",
    notFound: "ፍቃዱ አልተገኘም", notFoundBody: "ተሰርዞ ሊሆን ይችላል ወይም አገናኙ ትክክል አይደለም።",
    back: "ወደ ፍቃዶች ተመለስ", details: "የፍቃድ ዝርዝር",
    school: "ትምህርት ቤት", issued: "የተሰጠበት", activated: "የነቃበት", expires: "የሚያልቅበት",
    lastValidated: "የመጨረሻ ማረጋገጫ", revoked: "የተሰረዘበት", notes: "ማስታወሻ",
    lifecycle: "የሕይወት ዑደት እርምጃዎች", activate: "አንቃ", activateTitle: "ፍቃድ ተነቅቷል",
    activateBody: "ማረጋገጫ እንደገና ተጀምሯል።",
    expiredNote: "ይህ ፍቃድ ጊዜው አልፏል፤ ትምህርት ቤቱ ማረጋገጥ አይችልም። አዲስ ማብቂያ ለማስገባት ያድሱ።",
    suspend: "ፍቃድ አቁም", suspendTitle: "ፍቃዱን ያቁሙ?",
    suspendBody: "ማቆም ለዚህ ትምህርት ቤት ማረጋገጫን ወዲያውኑ ያቆማል (ወደ ፍቃድ አገልጋዩ ይላካል)። በኋላ እንደገና ማንቃት ይችላሉ።",
    suspended: "ፍቃድ ተቋሟል", notified: "የፍቃድ አገልጋዩ ተመስጥቷል።",
    revoke: "ፍቃድ ሰርዝ", revokeTitle: "ፍቃዱን ይሰርዙ?",
    revokeBody: "መሰረዝ ቋሚ ነው፤ መመለስ አይቻልም። ትምህርት ቤቱ ወዲያውኑ መዳረሻውን ያጣል፤ የፍቃድ አገልጋዩም ቁልፉን ውድቅ ያደርጋል።",
    revokeConfirm: "ለዘላለም ሰርዝ", revokedTitle: "ፍቃድ ተሰርዟል",
    operationFailed: "ክንውኑ አልተሳካም", serverUnreachable: "የፍቃድ አገልጋዩ ላይደረስበት ሊሆን ይችላል።",
    renewalFailed: "ማደስ አልተሳካም", renewalFailedBody: "የማብቂያ ቀኑንና ግንኙነቱን ያረጋግጡ።",
    renewed: "ፍቃድ ታድሷል", newExpiry: "አዲስ ማብቂያ፦ {date}",
    renew: "አድስ", renewedButton: "ፍቃድ አድስ", renewTitle: "ፍቃድ አድስ",
    renewDesc: "አሁናዊ ማብቂያ፦ {date}። ያለፈባቸው ፍቃዶች በማደስ ይነቃሉ።",
    newExpiryDate: "አዲስ የማብቂያ ቀን", cancel: "ተወው",
    auditHistory: "የፍቃድ ኦዲት ታሪክ", noAudit: "የኦዲት ክስተት የለም",
    noAuditDesc: "የዚህ ፍቃድ ሁኔታ ለውጦች እዚህ ይታያሉ፤ አዲሱ መጀመሪያ።",
    time: "ሰዓት", action: "እርምጃ", detail: "ዝርዝር",
    renewExtend: "አድስ / ማብቂያ ያራዝሙ",
    stateNote: "ሁሉም የሁኔታ ለውጦች በቁጥጥር ማዕከል ኦዲት መዝገብ ውስጥ ይመዘገባሉ እና ወደ ፍቃድ አገልጋዩ ይላካሉ፤ እሱም የማረጋገጫ ባለስልጣን ነው።",
    seats: "{n} ወንበሮች", schoolFallback: "ትምህርት ቤት #{id}", loading: "በመጫን ላይ",
    reveal: "ቁልፉን አሳይ", revealTitle: "የፍቃድ ቁልፉን ለማሳየት የይለፍ ቃልዎን አረጋግጡ",
    revealHint: "የራስዎን የይለፍ ቃል ያስገቡ። ይህ በኦዲት ምዝግብ ውስጥ ይመዘገባል።",
    revealFailed: "ቁልፉን ማሳየት አልተቻለም", revealDenied: "የቲምዎ ፍቃድ ቁልፎችን ማየት አይችልም።",
    copyKey: "ቁልፉን ቅዳ", keyCopied: "ቁልፉ ተቀድቷል", copyManual: "በእጅ ቅዳ (ጽሑፉን መርጠው Ctrl+C ይጫኑ)",
    hideKey: "ቁልፉን ደብቅ",
    handover: "የማስረከቢያ ሰነድ", handoverHint: "ሊታተም የሚችል ሰነድ ይከፍታል (አትም ወይም PDF አስቀምጥ)።",
    reissue: "ቁልፉን ቀይር", reissueTitle: "የዚህን ፍቃድ ቁልፍ በአዲስ መቀየር?",
    reissueBody: "አዲስ ቁልፍ ይፈጠራል፤ የቀድሞውም ይሠራ ያቆማል። አዲሱን ቁልፍ አሁን ቅዳው።",
    reissued: "ፍቃዱ በአዲስ ተቀይሯል",
  },
  om: {
    title: "Bal'ina Eeyyamaa", subtitle: "Haala, gochawwan jireenyaa fi seenaa odiitii",
    notFound: "Eeyyamni hin argamne", notFoundBody: "Haqamee ta'uu danda'a yookaan liinkiin sirrii miti.",
    back: "Gara Eeyyamaa deebi'i", details: "Bal'ina Eeyyamaa",
    school: "Mana Barnootaa", issued: "Kennames", activated: "Bansame", expires: "Dhumu",
    lastValidated: "Mirkanaa'e dhumaa", revoked: "Haqame", notes: "Yaadannoo",
    lifecycle: "Gochawwan Jireenyaa", activate: "Bansi", activateTitle: "Eeyyamni banameera",
    activateBody: "Mirkaneessuun irra deebi'ee eegaleera.",
    expiredNote: "Eeyyamni kun guyyaa dhumaa darbee jira; mana barnootaa mirkaneessuu hin danda'u. Guyyaa haaraa galchuuf haaromsi.",
    suspend: "Eeyyama dhaabsi", suspendTitle: "Eeyyama dhaabsisuu?",
    suspendBody: "Dhaabsisuun mana barnootaa kanaaf mirkaneessuu battalumatti dhaabsisa (seervara eeyyamaatti ergama). Booda deebi'ii banuu dandeessa.",
    suspended: "Eeyyamni dhaabbateera", notified: "Seervarri eeyyamaa beeksifameera.",
    revoke: "Eeyyama haqu", revokeTitle: "Eeyyama haquu?",
    revokeBody: "Haquun dhaabbataa dha; hin deebi'u. Mana barnootaa battalumatti dhaqqabama dhaba, seervarri eeyyamaa furtuu ni didda.",
    revokeConfirm: "Dhaabbataatti haqu", revokedTitle: "Eeyyamni haqameera",
    operationFailed: "Gochuun hin milkoofne", serverUnreachable: "Seervarri eeyyamaa hin dhaqqabamu ta'a.",
    renewalFailed: "Haaromsuun hin milkoofne", renewalFailedBody: "Guyyaa dhumaa fi walitti hidhamiinsa ilaalaa.",
    renewed: "Eeyyamni haaromfame", newExpiry: "Dhumti haaraan: {date}",
    renew: "Haaromsi", renewedButton: "Eeyyama haaromsi", renewTitle: "Eeyyama haaromsi",
    renewDesc: "Dhumti ammaa: {date}. Eeyyamni darbe haaromsuun ni banama.",
    newExpiryDate: "Guyyaa dhumaa haaraa", cancel: "Dhiisi",
    auditHistory: "Seenaa Odiitii Eeyyamaa", noAudit: "Taatteen odiitii hin jiru",
    noAuditDesc: "Jijjiiramni haala eeyyama kanaa asitti mul'ata, haaraan dursa.",
    time: "Yeroo", action: "Gocha", detail: "Bal'ina",
    renewExtend: "Haaromsi / Dhumaa dheeressi",
    stateNote: "Jijjiiramni haala hunda galmee odiitii Giddu-gala To'annoo keessatti galmeeffamee gara seervara eeyyamaatti ergama; isaantu aangoo mirkaneessaa dha.",
    seats: "Teessuma {n}", schoolFallback: "Mana barnootaa #{id}", loading: "Fe'aa jira",
    reveal: "Furtuu agarsiisi", revealTitle: "Furtuu eeyyamaa agarsiisuuf jecha jecha darbii kee mirkaneessi",
    revealHint: "Jecha darbii kee galchi. Kun galmee odiitiitti ni galmaa'a.",
    revealFailed: "Furtuu agarsiisuu hin danda'amne", revealDenied: "Gareen kee furtuu eeyyamaa ilaaluu hin danda'u.",
    copyKey: "Furtuu garagalchi", keyCopied: "Furtuun garagalfameera", copyManual: "Harkaan garagalchi (barruu filadhuuti Ctrl+C tuqi)",
    hideKey: "Furtuu dhoksi",
    handover: "Waraqaa dabarsaa", handoverHint: "Waraqaa maxxansamu banata (maxxansi ykn PDF akkaataa kuusi).",
    reissue: "Furtuu jijjiiri", reissueTitle: "Furtuu eeyyamaa kana jijjiiruu?",
    reissueBody: "Furtuun haaraan uumama; kan durii hojii dhaaba. Furtuu haaraa amma garagalchi.",
    reissued: "Eeyyamni haara'eera"
  },

  ti: {
    title: "ዝርዝር ፍቓድ", subtitle: "ኩነታት፣ ተግባራት ዑደት ህይወትን ታሪኽ ኦዲትን",
    notFound: "ፍቓድ ኣይተረኽበን", notFoundBody: "እዚ ፍቓድ ተጠፊኡ ክኸውን ይኽእል ወይ ሊንኩ ቅኑዕ ኣይኮነን።",
    back: "ናብ ፍቓዳት ተመለስ", details: "ዝርዝር ፍቓድ",
    school: "ቤት ትምህርቲ", issued: "ዝተውሃበ", activated: "ዝተነቒሐ", expires: "ዝውዳእ",
    lastValidated: "ናይ መወዳእታ ምርግጋጽ", revoked: "ዝተሰረዘ", notes: "መተሓሳሰቢ",
    lifecycle: "ተግባራት ዑደት ህይወት", activate: "ኣነቓቕሕ", activateTitle: "ፍቓድ ተነቒሑ",
    activateBody: "ምርግጋጽ እንደገና ተኸፊቱ።",
    expiredNote: "እዚ ፍቓድ ዕለት መወዳእታኡ ሓሊፉ፣ ስለዚ ቤት ትምህርቲ ክረጋግጾ ኣይክእልን። ሓድሽ ዕለት መወዳእታ ንምውሳን ኣሓድስ።",
    suspend: "ፍቓድ ኣገድፍ", suspendTitle: "ፍቓድ ክግደፍ?",
    suspendBody: "ምግዳፍ ንዚ ቤት ትምህርቲ ምርግጋጽ ብቕድሚ የግድፍ (ናብ ኣገልጋሊ ፍቓድ ይመሓላለፍ)። ድሕሪ ግዜ መሊስኩም ክተነቓቕሕዎ ትኽእሉ።",
    suspended: "ፍቓድ ተገዲፉ", notified: "ኣገልጋሊ ፍቓድ ተሓቢሩ።",
    revoke: "ፍቓድ ስረዝ", revokeTitle: "ፍቓድ ክስረዝ?",
    revokeBody: "ምስራዝ ቀዋሚ እዩ ክሕወስ ኣይከኣልን። ቤት ትምህርቲ ብቕድሚ መእተዊኡ ክጠፍኦ እዩ፣ ኣገልጋሊ ፍቓድ እውን መፍትሕ ክነጽጎ እዩ።",
    revokeConfirm: "ንሓዋሩ ስረዝ", revokedTitle: "ፍቓድ ተሰሪዙ",
    operationFailed: "ክንውን ፈሺሉ", serverUnreachable: "ኣገልጋሊ ፍቓድ ክበጽሖ ኣይከኣልን ይኸውን።",
    renewalFailed: "ምሕዳስ ፈሺሉ", renewalFailedBody: "ዕለት መወዳእታን ርክብ ኣገልጋልን ኣረጋግጹ።",
    renewed: "ፍቓድ ተሓዲሱ", newExpiry: "ሓድሽ መወዳእታ: {date}",
    renew: "ኣሓድስ", renewedButton: "ፍቓድ ኣሓድስ", renewTitle: "ፍቓድ ኣሓድስ",
    renewDesc: "ህሉው መወዳእታ: {date}። ዝተወዳኡ ፍቓዳት ብምሕዳስ ይነቓቕሑ።",
    newExpiryDate: "ሓድሽ ዕለት መወዳእታ", cancel: "ሰርዝ",
    auditHistory: "ታሪኽ ኦዲት ፍቓድ", noAudit: "ክስተት ኦዲት የለን",
    noAuditDesc: "ለውጥታት ኩነታት ናዚ ፍቓድ ኣብዚ ይርአዩ፣ ዝሓደሱ ቀዳማይ።",
    time: "ሰዓት", action: "ተግባር", detail: "ዝርዝር",
    reveal: "መፍትሕ ኣርኢ", revealTitle: "ንመፍትሕ ፍቓድ ንምርኣይ ቃል መሕለፊኹም ኣረጋግጹ",
    revealHint: "ባዕልኹም ቃል መሕለፊ የእትዉ። እዚ ኣብ መዝገብ ኦዲት ይመዝገብ።",
    revealFailed: "መፍትሕ ምርኣይ ኣይተኻእለን", revealDenied: "ጋንታኹም መፍትሕ ፍቓድ ክርኢ ኣይክእልን።",
    copyKey: "መፍትሕ ቅዳሕ", keyCopied: "መፍትሕ ተቐዲሑ", copyManual: "ብኢድ ቅዳሕ (ጽሑፉ ምረጹ፣ Ctrl+C ጠውቑ)",
    hideKey: "መፍትሕ ሕባእ",
    handover: "ወረቐት ምርኮስ", handoverHint: "ክሕተም ዝኽእል ወረቐት ይኸፍት (ሕተም ወይ PDF ኣቐምጥ)።",
    reissue: "መፍትሕ ቀይር", reissueTitle: "መፍትሕ እዚ ፍቓድ ክቅየር?",
    reissueBody: "ሓድሽ መፍትሕ ይፍጠር፤ እቲ ዝጸንሐ ከይደገም ይቋረጽ። ነቲ ሓድሽ መፍትሕ ሕጂ ቅዳሕ።",
    reissued: "ፍቓድ ብሓድሽ ተቐይሩ",
    renewExtend: "ኣሓድስ / መወዳእታ ኣርዝም",
    stateNote: "ኩሎም ለውጥታት ኩነታት ኣብ መዝገብ ኦዲት ማእከል ቁጥጥር ይመዝገቡ፣ ናብ ኣገልጋሊ ፍቓድ ይመሓላለፉ፣ ንሱ ድማ ባለስልጣን ምርግጋጽ እዩ።",
    seats: "{n} ቦታታት", schoolFallback: "ቤት ትምህርቲ #{id}", loading: "ይጽዕን",
  },
}

function LicenseDetailContent() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const params = useParams<{ id: string }>()
  const id = params?.id
  const { apiFetch } = useAuth()
  const { showToast } = useToast()
  const confirm = useConfirm()
  const [license, setLicense] = useState<License | null>(null)
  const [customerName, setCustomerName] = useState("")
  const [audit, setAudit] = useState<AuditEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [showRenew, setShowRenew] = useState(false)
  const [renewDate, setRenewDate] = useState("")
  const [revealedKey, setRevealedKey] = useState("")
  const [showReveal, setShowReveal] = useState(false)
  const [revealPassword, setRevealPassword] = useState("")
  const [revealBusy, setRevealBusy] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)

  const closeReveal = () => {
    setShowReveal(false)
    setRevealPassword("")
  }

  const submitReveal = async () => {
    if (!id || !revealPassword) return
    setRevealBusy(true)
    const res = await apiFetch(`/licenses/${id}/reveal`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: revealPassword }),
    })
    setRevealBusy(false)
    if (res && res.__error) {
      const raw = String(res.detail || "")
      showToast({
        type: "error",
        title: t.revealFailed,
        message: raw.includes("team") ? t.revealDenied : raw || t.revealFailed,
      })
      return
    }
    if (res?.license_key) {
      setRevealedKey(res.license_key)
      setCopyFailed(false)
      closeReveal()
    }
  }

  const openHandover = () => {
    if (!revealedKey || !license) return
    const w = window.open("", "_blank", "width=800,height=900")
    if (!w) return
    const esc = (v: string) => v.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c] || c))
    w.document.write(`<!doctype html><html><head><meta charset="utf-8" /><title>ZENOVA handover</title>
      <style>body{font-family:system-ui,sans-serif;padding:32px;line-height:1.5}
      h1{font-size:20px}table{border-collapse:collapse;width:100%;margin-top:16px}
      td,th{border:1px solid #ccc;padding:8px;text-align:left;font-size:13px}
      code{font-family:ui-monospace,monospace;font-size:12px;word-break:break-all}</style></head><body>
      <h1>ZENOVA — licence handover</h1>
      <table>
        <tr><th>School</th><td>${esc(customerName || `#${license.customer_id}`)}</td></tr>
        <tr><th>School id</th><td>${license.customer_id}</td></tr>
        <tr><th>Licence key</th><td><code>${esc(revealedKey)}</code></td></tr>
        <tr><th>Plan / seats</th><td>${esc(license.plan)} · ${license.seats}</td></tr>
        <tr><th>Expires</th><td>${license.expires_at ? new Date(license.expires_at).toLocaleString() : "—"}</td></tr>
        <tr><th>Authority</th><td>${esc(typeof window !== "undefined" ? window.location.origin : "")}</td></tr>
      </table>
      <p style="margin-top:24px;font-size:12px;color:#555">Install command and support contact: docs/CUSTOMER.md on the ZENOVA server. Keep this sheet safe — anyone holding the key can activate a school.</p>
      </body></html>`)
    w.document.close()
    w.focus()
    w.print()
  }

  const reissueKey = async () => {
    if (!id) return
    const res = await apiFetch(`/licenses/${id}/reissue`, { method: "POST" })
    if (res && res.__error) {
      showToast({ type: "error", title: t.operationFailed, message: parseError(res.detail, t.serverUnreachable) })
      return
    }
    if (res?.license_key) {
      setRevealedKey(res.license_key)
      showToast({ type: "success", title: t.reissued, message: t.reissueBody })
    }
    load()
  }

  // Copy must work over plain http too: navigator.clipboard only exists in a
  // secure context, so fall back to execCommand on a hidden selected textarea.
  const copyKey = async () => {
    const key = revealedKey
    if (!key) return
    let ok = false
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(key)
        ok = true
      }
    } catch {
      ok = false
    }
    if (!ok) {
      try {
        const ta = document.createElement("textarea")
        ta.value = key
        ta.setAttribute("readonly", "")
        ta.style.position = "fixed"
        ta.style.top = "0"
        ta.style.opacity = "0"
        document.body.appendChild(ta)
        ta.select()
        ok = document.execCommand("copy")
        document.body.removeChild(ta)
      } catch {
        ok = false
      }
    }
    if (ok) showToast({ type: "success", title: t.keyCopied, message: key })
    else setCopyFailed(true)
  }

  const load = useCallback(async () => {
    if (!id) return
    setLoading(true)
    const [l, a] = await Promise.all([
      apiFetch(`/licenses/${id}`),
      apiFetch("/licenses/audit?limit=200"),
    ])
    if (l && !l.__error) {
      setLicense(l)
      const c = await apiFetch(`/customers/${l.customer_id}`)
      if (c && !c.__error) setCustomerName(c.name)
    } else {
      showToast({ type: "error", title: t.notFound, message: t.notFoundBody })
    }
    if (a && !a.__error) {
      setAudit((a.events || []).filter((e: AuditEvent) => e.entity_type === "license" && String(e.entity_id) === String(id)))
    }
    setLoading(false)
  }, [apiFetch, id, showToast])

  useEffect(() => { load() }, [load])

  const parseError = (raw: unknown, fallback: string) => {
    try { return JSON.parse(String(raw)).detail || fallback } catch { return fallback }
  }

  const post = async (path: string, successTitle: string, successMessage: string) => {
    if (!id) return
    const res = await apiFetch(`/licenses/${id}/${path}`, { method: "POST" })
    if (res && res.__error) {
      showToast({ type: "error", title: t.operationFailed, message: parseError(res.detail, t.serverUnreachable) })
      return
    }
    showToast({ type: "success", title: successTitle, message: successMessage })
    load()
  }

  const renew = async () => {
    if (!id || !renewDate) { setShowRenew(false); return }
    setShowRenew(false)
    const res = await apiFetch(`/licenses/${id}/renew`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expires_at: new Date(`${renewDate}T23:59:59`).toISOString() }),
    })
    if (res && res.__error) {
      showToast({ type: "error", title: t.renewalFailed, message: parseError(res.detail, t.renewalFailedBody) })
      return
    }
    showToast({ type: "success", title: t.renewed, message: t.newExpiry.replace("{date}", renewDate) })
    load()
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="skeleton h-8 w-48" />
        <div className="skeleton h-48" />
      </div>
    )
  }

  if (!license) {
    return (
      <div className="card">
        <div className="empty-state">
          <Key className="empty-state-icon" />
          <p className="empty-state-title">{t.notFound}</p>
          <p className="empty-state-desc">{t.notFoundBody}</p>
          <Link href="/licenses" className="btn btn-secondary">{t.back}</Link>
        </div>
      </div>
    )
  }

  const eff = license.effective_status || license.status
  const statusOk = ["active", "expired", "suspended", "revoked", "pending"].includes(eff)

  return (
    <div className="space-y-6">
      <div>
        <Link href="/licenses" className="mb-3 inline-flex items-center gap-2 text-body-sm text-slate-500 hover:text-brand-600 dark:text-slate-400">
          <ArrowLeft className="h-4 w-4" /> {t.back}
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="break-all text-h3 font-mono">{revealedKey || maskLicenseKey(license.license_key)}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {revealedKey ? (
                <>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={copyKey}>{t.copyKey}</button>
                  <button type="button" className="btn btn-secondary btn-sm" title={t.handoverHint} onClick={openHandover}>{t.handover}</button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => { setRevealedKey(""); setCopyFailed(false) }}
                  >
                    {t.hideKey}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setShowReveal(true)}
                  disabled={!statusOk}
                >
                  {t.reveal}
                </button>
              )}
            </div>
            {copyFailed && revealedKey && (
              <p className="mt-2 text-body-sm text-amber-600 dark:text-amber-400">{t.copyManual}</p>
            )}
            {showReveal && (
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <label className="text-body-sm text-slate-600 dark:text-slate-400">
                  {t.revealHint}
                  <input
                    type="password"
                    className="input mt-1 w-56"
                    autoFocus
                    value={revealPassword}
                    aria-label={t.revealTitle}
                    onChange={(e) => setRevealPassword(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") submitReveal() }}
                  />
                </label>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={submitReveal}
                  disabled={revealBusy || !revealPassword}
                >
                  {t.revealTitle}
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={closeReveal}>
                  {t.cancel}
                </button>
              </div>
            )}
            <p className="mt-0.5 text-body-sm text-slate-500 dark:text-slate-400">
              <span className="capitalize">{license.license_type}</span> · <span className="capitalize">{license.plan}</span> · {t.seats.replace("{n}", String(license.seats))}
            </p>
          </div>
          <span className={`status-badge ${statusOk ? `status-${eff}` : "status-inactive"}`}>{eff}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card">
          <div className="card-header"><h2 className="text-h4">{t.details}</h2></div>
          <div className="card-body">
            <dl className="space-y-3 text-body-sm">
              <Row label={t.school}>
                <Link href={`/customers/${license.customer_id}`} className="text-brand-600 hover:text-brand-700 dark:text-brand-400">
                  {customerName || t.schoolFallback.replace("{id}", String(license.customer_id))}
                </Link>
              </Row>
              <Row label={t.issued}>{license.issued_at ? new Date(license.issued_at).toLocaleString() : "—"}</Row>
              <Row label={t.activated}>{license.activated_at ? new Date(license.activated_at).toLocaleString() : "—"}</Row>
              <Row label={t.expires}>{license.expires_at ? new Date(license.expires_at).toLocaleString() : "—"}</Row>
              {license.last_validated && <Row label={t.lastValidated}>{new Date(license.last_validated).toLocaleString()}</Row>}
              {license.revoked_at && <Row label={t.revoked}>{new Date(license.revoked_at).toLocaleString()}</Row>}
              {license.notes && <Row label={t.notes}>{license.notes}</Row>}
            </dl>
          </div>
        </div>

        <div className="card">
          <div className="card-header"><h2 className="text-h4">{t.lifecycle}</h2></div>
          <div className="card-body space-y-2">
            {(eff === "pending" || eff === "suspended") && (
              <button className="btn btn-primary w-full" onClick={() => post("activate", t.activateTitle, t.activateBody)}>
                {t.activate}
              </button>
            )}
            {eff === "expired" && (
              <p className="text-body-sm text-slate-600 dark:text-slate-400">
                {t.expiredNote}
              </p>
            )}
            {eff === "active" && (
              <button
                className="btn btn-secondary w-full"
                onClick={() => confirm.open(t.suspendTitle, t.suspendBody,
                  () => post("suspend", t.suspended, t.notified),
                  { variant: "warning", confirmText: t.suspend })}
              >{t.suspend}</button>
            )}
            <button className="btn btn-secondary w-full" onClick={() => { setRenewDate(""); setShowRenew(true) }}>
              {t.renewExtend}
            </button>
            {license.status !== "revoked" && (
              <button
                className="btn btn-danger w-full"
                onClick={() => confirm.open(t.revokeTitle, t.revokeBody,
                  () => post("revoke", t.revokedTitle, t.notified),
                  { variant: "danger", confirmText: t.revokeConfirm })}
              >{t.revoke}</button>
            )}
            <p className="pt-2 text-caption text-slate-500 dark:text-slate-400">
              {t.stateNote}
            </p>
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="card-header">
          <h2 className="text-h4 flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-brand-600" /> {t.auditHistory}</h2>
        </div>
        {audit.length === 0 ? (
          <div className="empty-state">
            <p className="empty-state-title">{t.noAudit}</p>
            <p className="empty-state-desc">{t.noAuditDesc}</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-700/50">
            {audit.map(e => (
              <li key={e.id} className="flex items-start justify-between gap-4 px-5 py-3">
                <div className="min-w-0">
                  <p className="text-body-sm">
                    <span className="font-medium text-slate-900 dark:text-white">{e.action}</span>
                    {e.detail && <span className="ml-2 text-slate-500 dark:text-slate-400">{e.detail}</span>}
                  </p>
                  <p className="text-caption text-slate-400">{e.actor} · {new Date(e.created_at).toLocaleString()}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmModal
        isOpen={confirm.isOpen} onClose={confirm.close} onConfirm={confirm.onConfirm}
        title={confirm.title} message={confirm.message}
        confirmText={confirm.confirmText} cancelText={confirm.cancelText} variant={confirm.variant}
      />

      {showRenew && (
        <RenewLicenseModal
          currentExpiry={license.expires_at}
          renewDate={renewDate}
          onDateChange={setRenewDate}
          onClose={() => setShowRenew(false)}
          onRenew={renew}
        />
      )}
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="shrink-0 text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="text-right break-words text-slate-900 dark:text-white">{children}</dd>
    </div>
  )
}

function RenewLicenseModal({ currentExpiry, renewDate, onDateChange, onClose, onRenew }: {
  currentExpiry: string | null
  renewDate: string
  onDateChange: (v: string) => void
  onClose: () => void
  onRenew: () => void
}) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const dialogRef = useDialogA11y<HTMLDivElement>(true, onClose)
  return (
    <div className="fixed inset-0 z-[500] flex items-center justify-center p-4 animate-fade-in">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm animate-fade-in" onClick={onClose} />
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="renew-modal-title" aria-describedby="renew-modal-desc" tabIndex={-1} className="relative w-full max-w-md card p-6 animate-scale-in">
        <h3 id="renew-modal-title" className="text-h4">{t.renewTitle}</h3>
        <p id="renew-modal-desc" className="mt-1.5 text-body-sm text-slate-600 dark:text-slate-400">
          {t.renewDesc.replace("{date}", currentExpiry ? new Date(currentExpiry).toLocaleDateString() : "—")}
        </p>
        <label className="form-label mt-4" htmlFor="renew-date">{t.newExpiryDate} <span className="text-error-500" aria-hidden="true">*</span></label>
        <input id="renew-date" className="form-input" type="date" value={renewDate} onChange={e => onDateChange(e.target.value)} />
        <div className="mt-5 flex justify-end gap-3">
          <button className="btn btn-secondary" onClick={onClose}>{t.cancel}</button>
          <button className="btn btn-primary" onClick={onRenew} disabled={!renewDate}>{t.renewedButton}</button>
        </div>
      </div>
    </div>
  )
}

export default function LicenseDetailPage() {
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
      <LicenseDetailContent />
    </AppShell>
  )
}
