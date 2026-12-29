"use client"

import { useParams } from "next/navigation"
import Link from "next/link"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Printer, ArrowLeft, Loader2 } from "lucide-react"
import { usePurchaseOrder } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    notFound: "Goods receipt not found for this purchase order.",
    backToPurchases: "Back to purchases",
    printGrn: "Print GRN",
    docTitle: "GOODS RECEIPT NOTE",
    docSubtitle: "Evidence of goods received into stock",
    purchaseOrder: "Purchase order",
    supplier: "Supplier",
    expectedDate: "Expected date",
    poStatus: "PO status",
    item: "Item",
    qtyReceived: "Qty received",
    unitCost: "Unit cost",
    lineTotal: "Line total",
    nonStock: "(non-stock)",
    totalReceivedValue: "Total received value",
    journalEntry: "Journal entry: ",
    notPosted: "not posted",
    approved: "Approved",
    pendingApproval: "Pending approval",
    drInventory: "Dr Inventory",
    crAccountsPayable: "Cr Accounts Payable",
    notes: "Notes",
    receivedBy: "Received by",
    checkedBy: "Checked / approved by",
  },
  am: {
    notFound: "ለዚህ የግዢ ትዕዛዝ የእቃ መቀበያ ደረሰኝ አልተገኘም።",
    backToPurchases: "ወደ ግዢዎች ተመለስ",
    printGrn: "GRN አትም",
    docTitle: "የእቃ መቀበያ ደረሰኝ",
    docSubtitle: "ወደ ክምችት የተቀበለው እቃ ማስረጃ",
    purchaseOrder: "የግዢ ትዕዛዝ",
    supplier: "አቅራቢ",
    expectedDate: "የሚጠበቀው ቀን",
    poStatus: "የPO ሁኔታ",
    item: "እቃ",
    qtyReceived: "የተቀበለው ብዛት",
    unitCost: "የነጠላ ዋጋ",
    lineTotal: "የመስመር ጠቅላላ",
    nonStock: "(ከክምችት ውጭ)",
    totalReceivedValue: "ጠቅላላ የተቀበለው ዋጋ",
    journalEntry: "የመዝገብ ግቤት: ",
    notPosted: "አልተመዘገበም",
    approved: "ጸድቋል",
    pendingApproval: "ማጽደቅ በመጠበቅ ላይ",
    drInventory: "Dr ንብረት ክምችት",
    crAccountsPayable: "Cr ተከፋይ ሂሳቦች",
    notes: "ማስታወሻዎች",
    receivedBy: "የተቀበለው",
    checkedBy: "ያረጋገጠው / ያጸደቀው",
  },
  om: {
    notFound: "Nagaheen meeshaa fudhatamaa ajaja bittaa kanaaf hin argamne.",
    backToPurchases: "Gara bittaa deebi'i",
    printGrn: "GRN maxxansi",
    docTitle: "NAGAHEE FUDHATAMA MESHAA",
    docSubtitle: "Ragaa meeshaa kuusaatti fudhatame",
    purchaseOrder: "Ajaja bittaa",
    supplier: "Dhiyeessaa",
    expectedDate: "Guyyaa eegamu",
    poStatus: "Haala PO",
    item: "Meeshaa",
    qtyReceived: "Baay'ina fudhatame",
    unitCost: "Gatii tokkoon",
    lineTotal: "Waliigala sararaa",
    nonStock: "(kuusaa keessa hin jiru)",
    totalReceivedValue: "Gatii waliigalaa fudhatame",
    journalEntry: "Galmee herregaa: ",
    notPosted: "hin galmeeffamne",
    approved: "Mirkanaa'eera",
    pendingApproval: "Mirkaneessa eegaa jira",
    drInventory: "Dr Kuusaa Qabeenyaa",
    crAccountsPayable: "Cr Herrega Kaffalamu",
    notes: "Yaadannoo",
    receivedBy: "Kan fudhate",
    checkedBy: "Kan sakatta'e / mirkaneesse",
  },
  ti: {
    notFound: "ንዚ ትእዛዝ ግዢ ዝምልከት ደረሰኝ መቐበሊ እቃ ኣይተረኽበን።",
    backToPurchases: "ናብ ግዢታት ተመለስ",
    printGrn: "GRN ሕተም",
    docTitle: "ደረሰኝ መቐበሊ እቃ",
    docSubtitle: "መረጋገጺ ናብ ክምችት ዝተቐበለ እቃ",
    purchaseOrder: "ትእዛዝ ግዢ",
    supplier: "ኣቕረብቲ",
    expectedDate: "ትጽቢት ዕለት",
    poStatus: "ኩነታት PO",
    item: "እቃ",
    qtyReceived: "ብዝሒ ዝተቐበለ",
    unitCost: "ዋጋ ኣሃድ",
    lineTotal: "ጠቕላላ መስርዕ",
    nonStock: "(ዘይክምችት)",
    totalReceivedValue: "ጠቕላላ ዝተቐበለ ዋጋ",
    journalEntry: "ኣእታ መዝገብ: ",
    notPosted: "ኣይተመዝገበን",
    approved: "ጸዲቑ",
    pendingApproval: "ምጽዳቕ ኣብ ምጽባይ",
    drInventory: "Dr ክምችት",
    crAccountsPayable: "Cr ተኸፋሊ ሕሳባት",
    notes: "መዘክራት",
    receivedBy: "ዝተቐበሎ",
    checkedBy: "ዘረጋገጾ / ዝጸደቐ",
  },
}

