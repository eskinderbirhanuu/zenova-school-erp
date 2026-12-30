"use client"

import { useMemo, useState } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import {
  usePurchaseOrders, useInventoryItems, useSuppliers, useReorderSuggestions,
  useCreatePurchaseOrder, useUpdatePurchaseOrderStatus, useReceivePurchaseOrder,
  usePayPurchaseOrder,
} from "@/hooks/queries"
import { formatCurrency, toNumber } from "@/lib/currency"
import { toast } from "@/hooks/use-toast"
import { Plus, Trash2, PackageCheck, Send, CheckCircle2, XCircle, Lightbulb, Printer, Banknote } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Purchases", description: "Purchase orders with line items, approvals and stock receiving",
    poNumber: "PO #", supplier: "Supplier", expected: "Expected", lines: "Lines", total: "Total", status: "Status",
    searchPlaceholder: "Search by PO number or supplier...", newPo: "New PO",
    noOrders: "No purchase orders", reorder: "Reorder suggestions", close: "Close",
    suggestionsNote: "Items at or below their minimum stock, skipping anything already on an open order. Quantities top stock back up to twice the minimum at the last ordered cost.",
    noSupplier: "No supplier linked — pick one before creating", draftPo: "Draft PO", allStatuses: "All statuses",
    newOrder: "New Purchase Order", supplierName: "Supplier name", supplierHint: "e.g. Addis Office Supplies",
    supplierRecord: "Supplier record (optional)", linkSupplier: "Link supplier", expectedDate: "Expected date",
    lineItems: "Line items", inventoryItem: "Inventory item", qty: "Qty", unitCost: "Unit cost",
    removeLine: "Remove line", createOrder: "Create order", cancel: "Cancel",
    supplierRequired: "Supplier is required",
    lineInvalid: "Each line needs a description, quantity > 0 and unit cost",
    createFailed: "Failed to create purchase order", statusFailed: "Status update failed",
    receiveFailed: "Receive failed", paymentFailed: "Payment failed",
    receiveTitle: "Receive {po}",
    receiveDesc: "Receiving adds the outstanding quantities to inventory stock, writes stock-in movements and records a goods receipt note. This cannot be undone.",
    receiveStock: "Receive stock", conditionNotes: "Condition notes (optional, stored on the goods receipt)",
    conditionHint: "e.g. 5 boxes arrived dented, one carton short…",
    payTitle: "Pay supplier — {po}",
    payDesc: "Outstanding payable: {amount}. Posts a balanced Dr Accounts Payable / Cr Cash journal entry.",
    recordPayment: "Record payment", amount: "Amount", method: "Method", paymentDate: "Payment date",
    reference: "Reference (optional)", referenceHint: "e.g. cheque #4521",
    cash: "Cash", bank: "Bank transfer", cheque: "Cheque", mobile: "Mobile money",
    created: "Created {po}", orderStatus: "Order {status}",
    receivedToast: "Received {po}", stockUpdated: "Stock updated (status: {status})",
    paymentRecorded: "Payment {number} recorded",
    paymentPosted: "{amount} to supplier — AP journal entry posted",
    submit: "Submit", approve: "Approve", paySupplier: "Pay supplier",
    item: "Item", onHand: "On hand", min: "Min", suggestedQty: "Suggested qty",
    lineTotal: "Line total", estimatedTotal: "Estimated total:",
    none: "— none —", nonStock: "— non-stock —", descriptionPlaceholder: "Description",
    addLine: "Add line", ordered: "Ordered", received: "Received",
    nonStockInline: "(non-stock)", cancelOrder: "Cancel order",
    unitsOutstanding: "{count} units outstanding", payableBalance: "Payable balance:",
    totalLabel: "Total:", supplierPayments: "Supplier payments", goodsReceipts: "Goods receipts",
    je: "JE {number}", approved: "approved", pendingApproval: "pending approval",
    printGrn: "Print GRN",
  },
  am: {
    title: "ግዢዎች", description: "የግዢ ትዕዛዞች ከዝርዝር እቃዎች፣ ማጽደቆችና ከመጋዘን መቀበያ ጋር",
    poNumber: "ትዕዛዝ #", supplier: "አቅራቢ", expected: "የሚጠበቅበት", lines: "መስመሮች", total: "ጠቅላላ", status: "ሁኔታ",
    searchPlaceholder: "በትዕዛዝ ቁጥር ወይም በአቅራቢ ፈልግ...", newPo: "አዲስ ትዕዛዝ",
    noOrders: "የግዢ ትዕዛዝ የለም", reorder: "የእንደገና ትዕዛዝ አስተያየቶች", close: "ዝጋ",
    suggestionsNote: "ከዝቅተኛው ክምችት በታች የሆኑ እቃዎች፤ ክፍት ትዕዛዝ ላይ ያሉት ይዘለላሉ። መጠኑ ክምችቱን እስከ ሁለት እጥፍ ዝቅተኛው በመጨረሻው የግዢ ዋጋ ይሞላል።",
    noSupplier: "አቅራቢ አልተገናኘም — ከመፍጠር በፊት ይምረጡ", draftPo: "ረቂቅ ትዕዛዝ", allStatuses: "ሁሉም ሁኔታዎች",
    newOrder: "አዲስ የግዢ ትዕዛዝ", supplierName: "የአቅራቢ ስም", supplierHint: "ለምሳሌ፦ አዲስ የቢሮ መቀሎች",
    supplierRecord: "የአቅራቢ መዝገብ (አማራጭ)", linkSupplier: "አቅራቢ አገናኝ", expectedDate: "የሚጠበቅበት ቀን",
    lineItems: "የመስመር እቃዎች", inventoryItem: "የክምችት እቃ", qty: "መጠን", unitCost: "የአንድ እቃ ዋጋ",
    removeLine: "መስመሩን አስወግድ", createOrder: "ትዕዛዝ ፍጠር", cancel: "ተወው",
    supplierRequired: "አቅራቢ ያስፈልጋል",
    lineInvalid: "እያንዳንዱ መስመር መግለጫ፣ መጠን > 0 እና የአንድ እቃ ዋጋ ያስፈልገዋል",
    createFailed: "የግዢ ትዕዛዝ መፍጠር አልተሳካም", statusFailed: "ሁኔታ ማዘመን አልተሳካም",
    receiveFailed: "መቀበል አልተሳካም", paymentFailed: "ክፍያ አልተሳካም",
    receiveTitle: "{po} ተቀበል",
    receiveDesc: "መቀበል ቀሪውን መጠን ወደ ክምችት ይጨምራል፣ የመግቢያ እንቅስቃሴ ይመዘግባል እና የዕቃ መቀበያ ማስታወሻ ይፈጥራል። ይህ መመለስ አይቻልም።",
    receiveStock: "ክምችት ተቀበል", conditionNotes: "የሁኔታ ማስታወሻ (አማራጭ፣ በመቀበያ ማስታወሻው ላይ ይቀመጣል)",
    conditionHint: "ለምሳሌ፦ 5 ሳጥኖች ተጎድተው ደረሱ፣ አንድ ካርቶን ጎድሏል…",
    payTitle: "አቅራቢን ክፈል — {po}",
    payDesc: "ቀሪ ዕዳ፦ {amount}። ሚዛናዊ የ Dr Accounts Payable / Cr Cash ጁርናል ይመዘግባል።",
    recordPayment: "ክፍያ መዝግብ", amount: "መጠን", method: "ዘዴ", paymentDate: "የክፍያ ቀን",
    reference: "ማጣቀሻ (አማራጭ)", referenceHint: "ለምሳሌ፦ ቼክ #4521",
    cash: "ጥሬ ገንዘብ", bank: "የባንክ ዝውውር", cheque: "ቼክ", mobile: "የሞባይል ገንዘብ",
    created: "ተፈጠረ {po}", orderStatus: "ትዕዛዝ {status}",
    receivedToast: "{po} ተቀብሏል", stockUpdated: "ክምችት ተዘምኗል (ሁኔታ፦ {status})",
    paymentRecorded: "ክፍያ {number} ተመዝግቧል",
    paymentPosted: "{amount} ለአቅራቢ — የ AP ጁርናል ግቤት ተመዝግቧል",
    submit: "አስገባ", approve: "አጽድቅ", paySupplier: "አቅራቢን ክፈል",
    item: "እቃ", onHand: "በክምችት ያለ", min: "አነስተኛ", suggestedQty: "የተጠቆመ መጠን",
    lineTotal: "የመስመር ድምር", estimatedTotal: "የተገመተ ጠቅላላ፦",
    none: "— የለም —", nonStock: "— ከክምችት ውጭ —", descriptionPlaceholder: "መግለጫ",
    addLine: "መስመር ጨምር", ordered: "የታዘዘ", received: "የተቀበለ",
    nonStockInline: "(ከክምችት ውጭ)", cancelOrder: "ትዕዛዝ ሰርዝ",
    unitsOutstanding: "{count} አሃዶች ቀርተዋል", payableBalance: "ቀሪ ዕዳ፦",
    totalLabel: "ጠቅላላ፦", supplierPayments: "የአቅራቢ ክፍያዎች", goodsReceipts: "የዕቃ መቀበያዎች",
    je: "JE {number}", approved: "ተፅድቋል", pendingApproval: "ማጽደቅ በመጠበቅ ላይ",
    printGrn: "GRN አትም",
  },
  om: {
    title: "Bittaa", description: "Ajajawwan bittaa meeshaalee, hayyamoota fi fudhannaa kuusaatiin",
    poNumber: "Ajaja #", supplier: "Dhiyeessaa", expected: "Eegama", lines: "Sarara", total: "Waliigala", status: "Haala",
    searchPlaceholder: "Lakkoofsa ajajaa yookaan dhiyeessaan barbaadi...", newPo: "Ajaja haaraa",
    noOrders: "Ajajni bittaa hin jiru", reorder: "Yaada ajaja irra deebi'ii", close: "Cufi",
    suggestionsNote: "Meeshaalee kuusaa xiqqaa gadi ta'an, kanneen ajaja banaa irra jiran dhiisanii. Baay'inni kuusaa hanga dachaa lamaa xiqqaatti gatii bittaa dhumaa irratti deebi'ee guutama.",
    noSupplier: "Dhiyeessaan hin hidhamne — uumuun dura tokko filadhaa", draftPo: "Ajaja waraqaa", allStatuses: "Haalota hunda",
    newOrder: "Ajaja Bittaa Haaraa", supplierName: "Maqaa dhiyeessaa", supplierHint: "fkn. Addis Office Supplies",
    supplierRecord: "Galmee dhiyeessaa (filannoo)", linkSupplier: "Dhiyeessaa hidhi", expectedDate: "Guyyaa eegamu",
    lineItems: "Meeshaalee sararaa", inventoryItem: "Meeshaa kuusaa", qty: "Baay'ina", unitCost: "Gatii tokkoo",
    removeLine: "Sarara balleessi", createOrder: "Ajaja uumi", cancel: "Dhiisi",
    supplierRequired: "Dhiyeessaan barbaachisa",
    lineInvalid: "Sarara tokkoon tokkoon ibsa, baay'ina > 0 fi gatii tokkoo barbaachisa",
    createFailed: "Ajaja bittaa uumuu hin dandeenye", statusFailed: "Haala haaromsuu hin dandeenye",
    receiveFailed: "Fudhachuun hin milkoofne", paymentFailed: "Kaffaltiin hin milkoofne",
    receiveTitle: "{po} fudhadhu",
    receiveDesc: "Fudhachuun baay'ina hafee kuusaatti dabala, sochii seenaa galmeessa, reedii fudhannaa meeshaas galmeessa. Kun hin deebi'u.",
    receiveStock: "Kuusaa fudhadhu", conditionNotes: "Yaadannoo haalaa (filannoo, reedii fudhannaa irratti olkaa'ama)",
    conditionHint: "fkn. saanduqa 5 tuqamee dhufe, kaartoonni tokko hir'e…",
    payTitle: "Dhiyeessaa kaffali — {po}",
    payDesc: "Kaffaltii hafe: {amount}. Galmeen joornaalii Dr Accounts Payable / Cr Cash wal-madaalawaa galmeeffama.",
    recordPayment: "Kaffaltii galmeessi", amount: "Baay'ina", method: "Mala", paymentDate: "Guyyaa kaffaltii",
    reference: "Wabii (filannoo)", referenceHint: "fkn. chekii #4521",
    cash: "Maallaqa harkaa", bank: "Dabarsa baankii", cheque: "Chekii", mobile: "Maallaqa mobaayilaa",
    created: "{po} uumameera", orderStatus: "Ajaja {status}",
    receivedToast: "{po} fudhatameera", stockUpdated: "Kuusaa haaromfameera (haala: {status})",
    paymentRecorded: "Kaffaltii {number} galmeeffameera",
    paymentPosted: "{amount} dhiyeessaaf — galmeen joornaalii AP galmeeffameera",
    submit: "Dhiyeessi", approve: "Hayyami", paySupplier: "Dhiyeessaa kaffali",
    item: "Meeshaa", onHand: "Harkatti jiru", min: "Xiqqaa", suggestedQty: "Baay'ina yaadame",
    lineTotal: "Waliigala sararaa", estimatedTotal: "Waliigala tilmaamame:",
    none: "— hin jiru —", nonStock: "— kuusaa ala —", descriptionPlaceholder: "Ibsa",
    addLine: "Sarara dabali", ordered: "Ajajame", received: "Fudhatame",
    nonStockInline: "(kuusaa ala)", cancelOrder: "Ajaja haqi",
    unitsOutstanding: "{count} yuunitii hafu", payableBalance: "Baqii kaffalamu:",
    totalLabel: "Waliigala:", supplierPayments: "Kaffaltiiwwan dhiyeessaa", goodsReceipts: "Fudhannaa meeshaalee",
    je: "JE {number}", approved: "hayyamameera", pendingApproval: "hayyama eegaa jira",
    printGrn: "GRN maxxansi",
  },
  ti: {
    title: "ግዢታት", description: "ትእዛዛት ግዢ ምስ እቃታት መስርዕ፣ ምጽዳቕን መቐበሊ ክምችትን",
    poNumber: "ቁጽሪ PO", supplier: "ኣቕረብቲ", expected: "ትጽቢት", lines: "መስርዓት", total: "ጠቕላላ", status: "ኩነታት",
    searchPlaceholder: "ብቁጽሪ PO ወይ ብኣቕረብቲ ድለ...", newPo: "ሓድሽ PO",
    noOrders: "ትእዛዛት ግዢ የለዉን", reorder: "ምኽሪ እንደገና ምእዛዝ", close: "ዕጾ",
    suggestionsNote: "እቃታት ካብ ትሑት ክምችቶም ንታሕቲ ዝወረዱ፣ ኣብ ክፉት ትእዛዝ ዘለዉ ሸምር እዩ ዝስሓፍ። ብዝሕኡ ክምችት ክሳብ ክልተ ዕጽፊ ትሑት ክምችት ብናይ መወዳእታ ዋጋ ግዢ ይምላእ።",
    noSupplier: "ኣቕረብቲ ኣይተሓሓዘን — ቅድሚ ምፍጣር ሓደ ሕረይ", draftPo: "ረቂቕ PO", allStatuses: "ኩሎም ኩነታት",
    newOrder: "ሓድሽ ትእዛዝ ግዢ", supplierName: "ስም ኣቕረብቲ", supplierHint: "ንኣብነት፡ Addis Office Supplies",
    supplierRecord: "መዝገብ ኣቕረብቲ (ኣማራጺ)", linkSupplier: "ኣቕረብቲ ኣሓሕዝ", expectedDate: "ትጽቢት ዕለት",
    lineItems: "እቃታት መስርዕ", inventoryItem: "እቃ ክምችት", qty: "ብዝሒ", unitCost: "ዋጋ ኣሃድ",
    removeLine: "መስርዕ ኣልግስ", createOrder: "ትእዛዝ ፍጠር", cancel: "ሰርዝ",
    supplierRequired: "ኣቕረብቲ የድሊ",
    lineInvalid: "ነፍሲ ወከፍ መስርዕ መግለጺ፣ ብዝሒ > 0 እውን ዋጋ ኣሃድ የድሊ",
    createFailed: "ትእዛዝ ግዢ ምፍጣር ኣይተዓወተን", statusFailed: "ኩነታት ምሕዳስ ኣይተዓወተን",
    receiveFailed: "መቐበል ኣይተዓወተን", paymentFailed: "ክፍሊት ኣይተዓወተን",
    receiveTitle: "{po} ተቐበል",
    receiveDesc: "መቐበል ተረፍ ብዝሒ ናብ ክምችት ይውስኽ፣ ምንቅስቓስ ኣእታ ክምችት ይመዝግብ እሞ ደረሰኝ መቐበሊ እቃ ይፈጥር። እዚ ኣይተመለስን።",
    receiveStock: "ክምችት ተቐበል", conditionNotes: "ዘክር ኩነታት (ኣማራጺ፣ ኣብ ደረሰኝ መቐበሊ ይቕመጥ)",
    conditionHint: "ንኣብነት፡ 5 ሳጹናት ተሰቢሮም መጺኦም፣ ሓደ ካርቶን ጎዲሉ…",
    payTitle: "ንኣቕረብቲ ክፈል — {po}",
    payDesc: "ቀሪ ተኸፋሊ: {amount}። ሚዛናዊ Dr Accounts Payable / Cr Cash ኣእታ መዝገብ ይመዝገብ።",
    recordPayment: "ክፍሊት መዝግብ", amount: "መጠን", method: "ኣገባብ", paymentDate: "ዕለት ክፍሊት",
    reference: "መወከሲ (ኣማራጺ)", referenceHint: "ንኣብነት፡ ቼክ #4521",
    cash: "ጥሬ ገንዘብ", bank: "ዝውውር ባንክ", cheque: "ቼክ", mobile: "ገንዘብ ሞባይል",
    created: "{po} ተፈጢሩ", orderStatus: "ትእዛዝ {status}",
    receivedToast: "{po} ተቐቢሉ", stockUpdated: "ክምችት ተሓዲሱ (ኩነታት: {status})",
    paymentRecorded: "ክፍሊት {number} ተመዝጊቡ",
    paymentPosted: "{amount} ንኣቕረብቲ — ኣእታ መዝገብ AP ተመዝጊቡ",
    submit: "ኣቕርብ", approve: "ኣጽድቕ", paySupplier: "ንኣቕረብቲ ክፈል",
    item: "እቃ", onHand: "ኣብ ኢድ", min: "ትሑት", suggestedQty: "ዝተመከረ ብዝሒ",
    lineTotal: "ጠቕላላ መስርዕ", estimatedTotal: "ተገምቲ ጠቕላላ:",
    none: "— የለን —", nonStock: "— ዘይክምችት —", descriptionPlaceholder: "መግለጺ",
    addLine: "መስርዕ ደምር", ordered: "ተኣዚዙ", received: "ተቐቢሉ",
    nonStockInline: "(ዘይክምችት)", cancelOrder: "ትእዛዝ ሰርዝ",
    unitsOutstanding: "{count} ኣሃዳት ተሪፉ", payableBalance: "ቀሪ ተኸፋሊ:",
    totalLabel: "ጠቕላላ:", supplierPayments: "ክፍሊት ኣቕረብቲ", goodsReceipts: "ደረሰኝ መቐበሊ እቃ",
    je: "JE {number}", approved: "ጸዲቑ", pendingApproval: "ምጽዳቕ ኣብ ምጽባይ",
    printGrn: "GRN ሕተም",
  },
}

