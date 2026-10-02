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

/**
 * Supplier statement — a per-supplier payables ledger.
 *
 * Goods received on credit increase the balance, supplier payments reduce it;
 * the statement closes with the same 0-30 / 31-60 / 61-90 / 90+ bucket
 * breakdown as the AP aging report, computed for this supplier only.
 * Reached from the AP aging page (row click-through) or directly by URL.
 */
export default function SupplierStatementPage() {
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
      toast({ title: "Nothing to pay", description: "Enter an amount for at least one purchase order.", variant: "destructive" })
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
        title: `Payment ${payment.payment_number} recorded`,
        description: `${formatCurrency(payment.amount)} across ${payment.allocations.length} PO(s) — AP journal entry posted`,
      })
      setPayOpen(false)
    } catch (e: any) {
      toast({ title: "Payment failed", description: e?.response?.data?.detail, variant: "destructive" })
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
        title: `Payment ${res.payment_number} voided`,
        description: `Reversal entry ${res.reversal_journal_entry.entry_number} posted — ${res.unwound_allocations.length} allocation(s) unwound`,
      })
      setVoidTarget(null)
      setVoidReason("")
    } catch (e: any) {
      toast({ title: "Void failed", description: e?.response?.data?.detail, variant: "destructive" })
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
      .catch(() => toast({ title: "Export failed", variant: "destructive" }))
  }

  return (
    <div className="space-y-6">
      <div className="no-print flex items-center justify-between">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/finance/ap-aging"><ArrowLeft className="mr-1 h-4 w-4" />Back to AP aging</Link>
        </Button>
        <div className="flex gap-2">
          <Button size="sm" onClick={openPayment} disabled={!data || openPos.length === 0}>
            <Banknote className="mr-1 h-4 w-4" />Record payment
          </Button>
          <Button variant="outline" size="sm" onClick={exportExcel} disabled={!data}>
            <Download className="mr-1 h-4 w-4" />Export Excel
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()} disabled={!data}>
            <Printer className="mr-1 h-4 w-4" />Print statement
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {data?.supplier.name ?? "Supplier"}
              {data && <span className="ml-2 text-sm font-normal text-muted-foreground">statement as of {data.as_of}</span>}
            </span>
            <span className="text-right">
              <span className="block text-xs text-muted-foreground">Outstanding balance</span>
              <span className="font-mono text-lg font-bold">{formatCurrency(data?.outstanding ?? 0)}</span>
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-sm text-muted-foreground">
          {data?.supplier.contact_person && <div>Contact: {data.supplier.contact_person}</div>}
          {(data?.supplier.phone || data?.supplier.email) && (
            <div>{[data?.supplier.phone, data?.supplier.email].filter(Boolean).join(" · ")}</div>
          )}
        </CardContent>
      </Card>

      <GenericListPage
        title="Statement of account"
        description="Goods received increase the balance; payments reduce it. Oldest entries first."
        columns={[
          { key: "date", header: "Date", render: (e) => <span className="text-muted-foreground">{e.date ?? "—"}</span> },
          {
            key: "label", header: "Description",
            render: (e) => e.type === "po" ? (
              <span className="font-medium">{e.label}</span>
            ) : (
              <span>{e.label}{e.reference ? <span className="ml-2 text-xs text-muted-foreground">“{e.reference}”</span> : null}</span>
            ),
          },
          {
            key: "type", header: "Type",
            render: (e) => e.type === "po"
              ? <Badge variant="info" size="default">Received</Badge>
              : <Badge variant="success" size="default">Paid</Badge>,
          },
          {
            key: "amount", header: "Amount",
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
                <Ban className="mr-1 h-3 w-3" />Void
              </Button>
            ) : null,
          },
        ]}
        data={events}
        keyExtractor={(e) => `${e.type}-${e.payment_id ?? e.po_id ?? e.label}`}
        loading={isLoading}
        error={error ? "Could not load the statement." : undefined}
        onRetry={() => refetch()}
        emptyTitle="No activity"
        emptyDescription="Nothing has been received from or paid to this supplier yet."
      />

      {data && (
        <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-6">
          <div className="rounded-lg border p-3">
            <div className="text-muted-foreground">Total received</div>
            <div className="font-mono font-semibold">{formatCurrency(data.total_received)}</div>
          </div>
          <div className="rounded-lg border p-3">
            <div className="text-muted-foreground">Total paid</div>
            <div className="font-mono font-semibold text-green-600 dark:text-green-400">{formatCurrency(data.total_paid)}</div>
          </div>
          <div className="rounded-lg border bg-muted/40 p-3">
            <div className="text-muted-foreground">Outstanding</div>
            <div className="font-mono font-bold">{formatCurrency(data.outstanding)}</div>
          </div>
          <div className="rounded-lg border p-3">
            <div className="text-muted-foreground">Current (0-30d)</div>
            <div className="font-mono font-semibold">{formatCurrency(data.aging.current)}</div>
          </div>
          <div className="rounded-lg border p-3">
            <div className="text-muted-foreground">31-90 days</div>
            <div className="font-mono font-semibold">
              {formatCurrency((data.aging.d31_60 || 0) + (data.aging.d61_90 || 0))}
            </div>
          </div>
          <div className="rounded-lg border p-3">
            <div className="text-muted-foreground">90+ days</div>
            <div className={`font-mono font-semibold ${data.aging.d90_plus > 0 ? "text-red-600 dark:text-red-400" : ""}`}>
              {formatCurrency(data.aging.d90_plus)}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!voidTarget}
        onOpenChange={(o) => { if (!o) { setVoidTarget(null); setVoidReason("") } }}
        title={`Void payment ${voidTarget?.paymentNumber ?? ""}`}
        description={`Voiding ${formatCurrency(voidTarget?.amount ?? 0)} re-opens the settled purchase orders, posts a balanced Dr Cash / Cr AP reversal entry, and records the void on the audit trail. This cannot be undone.`}
        confirmLabel="Void payment"
        variant="destructive"
        onConfirm={handleVoid}
      >
        <div className="space-y-1.5">
          <Label htmlFor="void-reason" className="text-caption">Reason (recorded on the audit trail)</Label>
          <Input
            id="void-reason"
            placeholder="e.g. duplicated entry, wrong bank account"
            value={voidReason}
            onChange={(e) => setVoidReason(e.target.value)}
          />
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={payOpen}
        onOpenChange={setPayOpen}
        title={`Pay supplier — ${data?.supplier.name ?? ""}`}
        description="One payment, allocated across the open purchase orders below. Each allocation may not exceed that PO's outstanding balance; a single balanced Dr AP / Cr Cash entry is posted."
        confirmLabel={`Record payment — ${formatCurrency(allocTotal)}`}
        onConfirm={handlePay}
      >
        <div className="space-y-3">
          {openPos.length === 0 ? (
            <div className="text-sm text-muted-foreground">No open purchase orders — nothing to settle.</div>
          ) : (
            <div className="space-y-2">
              {openPos.map((p) => (
                <div key={p.po_id} className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{p.po_number}</div>
                    <div className="text-xs text-muted-foreground">
                      received {formatCurrency(p.received_value)} · outstanding {formatCurrency(p.outstanding)}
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
                  Settle all outstanding
                </Button>
                <div className="text-muted-foreground">
                  Total: <span className="font-mono font-semibold text-foreground">{formatCurrency(allocTotal)}</span>
                </div>
              </div>
            </div>
          )}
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
            <Label htmlFor="sup-pay-ref" className="text-caption">Reference (optional)</Label>
            <Input id="sup-pay-ref" placeholder="e.g. cheque #4521" value={payRef} onChange={(e) => setPayRef(e.target.value)} />
          </div>
        </div>
      </ConfirmDialog>
    </div>
  )
}
