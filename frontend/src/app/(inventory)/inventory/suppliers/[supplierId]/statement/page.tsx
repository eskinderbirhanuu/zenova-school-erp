"use client"

import { useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, Ban, Banknote, Download, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { usePaySupplier, useSupplierStatement, useVoidSupplierPayment } from "@/hooks/queries"
import api from "@/services/api"
import { formatCurrency } from "@/lib/currency"
import { toast } from "@/hooks/use-toast"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    nothingToPay: "Nothing to pay",
    nothingToPayDesc: "Enter an amount for at least one purchase order.",
    paymentRecorded: "Payment {number} recorded",
    paymentRecordedDesc: "{amount} across {count} PO(s) — AP journal entry posted",
    paymentFailed: "Payment failed",
    paymentVoided: "Payment {number} voided",
    paymentVoidedDesc: "Reversal entry {entry} posted — {count} allocation(s) unwound",
    voidFailed: "Void failed", exportFailed: "Export failed",
    backToApAging: "Back to AP aging", recordPayment: "Record payment",
    exportExcel: "Export Excel", printStatement: "Print statement",
    supplier: "Supplier", statementAsOf: "statement as of {date}",
    outstandingBalance: "Outstanding balance", contact: "Contact",
    statementTitle: "Statement of account",
    statementDesc: "Goods received increase the balance; payments reduce it. Oldest entries first.",
    colDate: "Date", colDescription: "Description", colType: "Type", colAmount: "Amount",
    received: "Received", paid: "Paid", voidAction: "Void",
    loadError: "Could not load the statement.",
    noActivity: "No activity",
    noActivityDesc: "Nothing has been received from or paid to this supplier yet.",
    totalReceived: "Total received", totalPaid: "Total paid", outstanding: "Outstanding",
    current030: "Current (0-30d)", days3190: "31-90 days", days90plus: "90+ days",
    voidTitle: "Void payment {number}",
    voidDesc: "Voiding {amount} re-opens the settled purchase orders, posts a balanced Dr Cash / Cr AP reversal entry, and records the void on the audit trail. This cannot be undone.",
    confirmVoid: "Void payment",
    reasonLabel: "Reason (recorded on the audit trail)",
    reasonPlaceholder: "e.g. duplicated entry, wrong bank account",
    payTitle: "Pay supplier — {name}",
    payDesc: "One payment, allocated across the open purchase orders below. Each allocation may not exceed that PO's outstanding balance; a single balanced Dr AP / Cr Cash entry is posted.",
    confirmRecordPayment: "Record payment — {amount}",
    noOpenPos: "No open purchase orders — nothing to settle.",
    receivedLine: "received {received} · outstanding {outstanding}",
    settleAll: "Settle all outstanding", total: "Total:",
    method: "Method", cash: "Cash", bankTransfer: "Bank transfer", cheque: "Cheque", mobileMoney: "Mobile money",
    paymentDate: "Payment date", referenceOptional: "Reference (optional)",
    refPlaceholder: "e.g. cheque #4521",
  },
  am: {
    nothingToPay: "የሚከፈል ነገር የለም",
    nothingToPayDesc: "ቢያንስ ለአንድ የግዢ ትዕዛዝ መጠን ያስገቡ።",
    paymentRecorded: "ክፍያ {number} ተመዝግቧል",
    paymentRecordedDesc: "{amount} በ{count} ትዕዛዞች ላይ — የAP ማስታወሻ ገብቷል",
    paymentFailed: "ክፍያው አልተሳካም",
    paymentVoided: "ክፍያ {number} ተሰርዟል",
    paymentVoidedDesc: "የመመለሻ ማስታወሻ {entry} ገብቷል — {count} ክፍፍሎች ተቀልብሰዋል",
    voidFailed: "ስረዛው አልተሳካም", exportFailed: "ወደ ውጭ ማስተላለፍ አልተሳካም",
    backToApAging: "ወደ AP ዕዳ ማስታወሻ ተመለስ", recordPayment: "ክፍያ መዝግብ",
    exportExcel: "Excel ወደ ውጭ ላክ", printStatement: "ማስታወሻ አትም",
    supplier: "አቅራቢ", statementAsOf: "ማስታወሻ እስከ {date}",
    outstandingBalance: "ቀሪ ሂሳብ", contact: "እውቂያ",
    statementTitle: "የሂሳብ ማስታወሻ",
    statementDesc: "የተቀበሉት ዕቃ ቀሪ ሂሳብን ይጨምራል፤ ክፍያዎች ይቀንሳሉ። በጣም የቆዩ ግቤቶች መጀመሪያ።",
    colDate: "ቀን", colDescription: "መግለጫ", colType: "ዓይነት", colAmount: "መጠን",
    received: "ተቀብለዋል", paid: "ተከፍሏል", voidAction: "ስርዝ",
    loadError: "ማስታወሻውን መጫን አልተሳካም።",
    noActivity: "እንቅስቃሴ የለም",
    noActivityDesc: "እስካሁን ከዚህ አቅራቢ የተቀበሉት ወይም የከፈሉት ነገር የለም።",
    totalReceived: "ጠቅላላ የተቀበሉት", totalPaid: "ጠቅላላ የተከፈለ", outstanding: "ቀሪ",
    current030: "አሁን (0-30ቀን)", days3190: "31-90 ቀናት", days90plus: "90+ ቀናት",
    voidTitle: "ክፍያ {number} ስርዝ",
    voidDesc: "{amount} መሰረዝ የተከፈሉትን የግዢ ትዕዛዞች መልሶ ይከፍታል፣ ሚዛናዊ የDr Cash / Cr AP መመለሻ ማስታወሻ ይመዘግባል፣ እና ስረዛውን በኦዲት መዝገብ ላይ ይመዘግባል። ይህ መመለስ አይቻልም።",
    confirmVoid: "ክፍያ ስርዝ",
    reasonLabel: "ምክንያት (በኦዲት መዝገብ ላይ ይመዘገባል)",
    reasonPlaceholder: "ለምሳሌ፦ የተደጋገመ ግቤት፣ የተሳሳተ የባንክ ሂሳብ",
    payTitle: "አቅራቢውን ክፈል — {name}",
    payDesc: "አንድ ክፍያ፣ ከታች ባሉት ክፍት የግዢ ትዕዛዞች ላይ ይከፋፈላል። እያንዳንዱ ክፍፍል የዚያን ትዕዛዝ ቀሪ ሂሳብ ማለፍ አይችልም፤ አንድ ሚዛናዊ የDr AP / Cr Cash ግቤት ይመዘገባል።",
    confirmRecordPayment: "ክፍያ መዝግብ — {amount}",
    noOpenPos: "ክፍት የግዢ ትዕዛዞች የሉም — የሚከፈል ነገር የለም።",
    receivedLine: "የተቀበለው {received} · ቀሪ {outstanding}",
    settleAll: "ሁሉንም ቀሪ ክፈል", total: "ጠቅላላ፦",
    method: "ዘዴ", cash: "ጥሬ ገንዘብ", bankTransfer: "የባንክ ዝውውር", cheque: "ቼክ", mobileMoney: "የሞባይል ገንዘብ",
    paymentDate: "የክፍያ ቀን", referenceOptional: "ማጠቃለያ (አማራጭ)",
    refPlaceholder: "ለምሳሌ፦ ቼክ #4521",
  },
  om: {
    nothingToPay: "Wanti kaffalamu hin jiru",
    nothingToPayDesc: "Yoo xiqqaate ajaja bittaa tokkoof baay'ina galchaa.",
    paymentRecorded: "Kaffaltiin {number} galmaa'eera",
    paymentRecordedDesc: "{amount} ajajoota {count} irratti — galmeen AP galmaa'eera",
    paymentFailed: "Kaffaltiin hin milkoofne",
    paymentVoided: "Kaffaltiin {number} haqameera",
    paymentVoidedDesc: "Galmeen deebii {entry} galmaa'eera — ramaddiin {count} haqameera",
    voidFailed: "Haqaan hin milkoofne", exportFailed: "Alatti erguun hin milkoofne",
    backToApAging: "Gara AP aging deebi'i", recordPayment: "Kaffaltii Galmeessi",
    exportExcel: "Excel Alatti Ergi", printStatement: "Ibsa Maxxansi",
    supplier: "Dhiyeessaa", statementAsOf: "ibsa hanga {date}",
    outstandingBalance: "Hafteen hafe", contact: "Quunnamtii",
    statementTitle: "Ibsa Herregaa",
    statementDesc: "Keennaan fudhatame haftee dabala; kaffaltiin hir'isa. Galmeewwan durii dursa.",
    colDate: "Guyyaa", colDescription: "Ibsa", colType: "Gosa", colAmount: "Baay'ina",
    received: "Fudhatame", paid: "Kaffalame", voidAction: "Haqi",
    loadError: "Ibsa sana fechuun hin dandeenye.",
    noActivity: "Sochii hin jiru",
    noActivityDesc: "Ammaaf dhiyeessaa kana irraa wanti fudhatame yookaan kaffalame hin jiru.",
    totalReceived: "Waliigala fudhatame", totalPaid: "Waliigala kaffalame", outstanding: "Haftee",
    current030: "Amma (guyyaa 0-30)", days3190: "Guyyoota 31-90", days90plus: "Guyyoota 90+",
    voidTitle: "Kaffaltii {number} Haqi",
    voidDesc: "Haqi {amount} ajajoota bittaa kaffalaman deebisee bana, galmee deebii Dr Cash / Cr AP wal-madaalawaa galmeessa, haqaa kanais galmee odiitii irratti galmeessa. Kun hin deebi'u.",
    confirmVoid: "Kaffaltii Haqi",
    reasonLabel: "Sababa (galmee odiitii irratti galmaa'a)",
    reasonPlaceholder: "fkn. galmee irra deebi'ame, herrega baankii dogongora",
    payTitle: "Dhiyeessaa Kaffali — {name}",
    payDesc: "Kaffaltiin tokko, ajajoota bittaa banaa gadii irratti ramadama. Ramaddiin tokko tokko haftee ajaja sanaa hin darbu; galmeen Dr AP / Cr Cash wal-madaalawaa tokko galmaa'a.",
    confirmRecordPayment: "Kaffaltii Galmeessi — {amount}",
    noOpenPos: "Ajajni bittaa banaa hin jiru — wanti kaffalamu hin jiru.",
    receivedLine: "fudhatame {received} · hafe {outstanding}",
    settleAll: "Haftee hunda Kaffali", total: "Waliigala:",
    method: "Mala", cash: "Maallaqa harkaa", bankTransfer: "Dabarsa Baankii", cheque: "Cheekii", mobileMoney: "Maallaqa mobaayilaa",
    paymentDate: "Guyyaa kaffaltii", referenceOptional: "Wabii (filannoo)",
    refPlaceholder: "fkn. cheekii #4521",
  },
  ti: {
    nothingToPay: "ዝክፈል ነገር የለን",
    nothingToPayDesc: "ንእንደቕ ኣብ ትሕቲ ሓደ ትእዛዝ ግዢ መጠን ኣእቱ።",
    paymentRecorded: "ክፍሊት {number} ተመዝጊቡ",
    paymentRecordedDesc: "{amount} ኣብ {count} PO(ታት) — ኣእታ መዝገብ AP ተመዝጊቡ",
    paymentFailed: "ክፍሊት ኣይተዓወተን",
    paymentVoided: "ክፍሊት {number} ተሰሪዙ",
    paymentVoidedDesc: "ኣእታ መመለሲ {entry} ተመዝጊቡ — {count} ክፍፍላት ተመሊሶም",
    voidFailed: "ምስራዝ ኣይተዓወተን", exportFailed: "ምውጻእ ኣይተዓወተን",
    backToApAging: "ናብ AP aging ተመለስ", recordPayment: "ክፍሊት መዝግብ",
    exportExcel: "Excel ኣውጽእ", printStatement: "መግለጺ ሕተም",
    supplier: "ኣቕረብቲ", statementAsOf: "መግለጺ ክሳብ {date}",
    outstandingBalance: "ቀሪ ሒሳብ", contact: "ርክብ",
    statementTitle: "መግለጺ ሒሳብ",
    statementDesc: "ዝተቐበልካዮ እቃ ቀሪ ሒሳብ ይውስኽ፣ ክፍሊታት ይንኪ። ዝረሓቁ ኣእታታት ቀዳም።",
    colDate: "ዕለት", colDescription: "መግለጺ", colType: "ዓይነት", colAmount: "መጠን",
    received: "ተቐቢሉ", paid: "ተኸፊሉ", voidAction: "ስረዝ",
    loadError: "መግለጺ ክጽዕን ኣይተኻነልን።",
    noActivity: "ንቅስቓስ የለን",
    noActivityDesc: "ክሳብ ሕጂ ካብዚ ኣቕረብቲ ዝተቐበለ ወይ ዝተኸፈለ ነገር የለን።",
    totalReceived: "ጠቕላላ ዝተቐበለ", totalPaid: "ጠቕላላ ዝተኸፈለ", outstanding: "ቀሪ",
    current030: "ኣሁን (0-30 መዓልቲ)", days3190: "31-90 መዓልታት", days90plus: "90+ መዓልታት",
    voidTitle: "ክፍሊት {number} ስረዝ",
    voidDesc: "{amount} ምስራዝ ነቲ ዝተኸፈለ ትእዛዛት ግዢ እንደገና ይኸፍቶ፣ ሚዛናዊ Dr Cash / Cr AP ኣእታ መመለሲ ይመዝግብ፣ ከምኡውን ምስራዙ ኣብ መዝገብ ኦዲት ይመዝግብ። እዚ ኣይተመለስን።",
    confirmVoid: "ክፍሊት ስረዝ",
    reasonLabel: "ምኽንያት (ኣብ መዝገብ ኦዲት ይመዝገብ)",
    reasonPlaceholder: "ንኣብነት፡ ተደጋጋሚ ኣእታ፣ ጌጋ ሕሳብ ባንክ",
    payTitle: "ንኣቕረብቲ ክፈል — {name}",
    payDesc: "ሓደ ክፍሊት፣ ኣብ ትሕቲ ዘለዉ ክፉታት ትእዛዛት ግዢ ይኸፋፈል። ነፍሲ ወከፍ ክፍፍል ካብ ቀሪ ሒሳብ ናይቲ PO ክሓልፍ ኣይክኣልን፤ ሓደ ሚዛናዊ Dr AP / Cr Cash ኣእታ ይመዝገብ።",
    confirmRecordPayment: "ክፍሊት መዝግብ — {amount}",
    noOpenPos: "ክፉታት ትእዛዛት ግዢ የለዉን — ዝክፈል ነገር የለን።",
    receivedLine: "ተቐቢሉ {received} · ቀሪ {outstanding}",
    settleAll: "ኩሉ ቀሪ ክፈል", total: "ጠቕላላ:",
    method: "ኣገባብ", cash: "ጥሬ ገንዘብ", bankTransfer: "ዝውውር ባንክ", cheque: "ቼክ", mobileMoney: "ገንዘብ ሞባይል",
    paymentDate: "ዕለት ክፍሊት", referenceOptional: "መወከሲ (ኣማራጺ)",
    refPlaceholder: "ንኣብነት፡ ቼክ #4521",
  },
}

