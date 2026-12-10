"use client"

import { useRef, useState } from "react"
import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"
import { usePayments, useStudents, useInvoices } from "@/hooks/queries"
import { financeService } from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { Download, Upload, DollarSign, Loader2, X } from "lucide-react"
import api from "@/services/api"

function newIdempotencyKey() {
  return `pay-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export default function PaymentsPage() {
  const { data: payments, isLoading, refetch } = usePayments({ limit: 100 } as any)
  const { data: students } = useStudents({ limit: 500 } as any)
  const { data: invoices } = useInvoices({ limit: 200 } as any)

  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [importing, setImporting] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const [form, setForm] = useState({
    invoice_id: "",
    student_id: "",
    amount: "",
    payment_method: "cash",
    reference: "",
    payment_date: new Date().toISOString().slice(0, 10),
    idempotency_key: newIdempotencyKey(),
  })

  const setField = (k: string, v: string) => setForm(p => ({ ...p, [k]: v }))

  // When an invoice is picked, default the student and prefill the outstanding balance
  const handleInvoiceChange = (invoiceId: string) => {
    const inv = (invoices || []).find((i: any) => i.id === invoiceId)
    const outstanding = inv ? Number(inv.total_amount) - Number(inv.paid_amount || 0) : null
    setForm(p => ({
      ...p,
      invoice_id: invoiceId,
      student_id: inv?.student_id || p.student_id,
      amount: outstanding && outstanding > 0 ? outstanding.toFixed(2) : p.amount,
    }))
  }

  const handleSubmit = async () => {
    const amount = parseFloat(form.amount)
    if (!form.student_id || !form.invoice_id) {
      toast({ title: "Missing fields", description: "Invoice and student are required", variant: "destructive" })
      return
    }
    if (!amount || amount <= 0) {
      toast({ title: "Invalid amount", description: "Enter a payment amount greater than zero", variant: "destructive" })
      return
    }
    setSaving(true)
    try {
      await financeService.payments.create({
        invoice_id: form.invoice_id,
        student_id: form.student_id,
        amount,
        payment_method: form.payment_method,
        reference: form.reference || undefined,
        payment_date: form.payment_date,
        idempotency_key: form.idempotency_key,
      } as any)
      toast({ title: "Payment recorded" })
      refetch()
      setShowForm(false)
      setForm(f => ({ ...f, invoice_id: "", student_id: "", amount: "", reference: "", idempotency_key: newIdempotencyKey() }))
    } catch (err: any) {
      toast({ title: err?.response?.data?.detail || "Failed to record payment", variant: "destructive" })
    } finally { setSaving(false) }
  }

  const exportExcel = () => {
    api.get("/payments/export-excel", { responseType: "blob" }).then((res: any) => {
      const url = URL.createObjectURL(new Blob([res.data]))
      const a = document.createElement("a"); a.href = url; a.download = "payments.xlsx"; a.click()
      URL.revokeObjectURL(url)
    }).catch(() => toast({ title: "Export failed", variant: "destructive" }))
  }

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    setImporting(true)
    const formData = new FormData()
    formData.append("file", f)
    try {
      const res = await api.post("/payments/import-excel", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      toast({ title: res.data.message || "Payments imported" })
      refetch()
    } catch (err: any) {
      toast({ title: err.response?.data?.detail || "Import failed", variant: "destructive" })
    }
    setImporting(false)
    if (fileRef.current) fileRef.current.value = ""
  }

  const openPayments = (invoices || []).filter((i: any) => {
    const outstanding = Number(i.total_amount) - Number(i.paid_amount || 0)
    return i.status !== "paid" && outstanding > 0
  })

  return (
    <>
      <input ref={fileRef} type="file" accept=".xlsx,.xls" onChange={handleImport} className="hidden" />

      {showForm && (
        <Card className="mb-6">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-lg">Record Payment</CardTitle>
            <Button variant="ghost" size="icon" onClick={() => setShowForm(false)}><X className="h-4 w-4" /></Button>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Invoice *</Label>
                <Select value={form.invoice_id} onValueChange={handleInvoiceChange}>
                  <SelectTrigger><SelectValue placeholder="Select invoice..." /></SelectTrigger>
                  <SelectContent>
                    {openPayments.map((i: any) => (
                      <SelectItem key={i.id} value={i.id}>
                        {i.invoice_number} · {i.student_name || i.student_id} · outstanding {(Number(i.total_amount) - Number(i.paid_amount || 0)).toFixed(2)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Student *</Label>
                <Select value={form.student_id} onValueChange={v => setField("student_id", v)}>
                  <SelectTrigger><SelectValue placeholder="Auto-filled from invoice" /></SelectTrigger>
                  <SelectContent>
                    {(students || []).map((s: any) => (
                      <SelectItem key={s.id} value={s.id}>{s.full_name || `${s.first_name} ${s.last_name}`} ({s.student_id})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Amount *</Label>
                <Input type="number" min="0" step="0.01" placeholder="0.00"
                  value={form.amount} onChange={e => setField("amount", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Method</Label>
                <Select value={form.payment_method} onValueChange={v => setField("payment_method", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["cash", "bank_transfer", "card", "mobile_money", "cheque"].map(m => (
                      <SelectItem key={m} value={m}>{m.replace("_", " ")}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Reference</Label>
                <Input placeholder="Receipt note (optional)"
                  value={form.reference} onChange={e => setField("reference", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Payment Date</Label>
                <Input type="date" value={form.payment_date}
                  onChange={e => setField("payment_date", e.target.value)} />
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-5">
              <Button variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
              <Button onClick={handleSubmit} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <DollarSign className="h-4 w-4 mr-2" />}
                Record Payment
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <GenericListPage
        title="Payments" description="View all payment transactions"
        columns={[
          { key: "ref", header: "Reference", render: (p: any) => <span className="font-mono text-xs text-muted-foreground">{p.payment_number || p.reference || p.id?.slice(0, 8)}</span> },
          { key: "payer", header: "Payer", render: (p: any) => <span>{p.payer_name || p.student_name || "—"}</span> },
          { key: "amount", header: "Amount", render: (p: any) => <span className="font-mono">{Number(p.amount || 0).toFixed(2)}</span> },
          { key: "method", header: "Method", render: (p: any) => <span>{p.payment_method || "—"}</span> },
          { key: "status", header: "Status", render: (p: any) => <StatusBadge status={p.status || "completed"} /> },
        ]}
        actions={
          <div className="flex gap-2">
            <Button onClick={() => setShowForm(v => !v)}>
              <DollarSign className="mr-2 h-4 w-4" /> Record Payment
            </Button>
            <Button variant="outline" disabled={importing} onClick={() => fileRef.current?.click()}>
              <Upload className="mr-2 h-4 w-4" />{importing ? "Importing..." : "Import"}
            </Button>
            <Button variant="outline" onClick={exportExcel}><Download className="mr-2 h-4 w-4" />Export</Button>
          </div>
        }
        data={payments || []} keyExtractor={(p: any) => p.id}
        loading={isLoading} emptyTitle="No payments found"
      />
    </>
  )
}