/**
 * Printable goods receipt note (§10.17).
 *
 * A GRN is the warehouse's proof of delivery: what arrived, how much, at
 * what cost, and which journal entry booked it. This renders one receipt as
 * a paper-ready document — signature lines included — reusing the exact
 * receipt payload embedded in the PO detail response, so the printed sheet
 * always matches what the app shows (JE approval state included).
 */
export default function GrnPrintPage() {
  const params = useParams()
  const poId = params.poId as string
  const grnId = params.grnId as string
  const { data: po, isLoading } = usePurchaseOrder(poId)
  const [lang] = useLang()
  const t = pick(COPY, lang)

  const receipt = po?.receipts?.find((r) => r.id === grnId)

  if (isLoading) {
    return <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin" /></div>
  }

  if (!po || !receipt) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-muted-foreground">
          {t.notFound}
          <div className="mt-4">
            <Button variant="outline" asChild>
              <Link href="/inventory/purchases"><ArrowLeft className="mr-1 h-4 w-4" />{t.backToPurchases}</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  const total = receipt.lines.reduce(
    (sum, l) => sum + Number(l.quantity) * Number(l.unit_cost), 0,
  )

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="no-print flex items-center justify-between">
        <Button variant="outline" asChild>
          <Link href="/inventory/purchases"><ArrowLeft className="mr-1 h-4 w-4" />{t.backToPurchases}</Link>
        </Button>
        <Button onClick={() => window.print()}>
          <Printer className="mr-1 h-4 w-4" />{t.printGrn}
        </Button>
      </div>

      <Card className="print-break-inside-avoid">
        <CardContent className="p-8 space-y-6">
          {/* Document header */}
          <div className="flex items-start justify-between border-b pb-4">
            <div>
              <h1 className="text-xl font-bold tracking-wide">{t.docTitle}</h1>
              <p className="text-sm text-muted-foreground">{t.docSubtitle}</p>
            </div>
            <div className="text-right">
              <p className="font-mono text-lg font-bold">{receipt.gr_number}</p>
              <p className="text-xs text-muted-foreground">
                {receipt.created_at ? new Date(receipt.created_at).toLocaleString() : ""}
              </p>
            </div>
          </div>

          {/* PO + supplier context */}
          <div className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
            <div>
              <p className="text-muted-foreground">{t.purchaseOrder}</p>
              <p className="font-mono font-medium">{po.po_number}</p>
            </div>
            <div>
              <p className="text-muted-foreground">{t.supplier}</p>
              <p className="font-medium">{po.supplier}</p>
            </div>
            <div>
              <p className="text-muted-foreground">{t.expectedDate}</p>
              <p>{po.expected_date ? po.expected_date.split("T")[0] : "—"}</p>
            </div>
            <div>
              <p className="text-muted-foreground">{t.poStatus}</p>
              <p className="capitalize">{po.status}</p>
            </div>
          </div>

          {/* Received lines */}
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="py-2 font-medium">{t.item}</th>
                <th className="py-2 text-right font-medium">{t.qtyReceived}</th>
                <th className="py-2 text-right font-medium">{t.unitCost}</th>
                <th className="py-2 text-right font-medium">{t.lineTotal}</th>
              </tr>
            </thead>
            <tbody>
              {receipt.lines.map((l) => (
                <tr key={l.id} className="border-b last:border-0">
                  <td className="py-2">
                    {l.description}
                    {!l.item_id && <span className="ml-1 text-xs text-muted-foreground">{t.nonStock}</span>}
                  </td>
                  <td className="py-2 text-right">{Number(l.quantity)}</td>
                  <td className="py-2 text-right font-mono">{formatCurrency(l.unit_cost)}</td>
                  <td className="py-2 text-right font-mono">{formatCurrency(Number(l.quantity) * Number(l.unit_cost))}</td>
                </tr>
              ))}
              <tr>
                <td colSpan={3} className="pt-3 text-right font-semibold">{t.totalReceivedValue}</td>
                <td className="pt-3 text-right font-mono font-bold">{formatCurrency(total)}</td>
              </tr>
            </tbody>
          </table>

          {/* Ledger linkage */}
          <div className="rounded-lg border bg-muted/40 p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                <span className="text-muted-foreground">{t.journalEntry}</span>
                {receipt.journal_entry_number
                  ? <span className="font-mono font-medium">{receipt.journal_entry_number}</span>
                  : <span className="text-muted-foreground">{t.notPosted}</span>}
              </span>
              {receipt.journal_entry_number && (
                receipt.journal_entry_approved
                  ? <Badge variant="success" size="default">{t.approved}</Badge>
                  : <Badge variant="warning" size="default">{t.pendingApproval}</Badge>
              )}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {t.drInventory} / {t.crAccountsPayable} — {formatCurrency(total)}
            </p>
          </div>

          {/* Receiving notes */}
          {receipt.notes && (
            <div className="text-sm">
              <p className="text-muted-foreground">{t.notes}</p>
              <p className="border-l-2 pl-3 italic text-foreground">“{receipt.notes}”</p>
            </div>
          )}

          {/* Sign-off */}
          <div className="grid grid-cols-2 gap-8 pt-8 text-sm">
            <div className="border-t pt-2">
              <p className="text-muted-foreground">{t.receivedBy}</p>
              <p className="font-medium">{receipt.received_by_name || receipt.received_by || "—"}</p>
            </div>
            <div className="border-t pt-2">
              <p className="text-muted-foreground">{t.checkedBy}</p>
              <p className="min-h-5" />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