const STATUS_STYLES: Record<string, string> = {
  draft: "bg-gray-100 text-gray-700",
  submitted: "bg-yellow-100 text-yellow-700",
  approved: "bg-blue-100 text-blue-700",
  partial: "bg-orange-100 text-orange-700",
  received: "bg-green-100 text-green-700",
  cancelled: "bg-red-100 text-red-700",
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_STYLES[status] || "bg-gray-100 text-gray-700"}`}>
      {status}
    </span>
  )
}

interface LineDraft {
  item_id: string
  description: string
  quantity: string
  unit_cost: string
}

const EMPTY_LINE: LineDraft = { item_id: "", description: "", quantity: "", unit_cost: "" }

export default function InventoryPurchasesPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [supplier, setSupplier] = useState("")
  const [supplierId, setSupplierId] = useState("")
  const [expectedDate, setExpectedDate] = useState("")
  const [lines, setLines] = useState<LineDraft[]>([{ ...EMPTY_LINE }])
  const [receiveTarget, setReceiveTarget] = useState<{ id: string; poNumber: string } | null>(null)
  const [receiveNotes, setReceiveNotes] = useState("")
  const [payTarget, setPayTarget] = useState<{ id: string; poNumber: string; balance: number } | null>(null)
  const [payAmount, setPayAmount] = useState("")
  const [payMethod, setPayMethod] = useState("cash")
  const [payDate, setPayDate] = useState("")
  const [payRef, setPayRef] = useState("")
  const [showSuggestions, setShowSuggestions] = useState(false)

  const { data: orders, isLoading } = usePurchaseOrders({ limit: 200 })
  const { data: items } = useInventoryItems({ limit: 200 })
  const { data: suppliers } = useSuppliers()
  const { data: suggestions } = useReorderSuggestions()
  const createMutation = useCreatePurchaseOrder()
  const statusMutation = useUpdatePurchaseOrderStatus()
  const receiveMutation = useReceivePurchaseOrder()
  const payMutation = usePayPurchaseOrder()

  const filtered = useMemo(() => (orders || []).filter((p) => {
    if (statusFilter !== "all" && p.status !== statusFilter) return false
    if (!search) return true
    const q = search.toLowerCase()
    return p.po_number?.toLowerCase().includes(q) || p.supplier?.toLowerCase().includes(q)
  }), [orders, search, statusFilter])

  const selected = (orders || []).find((p) => p.id === selectedId) || null

  const setLine = (idx: number, patch: Partial<LineDraft>) =>
    setLines(lines.map((l, i) => (i === idx ? { ...l, ...patch } : l)))

  /** Pre-fill the create form from a reorder-suggestion group. */
  const prefillFromGroup = (g: NonNullable<typeof suggestions>[number]) => {
    setSupplier(g.supplier_name || "")
    setSupplierId(g.supplier_id || "")
    setLines(g.items.map((it) => ({
      item_id: it.item_id,
      description: it.name,
      quantity: String(it.suggested_quantity),
      unit_cost: String(it.unit_cost),
    })))
    setShowForm(true)
    setShowSuggestions(false)
  }

  const handleCreate = async () => {
    if (!supplier.trim()) {
      toast({ title: t.supplierRequired, variant: "destructive" })
      return
    }
    const payloadLines = lines
      .filter((l) => l.description.trim())
      .map((l) => ({
        item_id: l.item_id || null,
        description: l.description.trim(),
        quantity: Number(l.quantity),
        unit_cost: Number(l.unit_cost),
      }))
    if (!payloadLines.length || payloadLines.some((l) => !l.quantity || l.quantity <= 0 || l.unit_cost < 0)) {
      toast({ title: t.lineInvalid, variant: "destructive" })
      return
    }
    try {
      const created = await createMutation.mutateAsync({
        supplier: supplier.trim(),
        supplier_id: supplierId || null,
        expected_date: expectedDate || null,
        items: payloadLines,
      })
      toast({ title: t.created.replace("{po}", created.po_number) })
      setSupplier(""); setSupplierId(""); setExpectedDate(""); setLines([{ ...EMPTY_LINE }])
      setShowForm(false)
      setSelectedId(created.id)
    } catch (e: any) {
      toast({ title: t.createFailed, description: e?.response?.data?.detail, variant: "destructive" })
    }
  }

  const handleStatus = async (id: string, status: "submitted" | "approved" | "cancelled") => {
    try {
      await statusMutation.mutateAsync({ id, status })
      toast({ title: t.orderStatus.replace("{status}", status) })
    } catch (e: any) {
      toast({ title: t.statusFailed, description: e?.response?.data?.detail, variant: "destructive" })
    }
  }

  const handleReceive = async () => {
    if (!receiveTarget) return
    try {
      const po = await receiveMutation.mutateAsync({ id: receiveTarget.id, notes: receiveNotes.trim() || undefined })
      toast({ title: t.receivedToast.replace("{po}", po.po_number), description: t.stockUpdated.replace("{status}", po.status) })
      setReceiveTarget(null)
      setReceiveNotes("")
    } catch (e: any) {
      toast({ title: t.receiveFailed, description: e?.response?.data?.detail, variant: "destructive" })
    }
  }

  /** Settled amount = received value − recorded supplier payments. */
  const payableBalance = (p: { status: string; total_amount?: number | null; items: { quantity: number; quantity_received: number; unit_cost: number }[]; payments?: { amount: number }[] }) => {
    if (p.status !== "received" && p.status !== "partial") return 0
    const receivedValue = p.status === "received"
      ? toNumber(p.total_amount ?? 0)
      : p.items.reduce((sum, l) => sum + toNumber(l.quantity_received) * toNumber(l.unit_cost), 0)
    return Math.max(0, receivedValue - (p.payments || []).reduce((s, x) => s + toNumber(x.amount), 0))
  }

  const handlePay = async () => {
    if (!payTarget) return
    try {
      const payment = await payMutation.mutateAsync({
        id: payTarget.id,
        amount: Number(payAmount),
        payment_method: payMethod,
        payment_date: payDate || new Date().toISOString().slice(0, 10),
        ...(payRef.trim() ? { reference: payRef.trim() } : {}),
      })
      toast({ title: t.paymentRecorded.replace("{number}", payment.payment_number), description: t.paymentPosted.replace("{amount}", formatCurrency(payment.amount)) })
      setPayTarget(null)
      setPayAmount(""); setPayRef("")
    } catch (e: any) {
      toast({ title: t.paymentFailed, description: e?.response?.data?.detail, variant: "destructive" })
    }
  }

  /** Lifecycle actions available for a PO in its current status. */
  const actionsFor = (p: { id: string; po_number: string; status: string; total_amount?: number | null; items: any[]; payments?: { amount: number }[] }) => {
    if (p.status === "draft")
      return <Button size="sm" variant="outline" disabled={statusMutation.isPending} onClick={() => handleStatus(p.id, "submitted")}><Send className="mr-1 h-4 w-4" />{t.submit}</Button>
    if (p.status === "submitted")
      return <Button size="sm" variant="outline" disabled={statusMutation.isPending} onClick={() => handleStatus(p.id, "approved")}><CheckCircle2 className="mr-1 h-4 w-4" />{t.approve}</Button>
    if (p.status === "approved" || p.status === "partial")
      return <Button size="sm" disabled={receiveMutation.isPending} onClick={() => setReceiveTarget({ id: p.id, poNumber: p.po_number })}><PackageCheck className="mr-1 h-4 w-4" />{t.receiveStock}</Button>
    if ((p.status === "received" || p.status === "partial") && payableBalance(p) > 0)
      return (
        <Button size="sm" variant="outline" disabled={payMutation.isPending}
          onClick={() => { setPayTarget({ id: p.id, poNumber: p.po_number, balance: payableBalance(p) }); setPayAmount(payableBalance(p).toFixed(2)); setPayDate(new Date().toISOString().slice(0, 10)) }}>
          <Banknote className="mr-1 h-4 w-4" />{t.paySupplier}
        </Button>
      )
    return null
  }

  const outstanding = (p: { items: { quantity: number; quantity_received: number }[] }) =>
    p.items.reduce((sum, l) => sum + Math.max(0, toNumber(l.quantity) - toNumber(l.quantity_received)), 0)

  return (
    <div className="space-y-6">
      <GenericListPage
        title={t.title} description={t.description}
        columns={[
          { key: "po_number", header: t.poNumber, render: (p) => <span className="font-mono text-xs font-medium">{p.po_number}</span> },
          { key: "supplier", header: t.supplier, render: (p) => <span className="font-medium">{p.supplier}</span> },
          { key: "expected", header: t.expected, render: (p) => <span className="text-muted-foreground">{p.expected_date || "—"}</span> },
          { key: "lines", header: t.lines, render: (p) => <span>{p.items?.length ?? 0}</span> },
          { key: "total", header: t.total, render: (p) => <span className="font-mono">{formatCurrency(p.total_amount ?? 0)}</span> },
          { key: "status", header: t.status, render: (p) => <StatusBadge status={p.status} /> },
          {
            key: "actions", header: "", render: (p) => (
              <span className="flex justify-end">{actionsFor(p)}</span>
            ),
          },
        ]}
        data={filtered} keyExtractor={(p) => p.id}
        loading={isLoading} searchPlaceholder={t.searchPlaceholder} onSearch={setSearch}
        onCreateLabel={t.newPo} onCreateClick={() => setShowForm(!showForm)}
        actions={
          (suggestions || []).length > 0 && (
            <Button variant="outline" size="sm" onClick={() => setShowSuggestions(!showSuggestions)}>
              <Lightbulb aria-hidden />
              <span className="hidden sm:inline">{t.reorder}</span>
              <span className="rounded-full bg-amber-100 px-1.5 text-xs text-amber-700">{(suggestions || []).length}</span>
            </Button>
          )
        }
        onRowClick={(p) => setSelectedId(p.id === selectedId ? null : p.id)}
        extraFilters={
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-8 w-[150px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t.allStatuses}</SelectItem>
              {Object.keys(STATUS_STYLES).map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
        }
        emptyTitle={t.noOrders}
      />

      {showSuggestions && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              <span className="flex items-center gap-2"><Lightbulb className="h-4 w-4 text-amber-500" />{t.reorder}</span>
              <Button variant="ghost" size="sm" onClick={() => setShowSuggestions(false)}>{t.close}</Button>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {t.suggestionsNote}
            </p>
            {(suggestions || []).map((g) => (
              <div key={g.supplier_id || g.supplier_name || "unassigned"} className="rounded-lg border p-3">
                <div className="mb-2 flex items-center justify-between">
                  <div className="text-sm font-medium">
                    {g.supplier_name || <span className="text-muted-foreground">{t.noSupplier}</span>}
                  </div>
                  <Button size="sm" onClick={() => prefillFromGroup(g)}>{t.draftPo}</Button>
                </div>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="py-1.5 font-medium">{t.item}</th>
                      <th className="py-1.5 font-medium">{t.onHand}</th>
                      <th className="py-1.5 font-medium">{t.min}</th>
                      <th className="py-1.5 font-medium">{t.suggestedQty}</th>
                      <th className="py-1.5 font-medium">{t.unitCost}</th>
                      <th className="py-1.5 text-right font-medium">{t.lineTotal}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.items.map((it) => (
                      <tr key={it.item_id} className="border-b last:border-0">
                        <td className="py-1.5">{it.name}</td>
                        <td className="py-1.5">{toNumber(it.quantity_on_hand)}</td>
                        <td className="py-1.5">{toNumber(it.min_quantity)}</td>
                        <td className="py-1.5 font-medium">{toNumber(it.suggested_quantity)}</td>
                        <td className="py-1.5 font-mono">{formatCurrency(it.unit_cost)}</td>
                        <td className="py-1.5 text-right font-mono">{formatCurrency(it.suggested_quantity * it.unit_cost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="mt-2 text-right text-sm">
                  {t.estimatedTotal} <span className="font-mono font-semibold">{formatCurrency(g.estimated_total)}</span>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {showForm && (
        <Card>
          <CardHeader><CardTitle>{t.newOrder}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>{t.supplierName}</Label>
                <Input placeholder={t.supplierHint} value={supplier} onChange={(e) => setSupplier(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>{t.supplierRecord}</Label>
                <Select value={supplierId || "none"} onValueChange={(v) => setSupplierId(v === "none" ? "" : v)}>
                  <SelectTrigger><SelectValue placeholder={t.linkSupplier} /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t.none}</SelectItem>
                    {(suppliers || []).map((s: any) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>{t.expectedDate}</Label>
                <Input type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} />
              </div>
            </div>

            <div className="space-y-2">
              <Label>{t.lineItems}</Label>
              {lines.map((l, idx) => (
                <div key={idx} className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr_1fr_auto]">
                  <Select
                    value={l.item_id || "none"}
                    onValueChange={(v) => {
                      const itemId = v === "none" ? "" : v
                      const item = (items || []).find((i: any) => i.id === itemId)
                      setLine(idx, { item_id: itemId, description: item ? item.name : l.description })
                    }}
                  >
                    <SelectTrigger><SelectValue placeholder={t.inventoryItem} /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t.nonStock}</SelectItem>
                      {(items || []).map((i: any) => <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Input placeholder={t.descriptionPlaceholder} value={l.description} onChange={(e) => setLine(idx, { description: e.target.value })} className="sm:col-span-1" />
                  <Input type="number" min="0" step="0.01" placeholder={t.qty} value={l.quantity} onChange={(e) => setLine(idx, { quantity: e.target.value })} />
                  <Input type="number" min="0" step="0.01" placeholder={t.unitCost} value={l.unit_cost} onChange={(e) => setLine(idx, { unit_cost: e.target.value })} />
                  <span className="font-mono text-sm leading-9">
                    {l.quantity && l.unit_cost ? formatCurrency(Number(l.quantity) * Number(l.unit_cost)) : "—"}
                  </span>
                  <Button variant="ghost" size="icon" aria-label={t.removeLine} onClick={() => setLines(lines.filter((_, i) => i !== idx))}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              <Button variant="outline" size="sm" onClick={() => setLines([...lines, { ...EMPTY_LINE }])}>
                <Plus className="mr-1 h-4 w-4" />{t.addLine}
              </Button>
            </div>

            <div className="flex gap-2">
              <Button onClick={handleCreate} loading={createMutation.isPending}>{t.createOrder}</Button>
              <Button variant="outline" onClick={() => setShowForm(false)}>{t.cancel}</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {selected && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span className="font-mono text-base">{selected.po_number} · {selected.supplier}</span>
              <StatusBadge status={selected.status} />
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2 font-medium">{t.item}</th>
                  <th className="py-2 font-medium">{t.ordered}</th>
                  <th className="py-2 font-medium">{t.received}</th>
                  <th className="py-2 font-medium">{t.unitCost}</th>
                  <th className="py-2 text-right font-medium">{t.lineTotal}</th>
                </tr>
              </thead>
              <tbody>
                {selected.items.map((l) => (
                  <tr key={l.id} className="border-b last:border-0">
                    <td className="py-2">{l.description}{!l.item_id && <span className="ml-1 text-xs text-muted-foreground">{t.nonStockInline}</span>}</td>
                    <td className="py-2">{toNumber(l.quantity)}</td>
                    <td className="py-2">{toNumber(l.quantity_received)}</td>
                    <td className="py-2 font-mono">{formatCurrency(l.unit_cost)}</td>
                    <td className="py-2 text-right font-mono">{formatCurrency(l.line_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex items-center justify-between">
              <div className="flex gap-2">
                {actionsFor(selected)}
                {(selected.status === "draft" || selected.status === "submitted" || selected.status === "approved") && (
                  <Button size="sm" variant="ghost" disabled={statusMutation.isPending} onClick={() => handleStatus(selected.id, "cancelled")}>
                    <XCircle className="mr-1 h-4 w-4" />{t.cancelOrder}
                  </Button>
                )}
              </div>
              <div className="text-sm text-muted-foreground">
                {outstanding(selected) > 0 && selected.status !== "draft" && selected.status !== "submitted" && (
                  <span className="mr-4">{t.unitsOutstanding.replace("{count}", String(outstanding(selected)))}</span>
                )}
                {(selected.status === "received" || selected.status === "partial") && (
                  <span className="mr-4">
                    {t.payableBalance} <span className="font-mono font-semibold text-foreground">{formatCurrency(payableBalance(selected))}</span>
                  </span>
                )}
                <span className="font-mono font-semibold text-foreground">{t.totalLabel} {formatCurrency(selected.total_amount ?? 0)}</span>
              </div>
            </div>

            {(selected.payments || []).length > 0 && (
              <div className="space-y-2 border-t pt-4">
                <p className="text-sm font-medium">{t.supplierPayments}</p>
                {(selected.payments || []).map((pm) => (
                  <div key={pm.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                    <span className="font-mono text-xs font-medium">{pm.payment_number}</span>
                    <span className="text-muted-foreground">{pm.payment_date} · {pm.payment_method}{pm.reference ? ` · ${pm.reference}` : ""}</span>
                    <span className="font-mono font-semibold">{formatCurrency(pm.amount)}</span>
                  </div>
                ))}
              </div>
            )}

            {(selected.receipts || []).length > 0 && (
              <div className="space-y-2 border-t pt-4">
                <p className="text-sm font-medium">{t.goodsReceipts}</p>
                {(selected.receipts || []).map((r) => (
                  <div key={r.id} className="rounded-lg border p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-medium">
                        {r.gr_number}
                        {r.journal_entry_number && (
                          <span className="ml-2 text-muted-foreground">{t.je.replace("{number}", String(r.journal_entry_number))}</span>
                        )}
                        {r.journal_entry_number && (r.journal_entry_approved
                          ? <Badge variant="success" size="micro" className="ml-2">{t.approved}</Badge>
                          : <Badge variant="warning" size="micro" className="ml-2">{t.pendingApproval}</Badge>)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {r.created_at ? new Date(r.created_at).toLocaleString() : ""}
                      </span>
                    </div>
                    {r.notes && <p className="mt-1 text-muted-foreground">“{r.notes}”</p>}
                    <a href={`/inventory/purchases/${selected.id}/grn/${r.id}`}
                       className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                      <Printer className="h-3 w-3" />{t.printGrn}
                    </a>
                    <p className="mt-1">
                      {r.lines.map((l) => `${l.description} × ${toNumber(l.quantity)}`).join(", ")}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={!!receiveTarget}
        onOpenChange={(o) => { if (!o) { setReceiveTarget(null); setReceiveNotes("") } }}
        title={t.receiveTitle.replace("{po}", receiveTarget?.poNumber ?? "")}
        description={t.receiveDesc}
        confirmLabel={t.receiveStock}
        onConfirm={handleReceive}
      >
        <div className="space-y-1.5">
          <Label htmlFor="receive-notes" className="text-caption">{t.conditionNotes}</Label>
          <Textarea
            id="receive-notes"
            placeholder={t.conditionHint}
            value={receiveNotes}
            onChange={(e) => setReceiveNotes(e.target.value)}
            rows={3}
          />
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={!!payTarget}
        onOpenChange={(o) => { if (!o) { setPayTarget(null); setPayAmount(""); setPayRef("") } }}
        title={t.payTitle.replace("{po}", payTarget?.poNumber ?? "")}
        description={t.payDesc.replace("{amount}", formatCurrency(payTarget?.balance ?? 0))}
        confirmLabel={t.recordPayment}
        onConfirm={handlePay}
      >
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="pay-amount" className="text-caption">{t.amount}</Label>
            <Input id="pay-amount" type="number" min="0.01" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-caption">{t.method}</Label>
              <Select value={payMethod} onValueChange={setPayMethod}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">{t.cash}</SelectItem>
                  <SelectItem value="bank_transfer">{t.bank}</SelectItem>
                  <SelectItem value="cheque">{t.cheque}</SelectItem>
                  <SelectItem value="mobile_money">{t.mobile}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-caption">{t.paymentDate}</Label>
              <Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pay-ref" className="text-caption">{t.reference}</Label>
            <Input id="pay-ref" placeholder={t.referenceHint} value={payRef} onChange={(e) => setPayRef(e.target.value)} />
          </div>
        </div>
      </ConfirmDialog>
    </div>
  )
}
