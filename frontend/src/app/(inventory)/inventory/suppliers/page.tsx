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
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    nameRequired: "Supplier name is required", created: "Supplier created",
    createFailed: "Failed to create supplier",
    title: "Suppliers", description: "Vendors, contacts and procurement performance",
    colName: "Name", colContact: "Contact Person", colPhone: "Phone", colEmail: "Email",
    colPos: "POs", posCount: "{total} ({open} open)", colOnTime: "On-time",
    searchPlaceholder: "Search suppliers...", addSupplier: "Add Supplier",
    emptyTitle: "No suppliers found", overview: "Procurement overview",
    thSupplier: "Supplier", thTotalPos: "Total POs", thOpen: "Open", thReceived: "Received",
    thOutstandingUnits: "Outstanding units", thReceivedValue: "Received value", thOnTime: "On-time",
    notLinked: "(not linked)", purchaseOrders: "Purchase orders · {name}", close: "Close",
    loadingPos: "Loading purchase orders…", noPos: "No purchase orders for this supplier yet.",
    thPo: "PO #", thExpected: "Expected", thLines: "Lines", thTotal: "Total", thStatus: "Status",
    newSupplier: "New Supplier", supplierName: "Supplier Name", contactPerson: "Contact Person",
    phone: "Phone", email: "Email", create: "Create", cancel: "Cancel",
  },
  am: {
    nameRequired: "የአቅራቢ ስም ያስፈልጋል", created: "አቅራቢ ተፈጥሯል",
    createFailed: "አቅራቢ መፍጠር አልተሳካም",
    title: "አቅራቢዎች", description: "ሻጮች፣ እውቂያዎች እና የግዢ አፈጻጸም",
    colName: "ስም", colContact: "የእውቂያ ሰው", colPhone: "ስልክ", colEmail: "ኢሜይል",
    colPos: "የግዢ ትዕዛዞች", posCount: "{total} ({open} ክፍት)", colOnTime: "በሰዓቱ",
    searchPlaceholder: "አቅራቢዎችን ፈልግ...", addSupplier: "አቅራቢ ጨምር",
    emptyTitle: "ምንም አቅራቢዎች አልተገኙም", overview: "የግዢ አጠቃላይ እይታ",
    thSupplier: "አቅራቢ", thTotalPos: "ጠቅላላ ትዕዛዞች", thOpen: "ክፍት", thReceived: "የተቀበለ",
    thOutstandingUnits: "ቀሪ ክፍሎች", thReceivedValue: "የተቀበለው ዋጋ", thOnTime: "በሰዓቱ",
    notLinked: "(ያልተገናኘ)", purchaseOrders: "የግዢ ትዕዛዞች · {name}", close: "ዝጋ",
    loadingPos: "የግዢ ትዕዛዞችን በመጫን ላይ…", noPos: "ለዚህ አቅራቢ እስካሁን የግዢ ትዕዛዞች የሉም።",
    thPo: "የትዕዛዝ ቁጥር", thExpected: "የሚጠበቅበት", thLines: "መስመሮች", thTotal: "ጠቅላላ", thStatus: "ሁኔታ",
    newSupplier: "አዲስ አቅራቢ", supplierName: "የአቅራቢ ስም", contactPerson: "የእውቂያ ሰው",
    phone: "ስልክ", email: "ኢሜይል", create: "ፍጠር", cancel: "ተወው",
  },
  om: {
    nameRequired: "Maqaan dhiyeessaa barbaachisa", created: "Dhiyeessaan uumameera",
    createFailed: "Dhiyeessaa uumuu hin dandeenye",
    title: "Dhiyeessitoota", description: "Gurgurtoota, quunnamtii fi raawwii bittaa",
    colName: "Maqaa", colContact: "Nama Quunnamtii", colPhone: "Bilbila", colEmail: "Imeeylii",
    colPos: "Ajajoota Bittaa", posCount: "{total} ({open} banaa)", colOnTime: "Yeroo irratti",
    searchPlaceholder: "Dhiyeessitoota barbaadi...", addSupplier: "Dhiyeessaa Dabali",
    emptyTitle: "Dhiyeessitoota hin argamne", overview: "Ilaalcha waliigalaa bittaa",
    thSupplier: "Dhiyeessaa", thTotalPos: "Waliigala Ajajoota", thOpen: "Banaa", thReceived: "Fudhatame",
    thOutstandingUnits: "Ramaddiiwwan hafan", thReceivedValue: "Gatii fudhatame", thOnTime: "Yeroo irratti",
    notLinked: "(hin hidhamne)", purchaseOrders: "Ajajoota bittaa · {name}", close: "Cufi",
    loadingPos: "Ajajoota bittaa fechaa jira…", noPos: "Ammaaf dhiyeessaa kanaaf ajajni bittaa hin jiru.",
    thPo: "Lakkoofsa Ajajaa", thExpected: "Eegame", thLines: "Sararaawwan", thTotal: "Waliigala", thStatus: "Haala",
    newSupplier: "Dhiyeessaa Haaraa", supplierName: "Maqaa Dhiyeessaa", contactPerson: "Nama Quunnamtii",
    phone: "Bilbila", email: "Imeeylii", create: "Uumi", cancel: "Dhiisi",
  },
  ti: {
    nameRequired: "ስም ኣቕራቢ የድሊ", created: "ኣቕራቢ ተፈጢሩ",
    createFailed: "ኣቕራቢ ምፍጣር ኣይተኻእለን",
    title: "ኣቕረብቲ", description: "ሻጫውቲ፣ ርክባትን ብቕዓት ግዢን",
    colName: "ስም", colContact: "ሰብ ርክብ", colPhone: "ስልኪ", colEmail: "ኢመይል",
    colPos: "ትእዛዛት ግዢ", posCount: "{total} ({open} ክፉት)", colOnTime: "ኣብ ግዜኡ",
    searchPlaceholder: "ኣቕረብቲ ድለ...", addSupplier: "ኣቕራቢ ወስኽ",
    emptyTitle: "ኣቕረብቲ ኣይተረኽቡን", overview: "ሓፈሻዊ ትዕይንቲ ግዢ",
    thSupplier: "ኣቕራቢ", thTotalPos: "ጠቕላላ ትእዛዛት ግዢ", thOpen: "ክፉት", thReceived: "ዝተቐበለ",
    thOutstandingUnits: "ቀሪ ኣሃዛት", thReceivedValue: "ዝተቐበለ ዋጋ", thOnTime: "ኣብ ግዜኡ",
    notLinked: "(ዘይተሓሓዘ)", purchaseOrders: "ትእዛዛት ግዢ · {name}", close: "ዕጾ",
    loadingPos: "ትእዛዛት ግዢ ይጽዓን ኣሎ…", noPos: "ንዚኣቕራቢ እዚ ክሳብ ሕጂ ትእዛዝ ግዢ የለን።",
    thPo: "ቁጽሪ ትእዛዝ", thExpected: "ዝተጽበየ", thLines: "መስመራት", thTotal: "ጠቕላላ", thStatus: "ኩነታት",
    newSupplier: "ሓድሽ ኣቕራቢ", supplierName: "ስም ኣቕራቢ", contactPerson: "ሰብ ርክብ",
    phone: "ስልኪ", email: "ኢመይል", create: "ፍጠር", cancel: "ሰርዝ",
  },
}

