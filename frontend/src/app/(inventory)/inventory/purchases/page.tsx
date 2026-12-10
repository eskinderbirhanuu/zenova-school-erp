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
      toast({ title: "Supplier is required", variant: "destructive" })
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
      toast({ title: "Each line needs a description, quantity > 0 and unit cost", variant: "destructive" })
      return
    }
    try {
      const created = await createMutation.mutateAsync({
        supplier: supplier.trim(),
        supplier_id: supplierId || null,
        expected_date: expectedDate || null,
        items: payloadLines,
      })
      toast({ title: `Created ${created.po_number}` })
      setSupplier(""); setSupplierId(""); setExpectedDate(""); setLines([{ ...EMPTY_LINE }])
      setShowForm(false)
      setSelectedId(created.id)
    } catch (e: any) {
      toast({ title: "Failed to create purchase order", description: e?.response?.data?.detail, variant: "destructive" })
    }
  }

  const handleStatus = async (id: string, status: "submitted" | "approved" | "cancelled") => {
    try {
      await statusMutation.mutateAsync({ id, status })
      toast({ title: `Order ${status}` })
    } catch (e: any) {
      toast({ title: "Status update failed", description: e?.response?.data?.detail, variant: "destructive" })
    }
  }

  const handleReceive = async () => {
    if (!receiveTarget) return
    try {
      const po = await receiveMutation.mutateAsync({ id: receiveTarget.id, notes: receiveNotes.trim() || undefined })
      toast({ title: `Received ${po.po_number}`, description: `Stock updated (status: ${po.status})` })
      setReceiveTarget(null)
      setReceiveNotes("")
    } catch (e: any) {
      toast({ title: "Receive failed", description: e?.response?.data?.detail, variant: "destructive" })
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
      toast({ title: `Payment ${payment.payment_number} recorded`, description: `${formatCurrency(payment.amount)} to supplier — AP journal entry posted` })
      setPayTarget(null)
      setPayAmount(""); setPayRef("")
    } catch (e: any) {
      toast({ title: "Payment failed", description: e?.response?.data?.detail, variant: "destructive" })
    }
  }

  /** Lifecycle actions available for a PO in its current status. */
  const actionsFor = (p: { id: string; po_number: string; status: string; total_amount?: number | null; items: any[]; payments?: { amount: number }[] }) => {
    if (p.status === "draft")
      return <Button size="sm" variant="outline" disabled={statusMutation.isPending} onClick={() => handleStatus(p.id, "submitted")}><Send className="mr-1 h-4 w-4" />Submit</Button>
    if (p.status === "submitted")
      return <Button size="sm" variant="outline" disabled={statusMutation.isPending} onClick={() => handleStatus(p.id, "approved")}><CheckCircle2 className="mr-1 h-4 w-4" />Approve</Button>
    if (p.status === "approved" || p.status === "partial")
      return <Button size="sm" disabled={receiveMutation.isPending} onClick={() => setReceiveTarget({ id: p.id, poNumber: p.po_number })}><PackageCheck className="mr-1 h-4 w-4" />Receive stock</Button>
    if ((p.status === "received" || p.status === "partial") && payableBalance(p) > 0)
      return (
        <Button size="sm" variant="outline" disabled={payMutation.isPending}
          onClick={() => { setPayTarget({ id: p.id, poNumber: p.po_number, balance: payableBalance(p) }); setPayAmount(payableBalance(p).toFixed(2)); setPayDate(new Date().toISOString().slice(0, 10)) }}>
          <Banknote className="mr-1 h-4 w-4" />Pay supplier
        </Button>
      )
    return null
  }

  const outstanding = (p: { items: { quantity: number; quantity_received: number }[] }) =>
    p.items.reduce((sum, l) => sum + Math.max(0, toNumber(l.quantity) - toNumber(l.quantity_received)), 0)

  return (
    <div className="space-y-6">
      <GenericListPage
        title="Purchases" description="Purchase orders with line items, approvals and stock receiving"
        columns={[
          { key: "po_number", header: "PO #", render: (p) => <span className="font-mono text-xs font-medium">{p.po_number}</span> },
          { key: "supplier", header: "Supplier", render: (p) => <span className="font-medium">{p.supplier}</span> },
          { key: "expected", header: "Expected", render: (p) => <span className="text-muted-foreground">{p.expected_date || "—"}</span> },
          { key: "lines", header: "Lines", render: (p) => <span>{p.items?.length ?? 0}</span> },
          { key: "total", header: "Total", render: (p) => <span className="font-mono">{formatCurrency(p.total_amount ?? 0)}</span> },
          { key: "status", header: "Status", render: (p) => <StatusBadge status={p.status} /> },
          {
            key: "actions", header: "", render: (p) => (
              <span className="flex justify-end">{actionsFor(p)}</span>
            ),
          },
        ]}
        data={filtered} keyExtractor={(p) => p.id}
        loading={isLoading} searchPlaceholder="Search by PO number or supplier..." onSearch={setSearch}
        onCreateLabel="New PO" onCreateClick={() => setShowForm(!showForm)}
        actions={
          (suggestions || []).length > 0 && (
            <Button variant="outline" size="sm" onClick={() => setShowSuggestions(!showSuggestions)}>
              <Lightbulb aria-hidden />
              <span className="hidden sm:inline">Reorder suggestions</span>
              <span className="rounded-full bg-amber-100 px-1.5 text-xs text-amber-700">{(suggestions || []).length}</span>
            </Button>
          )
        }
        onRowClick={(p) => setSelectedId(p.id === selectedId ? null : p.id)}
        extraFilters={
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-8 w-[150px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {Object.keys(STATUS_STYLES).map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
        }
        emptyTitle="No purchase orders"
      />

      {showSuggestions && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              <span className="flex items-center gap-2"><Lightbulb className="h-4 w-4 text-amber-500" />Reorder suggestions</span>
              <Button variant="ghost" size="sm" onClick={() => setShowSuggestions(false)}>Close</Button>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Items at or below their minimum stock, skipping anything already on an open order.
              Quantities top stock back up to twice the minimum at the last ordered cost.
            </p>
            {(suggestions || []).map((g) => (
              <div key={g.supplier_id || g.supplier_name || "unassigned"} className="rounded-lg border p-3">
                <div className="mb-2 flex items-center justify-between">
                  <div className="text-sm font-medium">
                    {g.supplier_name || <span className="text-muted-foreground">No supplier linked — pick one before creating</span>}
                  </div>
                  <Button size="sm" onClick={() => prefillFromGroup(g)}>Draft PO</Button>
                </div>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="py-1.5 font-medium">Item</th>
                      <th className="py-1.5 font-medium">On hand</th>
                      <th className="py-1.5 font-medium">Min</th>
                      <th className="py-1.5 font-medium">Suggested qty</th>
                      <th className="py-1.5 font-medium">Unit cost</th>
                      <th className="py-1.5 text-right font-medium">Line total</th>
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
                  Estimated total: <span className="font-mono font-semibold">{formatCurrency(g.estimated_total)}</span>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {showForm && (
        <Card>
          <CardHeader><CardTitle>New Purchase Order</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Supplier name</Label>
                <Input placeholder="e.g. Addis Office Supplies" value={supplier} onChange={(e) => setSupplier(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Supplier record (optional)</Label>
                <Select value={supplierId || "none"} onValueChange={(v) => setSupplierId(v === "none" ? "" : v)}>
                  <SelectTrigger><SelectValue placeholder="Link supplier" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">— none —</SelectItem>
                    {(suppliers || []).map((s: any) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Expected date</Label>
                <Input type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Line items</Label>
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
                    <SelectTrigger><SelectValue placeholder="Inventory item" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">— non-stock —</SelectItem>
                      {(items || []).map((i: any) => <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Input placeholder="Description" value={l.description} onChange={(e) => setLine(idx, { description: e.target.value })} className="sm:col-span-1" />
                  <Input type="number" min="0" step="0.01" placeholder="Qty" value={l.quantity} onChange={(e) => setLine(idx, { quantity: e.target.value })} />
                  <Input type="number" min="0" step="0.01" placeholder="Unit cost" value={l.unit_cost} onChange={(e) => setLine(idx, { unit_cost: e.target.value })} />
                  <span className="font-mono text-sm leading-9">
                    {l.quantity && l.unit_cost ? formatCurrency(Number(l.quantity) * Number(l.unit_cost)) : "—"}
                  </span>
                  <Button variant="ghost" size="icon" aria-label="Remove line" onClick={() => setLines(lines.filter((_, i) => i !== idx))}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              <Button variant="outline" size="sm" onClick={() => setLines([...lines, { ...EMPTY_LINE }])}>
                <Plus className="mr-1 h-4 w-4" />Add line
              </Button>
            </div>

            <div className="flex gap-2">
              <Button onClick={handleCreate} loading={createMutation.isPending}>Create order</Button>
              <Button variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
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
                  <th className="py-2 font-medium">Item</th>
                  <th className="py-2 font-medium">Ordered</th>
                  <th className="py-2 font-medium">Received</th>
                  <th className="py-2 font-medium">Unit cost</th>
                  <th className="py-2 text-right font-medium">Line total</th>
                </tr>
              </thead>
              <tbody>
                {selected.items.map((l) => (
                  <tr key={l.id} className="border-b last:border-0">
                    <td className="py-2">{l.description}{!l.item_id && <span className="ml-1 text-xs text-muted-foreground">(non-stock)</span>}</td>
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
                    <XCircle className="mr-1 h-4 w-4" />Cancel order
                  </Button>
                )}
              </div>
              <div className="text-sm text-muted-foreground">
                {outstanding(selected) > 0 && selected.status !== "draft" && selected.status !== "submitted" && (
                  <span className="mr-4">{outstanding(selected)} units outstanding</span>
                )}
                {(selected.status === "received" || selected.status === "partial") && (
                  <span className="mr-4">
                    Payable balance: <span className="font-mono font-semibold text-foreground">{formatCurrency(payableBalance(selected))}</span>
                  </span>
                )}
                <span className="font-mono font-semibold text-foreground">Total: {formatCurrency(selected.total_amount ?? 0)}</span>
              </div>
            </div>

            {(selected.payments || []).length > 0 && (
              <div className="space-y-2 border-t pt-4">
                <p className="text-sm font-medium">Supplier payments</p>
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
                <p className="text-sm font-medium">Goods receipts</p>
                {(selected.receipts || []).map((r) => (
                  <div key={r.id} className="rounded-lg border p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-medium">
                        {r.gr_number}
                        {r.journal_entry_number && (
                          <span className="ml-2 text-muted-foreground">JE {r.journal_entry_number}</span>
                        )}
                        {r.journal_entry_number && (r.journal_entry_approved
                          ? <Badge variant="success" size="micro" className="ml-2">approved</Badge>
                          : <Badge variant="warning" size="micro" className="ml-2">pending approval</Badge>)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {r.created_at ? new Date(r.created_at).toLocaleString() : ""}
                      </span>
                    </div>
                    {r.notes && <p className="mt-1 text-muted-foreground">“{r.notes}”</p>}
                    <a href={`/inventory/purchases/${selected.id}/grn/${r.id}`}
                       className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                      <Printer className="h-3 w-3" />Print GRN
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
        title={`Receive ${receiveTarget?.poNumber ?? ""}`}
        description="Receiving adds the outstanding quantities to inventory stock, writes stock-in movements and records a goods receipt note. This cannot be undone."
        confirmLabel="Receive stock"
        onConfirm={handleReceive}
      >
        <div className="space-y-1.5">
          <Label htmlFor="receive-notes" className="text-caption">Condition notes (optional, stored on the goods receipt)</Label>
          <Textarea
            id="receive-notes"
            placeholder="e.g. 5 boxes arrived dented, one carton short…"
            value={receiveNotes}
            onChange={(e) => setReceiveNotes(e.target.value)}
            rows={3}
          />
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={!!payTarget}
        onOpenChange={(o) => { if (!o) { setPayTarget(null); setPayAmount(""); setPayRef("") } }}
        title={`Pay supplier — ${payTarget?.poNumber ?? ""}`}
        description={`Outstanding payable: ${formatCurrency(payTarget?.balance ?? 0)}. Posts a balanced Dr Accounts Payable / Cr Cash journal entry.`}
        confirmLabel="Record payment"
        onConfirm={handlePay}
      >
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="pay-amount" className="text-caption">Amount</Label>
            <Input id="pay-amount" type="number" min="0.01" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-caption">Method</Label>
              <Select value={payMethod} onValueChange={setPayMethod}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="bank_transfer">Bank transfer</SelectItem>
                  <SelectItem value="cheque">Cheque</SelectItem>
                  <SelectItem value="mobile_money">Mobile money</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-caption">Payment date</Label>
              <Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pay-ref" className="text-caption">Reference (optional)</Label>
            <Input id="pay-ref" placeholder="e.g. cheque #4521" value={payRef} onChange={(e) => setPayRef(e.target.value)} />
          </div>
        </div>
      </ConfirmDialog>
    </div>
  )
}