/**
 * Supplier statement — a per-supplier payables ledger.
 *
 * Goods received on credit increase the balance, supplier payments reduce it;
 * the statement closes with the same 0-30 / 31-60 / 61-90 / 90+ bucket
 * breakdown as the AP aging report, computed for this supplier only.
 * Reached from the AP aging page (row click-through) or directly by URL.
 */
export default function SupplierStatementPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const params = useParams()
  const supplierId = params.supplierId as string
  const { data, isLoading, error, refetch } = useSupplierStatement(supplierId)
  const payMutation = usePaySupplier()
  const voidMutation = useVoidSupplierPayment()

  const [payOpen, setPayOpen] = useState(false)
  const [allocs, setAllocs] = useState<Record<string, string>>({})
  const [payMethod, setPayMethod] = useState("cash")
  const [payDate, setPayDate] = useState("")
  const [payRef, setPayRef] = useState("")
  const [voidTarget, setVoidTarget] = useState<{ id: string; paymentNumber: string; amount: number } | null>(null)
  const [voidReason, setVoidReason] = useState("")

  const openPos = data?.open_pos ?? []
  const allocTotal = Object.values(allocs).reduce((s, v) => s + (parseFloat(v) || 0), 0)

  const openPayment = () => {
    const init: Record<string, string> = {}
    for (const p of openPos) init[p.po_id] = p.outstanding.toFixed(2)
    setAllocs(init)
    setPayMethod("cash")
    setPayDate(new Date().toISOString().slice(0, 10))
    setPayRef("")
    setPayOpen(true)
  }

  const handlePay = async () => {
    const allocations = Object.entries(allocs)
      .map(([purchase_order_id, v]) => ({ purchase_order_id, amount: Number(v) }))
      .filter((a) => a.amount > 0)
    if (!allocations.length) {
      toast({ title: t.nothingToPay, description: t.nothingToPayDesc, variant: "destructive" })
      return
    }
    try {
      const payment = await payMutation.mutateAsync({
        supplierId,
        allocations,
        payment_method: payMethod,
        payment_date: payDate || new Date().toISOString().slice(0, 10),
        ...(payRef.trim() ? { reference: payRef.trim() } : {}),
      })
      toast({
        title: t.paymentRecorded.replace("{number}", payment.payment_number),
        description: t.paymentRecordedDesc
          .replace("{amount}", formatCurrency(payment.amount))
          .replace("{count}", String(payment.allocations.length)),
      })
      setPayOpen(false)
    } catch (e: any) {
      toast({ title: t.paymentFailed, description: e?.response?.data?.detail, variant: "destructive" })
    }
  }

  const handleVoid = async () => {
    if (!voidTarget || !voidReason.trim()) return
    try {
      const res = await voidMutation.mutateAsync({
        supplierId,
        paymentId: voidTarget.id,
        reason: voidReason.trim(),
      })
      toast({
        title: t.paymentVoided.replace("{number}", res.payment_number),
        description: t.paymentVoidedDesc
          .replace("{entry}", res.reversal_journal_entry.entry_number)
          .replace("{count}", String(res.unwound_allocations.length)),
      })
      setVoidTarget(null)
      setVoidReason("")
    } catch (e: any) {
      toast({ title: t.voidFailed, description: e?.response?.data?.detail, variant: "destructive" })
    }
  }

  const events = data?.events ?? []

  const exportExcel = () => {
    api.get(`/suppliers/${supplierId}/statement/export-excel`, { responseType: "blob" })
      .then((res: any) => {
        const url = URL.createObjectURL(new Blob([res.data]))
        const a = document.createElement("a")
        a.href = url
        a.download = `statement_${(data?.supplier.name ?? "supplier").replace(/\s+/g, "_")}_${data?.as_of ?? ""}.xlsx`
        a.click()
        URL.revokeObjectURL(url)
      })
      .catch(() => toast({ title: t.exportFailed, variant: "destructive" }))
  }

  return (
    <div className="space-y-6">
      <div className="no-print flex items-center justify-between">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/finance/ap-aging"><ArrowLeft className="mr-1 h-4 w-4" />{t.backToApAging}</Link>
        </Button>
        <div className="flex gap-2">
          <Button size="sm" onClick={openPayment} disabled={!data || openPos.length === 0}>
            <Banknote className="mr-1 h-4 w-4" />{t.recordPayment}
          </Button>
          <Button variant="outline" size="sm" onClick={exportExcel} disabled={!data}>
            <Download className="mr-1 h-4 w-4" />{t.exportExcel}
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()} disabled={!data}>
            <Printer className="mr-1 h-4 w-4" />{t.printStatement}
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {data?.supplier.name ?? t.supplier}
              {data && <span className="ml-2 text-sm font-normal text-muted-foreground">{t.statementAsOf.replace("{date}", data.as_of)}</span>}
            </span>
            <span className="text-right">
              <span className="block text-xs text-muted-foreground">{t.outstandingBalance}</span>
              <span className="font-mono text-lg font-bold">{formatCurrency(data?.outstanding ?? 0)}</span>
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-sm text-muted-foreground">
          {data?.supplier.contact_person && <div>{t.contact}: {data.supplier.contact_person}</div>}
          {(data?.supplier.phone || data?.supplier.email) && (
            <div>{[data?.supplier.phone, data?.supplier.email].filter(Boolean).join(" · ")}</div>
          )}
        </CardContent>
      </Card>

      <GenericListPage
        title={t.statementTitle}
        description={t.statementDesc}
        columns={[
          { key: "date", header: t.colDate, render: (e) => <span className="text-muted-foreground">{e.date ?? "—"}</span> },
          {
            key: "label", header: t.colDescription,
            render: (e) => e.type === "po" ? (
              <span className="font-medium">{e.label}</span>
            ) : (
              <span>{e.label}{e.reference ? <span className="ml-2 text-xs text-muted-foreground">“{e.reference}”</span> : null}</span>
            ),
          },
          {
            key: "type", header: t.colType,
            render: (e) => e.type === "po"
              ? <Badge variant="info" size="default">{t.received}</Badge>
              : <Badge variant="success" size="default">{t.paid}</Badge>,
          },
          {
            key: "amount", header: t.colAmount,
            render: (e) => (
              <span className={`font-mono tabular-nums ${e.amount < 0 ? "text-green-600 dark:text-green-400" : ""}`}>
                {e.amount < 0 ? "" : "+"}{formatCurrency(e.amount)}
              </span>
            ),
          },
          {
            key: "actions", header: "",
            render: (e) => e.type === "payment" ? (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                tabIndex={-1}
                onClick={() => setVoidTarget({ id: e.payment_id!, paymentNumber: e.label.replace(/^Payment /, ""), amount: Math.abs(e.amount) })}
              >
                <Ban className="mr-1 h-3 w-3" />{t.voidAction}
              </Button>
            ) : null,
          },
        ]}
        data={events}
        keyExtractor={(e) => `${e.type}-${e.payment_id ?? e.po_id ?? e.label}`}
        loading={isLoading}
        error={error ? t.loadError : undefined}
        onRetry={() => refetch()}
        emptyTitle={t.noActivity}
        emptyDescription={t.noActivityDesc}
      />

      {data && (
        <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-6">
          <div className="rounded-lg border p-3">
            <div className="text-muted-foreground">{t.totalReceived}</div>
            <div className="font-mono font-semibold">{formatCurrency(data.total_received)}</div>
          </div>
          <div className="rounded-lg border p-3">
            <div className="text-muted-foreground">{t.totalPaid}</div>
            <div className="font-mono font-semibold text-green-600 dark:text-green-400">{formatCurrency(data.total_paid)}</div>
          </div>
          <div className="rounded-lg border bg-muted/40 p-3">
            <div className="text-muted-foreground">{t.outstanding}</div>
            <div className="font-mono font-bold">{formatCurrency(data.outstanding)}</div>
          </div>
          <div className="rounded-lg border p-3">
            <div className="text-muted-foreground">{t.current030}</div>
            <div className="font-mono font-semibold">{formatCurrency(data.aging.current)}</div>
          </div>
          <div className="rounded-lg border p-3">
            <div className="text-muted-foreground">{t.days3190}</div>
            <div className="font-mono font-semibold">
              {formatCurrency((data.aging.d31_60 || 0) + (data.aging.d61_90 || 0))}
            </div>
          </div>
          <div className="rounded-lg border p-3">
            <div className="text-muted-foreground">{t.days90plus}</div>
            <div className={`font-mono font-semibold ${data.aging.d90_plus > 0 ? "text-red-600 dark:text-red-400" : ""}`}>
              {formatCurrency(data.aging.d90_plus)}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!voidTarget}
        onOpenChange={(o) => { if (!o) { setVoidTarget(null); setVoidReason("") } }}
        title={t.voidTitle.replace("{number}", voidTarget?.paymentNumber ?? "")}
        description={t.voidDesc.replace("{amount}", formatCurrency(voidTarget?.amount ?? 0))}
        confirmLabel={t.confirmVoid}
        variant="destructive"
        onConfirm={handleVoid}
      >
        <div className="space-y-1.5">
          <Label htmlFor="void-reason" className="text-caption">{t.reasonLabel}</Label>
          <Input
            id="void-reason"
            placeholder={t.reasonPlaceholder}
            value={voidReason}
            onChange={(e) => setVoidReason(e.target.value)}
          />
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={payOpen}
        onOpenChange={setPayOpen}
        title={t.payTitle.replace("{name}", data?.supplier.name ?? "")}
        description={t.payDesc}
        confirmLabel={t.confirmRecordPayment.replace("{amount}", formatCurrency(allocTotal))}
        onConfirm={handlePay}
      >
        <div className="space-y-3">
          {openPos.length === 0 ? (
            <div className="text-sm text-muted-foreground">{t.noOpenPos}</div>
          ) : (
            <div className="space-y-2">
              {openPos.map((p) => (
                <div key={p.po_id} className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{p.po_number}</div>
                    <div className="text-xs text-muted-foreground">
                      {t.receivedLine.replace("{received}", formatCurrency(p.received_value)).replace("{outstanding}", formatCurrency(p.outstanding))}
                    </div>
                  </div>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    className="w-32 text-right"
                    value={allocs[p.po_id] ?? ""}
                    onChange={(e) => setAllocs((a) => ({ ...a, [p.po_id]: e.target.value }))}
                  />
                </div>
              ))}
              <div className="flex justify-end gap-2 text-sm">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    const init: Record<string, string> = {}
                    for (const p of openPos) init[p.po_id] = p.outstanding.toFixed(2)
                    setAllocs(init)
                  }}
                >
                  {t.settleAll}
                </Button>
                <div className="text-muted-foreground">
                  {t.total} <span className="font-mono font-semibold text-foreground">{formatCurrency(allocTotal)}</span>
                </div>
              </div>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-caption">{t.method}</Label>
              <Select value={payMethod} onValueChange={setPayMethod}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">{t.cash}</SelectItem>
                  <SelectItem value="bank_transfer">{t.bankTransfer}</SelectItem>
                  <SelectItem value="cheque">{t.cheque}</SelectItem>
                  <SelectItem value="mobile_money">{t.mobileMoney}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-caption">{t.paymentDate}</Label>
              <Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sup-pay-ref" className="text-caption">{t.referenceOptional}</Label>
            <Input id="sup-pay-ref" placeholder={t.refPlaceholder} value={payRef} onChange={(e) => setPayRef(e.target.value)} />
          </div>
        </div>
      </ConfirmDialog>
    </div>
  )
}
