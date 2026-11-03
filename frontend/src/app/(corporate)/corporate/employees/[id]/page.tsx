"use client"

import { useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PageHeader } from "@/components/ui/page-header"
import { StatusBadge } from "@/components/ui/status-badge"
import { useCorporateEmployee, useCorporateDepartments, useUpdateCorporateEmployee } from "@/hooks/queries"
import { Loader2 } from "lucide-react"
import Link from "next/link"
import { toast } from "@/hooks/use-toast"

export default function EditEmployeePage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const id = params?.id
  const { data: employee, isLoading } = useCorporateEmployee(id)
  const { data: departments } = useCorporateDepartments(false)
  const updateMutation = useUpdateCorporateEmployee()
  const [form, setForm] = useState({
    full_name: "", email: "", phone: "", department_id: "", position: "", status: "active",
  })
  const [saving, setSaving] = useState(false)

  // react-hooks/set-state-in-effect: this effect seeds an EDITABLE form from
  // fetched server data. It must re-seed whenever `employee` changes (a refetch
  // or a different employee id), which a lazy useState initialiser cannot do,
  // and the form is not submitted in the same tick as the fetch. Resetting the
  // draft on data change is the intended behaviour.
  useEffect(() => {
    if (employee) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setForm({
        full_name: (employee as any).full_name || "",
        email: (employee as any).email || "",
        phone: (employee as any).phone || "",
        department_id: (employee as any).department_id || "",
        position: (employee as any).position || "",
        status: (employee as any).status || "active",
      })
    }
  }, [employee])

  const setField = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }))

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!id) return
    setSaving(true)
    try {
      await updateMutation.mutateAsync({
        id,
        data: {
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim() || undefined,
          department_id: form.department_id || undefined,
          position: form.position.trim() || undefined,
          status: form.status,
        },
      })
      toast({ title: "Employee updated" })
      router.push("/corporate/employees")
    } catch (err: any) {
      toast({
        title: "Update failed",
        description: err?.response?.data?.detail || "Please check the form and try again",
        variant: "destructive",
      })
    } finally {
      setSaving(false)
    }
  }

  if (isLoading) {
    return <div className="flex items-center justify-center min-h-[60vh]"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>
  }
  if (!employee) {
    return (
      <div className="space-y-6">
        <PageHeader title="Employee not found" description="This employee does not exist or was deleted"
                    actions={<Link href="/corporate/employees"><Button variant="outline">Back to Employees</Button></Link>} />
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <PageHeader
        title={`Edit — ${(employee as any).full_name}`}
        description={`Employee ID ${(employee as any).employee_id}`}
        actions={
          <div className="flex items-center gap-3">
            <StatusBadge status={(employee as any).status === "active" ? "Active" : "Inactive"}
                         variant={(employee as any).status === "active" ? "success" : "default"} />
            <Link href="/corporate/employees"><Button variant="outline">Back</Button></Link>
          </div>
        }
      />
      <Card>
        <CardHeader />
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="emp-name">Full name *</Label>
              <Input id="emp-name" value={form.full_name} onChange={e => setField("full_name", e.target.value)} required maxLength={200} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="emp-email">Email *</Label>
              <Input id="emp-email" type="email" value={form.email} onChange={e => setField("email", e.target.value)} required maxLength={200} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="emp-phone">Phone</Label>
              <Input id="emp-phone" value={form.phone} onChange={e => setField("phone", e.target.value)} maxLength={50} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="emp-dept">Department</Label>
              <select id="emp-dept" value={form.department_id} onChange={e => setField("department_id", e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm">
                <option value="">— No department —</option>
                {(departments || []).map((d: any) => (
                  <option key={d.id} value={d.id}>{d.name} ({d.code})</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="emp-position">Position</Label>
              <Input id="emp-position" value={form.position} onChange={e => setField("position", e.target.value)} maxLength={100} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="emp-status">Status</Label>
              <select id="emp-status" value={form.status} onChange={e => setField("status", e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm">
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
            <div className="flex gap-3 pt-2">
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Save Changes
              </Button>
              <Button type="button" variant="outline" onClick={() => router.push("/corporate/employees")}>
                Cancel
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
