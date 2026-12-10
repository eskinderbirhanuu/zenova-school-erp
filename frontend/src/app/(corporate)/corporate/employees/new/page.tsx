"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PageHeader } from "@/components/ui/page-header"
import { useCorporateDepartments, useCreateCorporateEmployee } from "@/hooks/queries"
import { Loader2 } from "lucide-react"
import Link from "next/link"
import { toast } from "@/hooks/use-toast"

export default function NewEmployeePage() {
  const router = useRouter()
  const { data: departments } = useCorporateDepartments(false)
  const createMutation = useCreateCorporateEmployee()
  const [form, setForm] = useState({
    full_name: "", email: "", phone: "", department_id: "", position: "",
    employment_type: "full-time",
  })
  const [saving, setSaving] = useState(false)

  const setField = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }))

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.full_name.trim() || !form.email.trim()) {
      toast({ title: "Full name and email are required", variant: "destructive" })
      return
    }
    setSaving(true)
    try {
      // user_id is omitted on purpose: the backend provisions the linked user
      // account automatically (corporate admins cannot enumerate platform users).
      await createMutation.mutateAsync({
        full_name: form.full_name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim() || undefined,
        department_id: form.department_id || undefined,
        position: form.position.trim() || undefined,
        employment_type: form.employment_type,
      })
      toast({ title: "Employee created", description: "A linked user account was provisioned automatically." })
      router.push("/corporate/employees")
    } catch (err: any) {
      toast({
        title: "Create failed",
        description: err?.response?.data?.detail || "Email may already be in use",
        variant: "destructive",
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <PageHeader
        title="New Employee"
        description="Register a corporate employee — a user account is provisioned automatically"
        actions={<Link href="/corporate/employees"><Button variant="outline">Back to Employees</Button></Link>}
      />
      <Card>
        <CardHeader />
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="emp-name">Full name *</Label>
              <Input id="emp-name" value={form.full_name} onChange={e => setField("full_name", e.target.value)}
                     placeholder="e.g. Abebe Kebede" maxLength={200} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="emp-email">Email *</Label>
              <Input id="emp-email" type="email" value={form.email} onChange={e => setField("email", e.target.value)}
                     placeholder="employee@company.et" maxLength={200} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="emp-phone">Phone</Label>
              <Input id="emp-phone" value={form.phone} onChange={e => setField("phone", e.target.value)}
                     placeholder="+251..." maxLength={50} />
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
              <Input id="emp-position" value={form.position} onChange={e => setField("position", e.target.value)}
                     placeholder="e.g. Accountant" maxLength={100} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="emp-type">Employment type</Label>
              <select id="emp-type" value={form.employment_type} onChange={e => setField("employment_type", e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm">
                <option value="full-time">Full-time</option>
                <option value="part-time">Part-time</option>
                <option value="contract">Contract</option>
              </select>
            </div>
            <div className="flex gap-3 pt-2">
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Create Employee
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