const EMPTY_FORM = { name: "", contact_person: "", phone: "", email: "" }

function OnTimeBadge({ rate }: { rate: number | null }) {
  if (rate === null) return <span className="text-xs text-muted-foreground">—</span>
  const cls = rate >= 0.9 ? "bg-green-100 text-green-700" : rate >= 0.7 ? "bg-yellow-100 text-yellow-700" : "bg-red-100 text-red-700"
  return <span className={`rounded-full px-2 py-0.5 text-xs ${cls}`}>{Math.round(rate * 100)}%</span>
}

export default function InventorySuppliersPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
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
      toast({ title: t.nameRequired, variant: "destructive" })
      return
    }
    try {
      await createMutation.mutateAsync({
        name: form.name,
        contact_person: form.contact_person || undefined,
        phone: form.phone || undefined,
        email: form.email || undefined,
      } as any)
      toast({ title: t.created })
      setForm(EMPTY_FORM)
      setShowForm(false)
    } catch (e: any) {
      toast({ title: t.createFailed, description: e?.response?.data?.detail, variant: "destructive" })
    }
  }

  return (
    <div className="space-y-6">
      <GenericListPage
        title={t.title} description={t.description}
        columns={[
          {
            key: "name", header: t.colName, render: (s) => (
              <button
                type="button"
                className="text-left font-medium hover:underline"
                onClick={() => setSelectedSupplier(selectedSupplier?.id === s.id ? null : { id: s.id, name: s.name })}
              >
                {s.name}
              </button>
            ),
          },
          { key: "contact", header: t.colContact, render: (s: any) => <span>{s.contact_person || "—"}</span> },
          { key: "phone", header: t.colPhone, render: (s: any) => <span>{s.phone || "—"}</span> },
          { key: "email", header: t.colEmail, render: (s: any) => <span className="text-muted-foreground">{s.email || "—"}</span> },
          {
            key: "pos", header: t.colPos, render: (s: any) => {
              const st = statsById.get(s.id)
              if (!st) return <span className="text-xs text-muted-foreground">0</span>
              return (
                <span className="text-xs">
                  {t.posCount.replace("{total}", String(st.total_pos)).replace("{open}", String(st.open_pos))}
                </span>
              )
            },
          },
          {
            key: "ontime", header: t.colOnTime, render: (s: any) => {
              const st = statsById.get(s.id)
              return st ? <OnTimeBadge rate={st.on_time_rate} /> : <span className="text-xs text-muted-foreground">—</span>
            },
          },
        ]}
        data={filtered} keyExtractor={(s) => s.id}
        loading={isLoading} searchPlaceholder={t.searchPlaceholder} onSearch={setSearch}
        onCreateLabel={t.addSupplier} onCreateClick={() => setShowForm(!showForm)}
        emptyTitle={t.emptyTitle}
      />

      {/* Procurement rollups across all suppliers (incl. unlinked PO suppliers) */}
      {(stats || []).length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardList className="h-4 w-4" />{t.overview}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="p-3 font-medium">{t.thSupplier}</th>
                  <th className="p-3 font-medium">{t.thTotalPos}</th>
                  <th className="p-3 font-medium">{t.thOpen}</th>
                  <th className="p-3 font-medium">{t.thReceived}</th>
                  <th className="p-3 font-medium">{t.thOutstandingUnits}</th>
                  <th className="p-3 font-medium">{t.thReceivedValue}</th>
                  <th className="p-3 font-medium">{t.thOnTime}</th>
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
                      {!s.supplier_id && <span className="ml-1 text-xs text-muted-foreground">{t.notLinked}</span>}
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
              <span>{t.purchaseOrders.replace("{name}", selectedSupplier.name)}</span>
              <Button variant="ghost" size="sm" onClick={() => setSelectedSupplier(null)}>{t.close}</Button>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {posLoading ? (
              <p className="p-6 text-sm text-muted-foreground">{t.loadingPos}</p>
            ) : (supplierPOs || []).length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">{t.noPos}</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="p-3 font-medium">{t.thPo}</th>
                    <th className="p-3 font-medium">{t.thExpected}</th>
                    <th className="p-3 font-medium">{t.thLines}</th>
                    <th className="p-3 font-medium">{t.thTotal}</th>
                    <th className="p-3 font-medium">{t.thReceived}</th>
                    <th className="p-3 font-medium">{t.thStatus}</th>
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
          <CardHeader><CardTitle>{t.newSupplier}</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Input placeholder={t.supplierName} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input placeholder={t.contactPerson} value={form.contact_person} onChange={(e) => setForm({ ...form, contact_person: e.target.value })} />
            <Input placeholder={t.phone} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <Input placeholder={t.email} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <div className="sm:col-span-2 flex gap-2">
              <Button onClick={handleCreate}><Plus className="mr-2 h-4 w-4" />{t.create}</Button>
              <Button variant="outline" onClick={() => setShowForm(false)}>{t.cancel}</Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
