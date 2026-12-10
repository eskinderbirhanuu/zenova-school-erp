"use client"

import { useState } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useSuppliers, useCreateSupplier, usePurchaseOrderStats, usePurchaseOrders } from "@/hooks/queries"
import { formatCurrency, toNumber } from "@/lib/currency"
import { toast } from "@/hooks/use-toast"
import { Plus, ClipboardList } from "lucide-react"

const EMPTY_FORM = { name: "", contact_person: "", phone: "", email: "" }

function OnTimeBadge({ rate }: { rate: number | null }) {
  if (rate === null) return <span className="text-xs text-muted-foreground">—</span>
  const cls = rate >= 0.9 ? "bg-green-100 text-green-700" : rate >= 0.7 ? "bg-yellow-100 text-yellow-700" : "bg-red-100 text-red-700"
  return <span className={`rounded-full px-2 py-0.5 text-xs ${cls}`}>{Math.round(rate * 100)}%</span>
}

export default function InventorySuppliersPage() {
  const [search, setSearch] = useState("")
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [selectedSupplier, setSelectedSupplier] = useState<{ id: string; name: string } | null>(null)
  const { data: suppliersData, isLoading } = useSuppliers()
  const { data: stats } = usePurchaseOrderStats()
  // Per-supplier PO history loads only while a supplier row is expanded.
  const { data: supplierPOs, isLoading: posLoading } = usePurchaseOrders(
    selectedSupplier ? { supplier_id: selectedSupplier.id, limit: 50 } : undefined,
  )
  const createMutation = useCreateSupplier()

  const filtered = (suppliersData || []).filter((s: any) => !search || s.name?.toLowerCase().includes(search.toLowerCase()))
  const statsById = new Map((stats || []).map((s) => [s.supplier_id, s]))

  const handleCreate = async () => {
    if (!form.name) {
      toast({ title: "Supplier name is required", variant: "destructive" })
      return
    }
    try {
      await createMutation.mutateAsync({
        name: form.name,
        contact_person: form.contact_person || undefined,
        phone: form.phone || undefined,
        email: form.email || undefined,
      } as any)
      toast({ title: "Supplier created" })
      setForm(EMPTY_FORM)
      setShowForm(false)
    } catch (e: any) {
      toast({ title: "Failed to create supplier", description: e?.response?.data?.detail, variant: "destructive" })
    }
  }

  return (
    <div className="space-y-6">
      <GenericListPage
        title="Suppliers" description="Vendors, contacts and procurement performance"
        columns={[
          {
            key: "name", header: "Name", render: (s) => (
              <button
                type="button"
                className="text-left font-medium hover:underline"
                onClick={() => setSelectedSupplier(selectedSupplier?.id === s.id ? null : { id: s.id, name: s.name })}
              >
                {s.name}
              </button>
            ),
          },
          { key: "contact", header: "Contact Person", render: (s: any) => <span>{s.contact_person || "—"}</span> },
          { key: "phone", header: "Phone", render: (s: any) => <span>{s.phone || "—"}</span> },
          { key: "email", header: "Email", render: (s: any) => <span className="text-muted-foreground">{s.email || "—"}</span> },
          {
            key: "pos", header: "POs", render: (s: any) => {
              const st = statsById.get(s.id)
              if (!st) return <span className="text-xs text-muted-foreground">0</span>
              return (
                <span className="text-xs">
                  {st.total_pos} ({st.open_pos} open)
                </span>
              )
            },
          },
          {
            key: "ontime", header: "On-time", render: (s: any) => {
              const st = statsById.get(s.id)
              return st ? <OnTimeBadge rate={st.on_time_rate} /> : <span className="text-xs text-muted-foreground">—</span>
            },
          },
        ]}
        data={filtered} keyExtractor={(s) => s.id}
        loading={isLoading} searchPlaceholder="Search suppliers..." onSearch={setSearch}
        onCreateLabel="Add Supplier" onCreateClick={() => setShowForm(!showForm)}
        emptyTitle="No suppliers found"
      />

      {/* Procurement rollups across all suppliers (incl. unlinked PO suppliers) */}
      {(stats || []).length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardList className="h-4 w-4" />Procurement overview
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="p-3 font-medium">Supplier</th>
                  <th className="p-3 font-medium">Total POs</th>
                  <th className="p-3 font-medium">Open</th>
                  <th className="p-3 font-medium">Received</th>
                  <th className="p-3 font-medium">Outstanding units</th>
                  <th className="p-3 font-medium">Received value</th>
                  <th className="p-3 font-medium">On-time</th>
                </tr>
              </thead>
              <tbody>
                {(stats || []).map((s) => (
                  <tr
                    key={s.supplier_id || s.supplier}
                    className="cursor-pointer border-b last:border-0 hover:bg-muted/50"
                    onClick={() => setSelectedSupplier(
                      s.supplier_id && selectedSupplier?.id !== s.supplier_id ? { id: s.supplier_id, name: s.supplier } : null,
                    )}
                  >
                    <td className="p-3 font-medium">
                      {s.supplier}
                      {!s.supplier_id && <span className="ml-1 text-xs text-muted-foreground">(not linked)</span>}
                    </td>
                    <td className="p-3">{s.total_pos}</td>
                    <td className="p-3">{s.open_pos}</td>
                    <td className="p-3">{s.received_pos}</td>
                    <td className="p-3">{toNumber(s.outstanding_units)}</td>
                    <td className="p-3 font-mono">{formatCurrency(s.received_value)}</td>
                    <td className="p-3"><OnTimeBadge rate={s.on_time_rate} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Purchase-order history for the selected supplier */}
      {selectedSupplier && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              <span>Purchase orders · {selectedSupplier.name}</span>
              <Button variant="ghost" size="sm" onClick={() => setSelectedSupplier(null)}>Close</Button>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {posLoading ? (
              <p className="p-6 text-sm text-muted-foreground">Loading purchase orders…</p>
            ) : (supplierPOs || []).length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">No purchase orders for this supplier yet.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="p-3 font-medium">PO #</th>
                    <th className="p-3 font-medium">Expected</th>
                    <th className="p-3 font-medium">Lines</th>
                    <th className="p-3 font-medium">Total</th>
                    <th className="p-3 font-medium">Received</th>
                    <th className="p-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(supplierPOs || []).map((p) => (
                    <tr key={p.id} className="border-b last:border-0 hover:bg-muted/50">
                      <td className="p-3 font-mono text-xs">{p.po_number}</td>
                      <td className="p-3">{p.expected_date || "—"}</td>
                      <td className="p-3">{p.items?.length ?? 0}</td>
                      <td className="p-3 font-mono">{formatCurrency(p.total_amount ?? 0)}</td>
                      <td className="p-3 text-muted-foreground">{p.received_at ? new Date(p.received_at).toLocaleDateString() : "—"}</td>
                      <td className="p-3"><span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs">{p.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      )}

      {showForm && (
        <Card>
          <CardHeader><CardTitle>New Supplier</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Input placeholder="Supplier Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input placeholder="Contact Person" value={form.contact_person} onChange={(e) => setForm({ ...form, contact_person: e.target.value })} />
            <Input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <Input placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <div className="sm:col-span-2 flex gap-2">
              <Button onClick={handleCreate}><Plus className="mr-2 h-4 w-4" />Create</Button>
              <Button variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
