"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { PageHeader } from "@/components/ui/page-header"
import { useCreateCorporateDepartment } from "@/hooks/queries"
import { Loader2 } from "lucide-react"
import Link from "next/link"
import { toast } from "@/hooks/use-toast"

export default function NewDepartmentPage() {
  const router = useRouter()
  const createMutation = useCreateCorporateDepartment()
  const [form, setForm] = useState({ name: "", code: "", description: "" })
  const [saving, setSaving] = useState(false)

  const setField = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }))

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim() || !form.code.trim()) {
      toast({ title: "Name and code are required", variant: "destructive" })
      return
    }
    setSaving(true)
    try {
      await createMutation.mutateAsync({
        name: form.name.trim(),
        code: form.code.trim().toUpperCase(),
        description: form.description.trim() || undefined,
      })
      toast({ title: "Department created" })
      router.push("/corporate/departments")
    } catch (err: any) {
      toast({
        title: "Create failed",
        description: err?.response?.data?.detail || "Department name or code may already exist",
        variant: "destructive",
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <PageHeader
        title="New Department"
        description="Create a corporate department"
        actions={<Link href="/corporate/departments"><Button variant="outline">Back to Departments</Button></Link>}
      />
      <Card>
        <CardHeader />
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="dept-name">Name *</Label>
              <Input id="dept-name" value={form.name} onChange={e => setField("name", e.target.value)}
                     placeholder="e.g. Human Resources" maxLength={100} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="dept-code">Code *</Label>
              <Input id="dept-code" value={form.code} onChange={e => setField("code", e.target.value)}
                     placeholder="e.g. HR" maxLength={20} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="dept-desc">Description</Label>
              <Textarea id="dept-desc" value={form.description} onChange={e => setField("description", e.target.value)}
                        placeholder="What does this department do?" rows={3} maxLength={500} />
            </div>
            <div className="flex gap-3 pt-2">
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Create Department
              </Button>
              <Button type="button" variant="outline" onClick={() => router.push("/corporate/departments")}>
                Cancel
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
