"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PageHeader } from "@/components/ui/page-header"
import { toast } from "@/hooks/use-toast"
import { staffService } from "@/services/api"
import type { Staff } from "@/types/api"
import { UserCog, Loader2, CheckCircle2, ArrowLeft, Mail, Phone, Briefcase } from "lucide-react"
import Link from "next/link"

export default function NewDirectorPage() {
  const router = useRouter()
  const [form, setForm] = useState({ name: "", email: "", phone: "", department: "", password: "" })
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)

  const update = (p: Partial<typeof form>) => setForm(prev => ({ ...prev, ...p }))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      await staffService.create({ full_name: form.name, email: form.email, phone: form.phone, department: form.department, password: form.password, role_name: "DIRECTOR" } as Partial<Staff>)
      toast({ title: "Director created successfully" })
      setSuccess(true)
      setTimeout(() => router.push("/admin/directors"), 1500)
    } catch (err: any) {
      toast({ title: err?.response?.data?.detail || "Failed to create director", variant: "destructive" })
    } finally { setLoading(false) }
  }

  if (success) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Card className="w-full max-w-md text-center">
          <CardContent className="pt-8 pb-8">
            <CheckCircle2 className="mx-auto h-12 w-12 text-green-600 mb-4" />
            <h2 className="text-xl font-semibold">Director Created</h2>
            <p className="text-sm text-muted-foreground mt-2">Redirecting to directors list...</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      <PageHeader
        title="Add New Director"
        description="Create a new director account for the school"
        actions={
          <Link href="/admin/directors">
            <Button variant="ghost" size="icon"><ArrowLeft className="h-4 w-4" /></Button>
          </Link>
        }
      />

      <Card shadow="default">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><UserCog className="h-5 w-5" /> Director Details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="director-new-full-name">Full Name</label>
              <Input id="director-new-full-name" placeholder="e.g. Dr. John Smith" value={form.name} onChange={e => update({ name: e.target.value })} required />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-2" htmlFor="director-new-email"><Mail className="h-3 w-3" /> Email</label>
                <Input id="director-new-email" type="email" placeholder="director@school.edu" value={form.email} onChange={e => update({ email: e.target.value })} required />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-2" htmlFor="director-new-phone"><Phone className="h-3 w-3" /> Phone</label>
                <Input id="director-new-phone" type="tel" placeholder="+251..." value={form.phone} onChange={e => update({ phone: e.target.value })} />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-2" htmlFor="director-new-department"><Briefcase className="h-3 w-3" /> Department</label>
                <Input id="director-new-department" placeholder="e.g. Academics" value={form.department} onChange={e => update({ department: e.target.value })} />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="director-new-password">Password</label>
                <Input id="director-new-password" type="password" placeholder="Set initial password" value={form.password} onChange={e => update({ password: e.target.value })} required />
              </div>
            </div>

            <div className="border-t pt-4 flex justify-end gap-3">
              <Link href="/admin/directors"><Button type="button" variant="outline">Cancel</Button></Link>
              <Button type="submit" className="gap-2" disabled={loading}>
                {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Creating...</> : "Create Director"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
