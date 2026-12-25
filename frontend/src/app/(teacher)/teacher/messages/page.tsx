"use client"

import { useState } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { TokenBadge } from "@/components/ui/token-badge"
import api from "@/services/api"
import { useMessages, useMyStudents, useStudentGuardians } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import { Loader2, Send, Plus, X, Users, AtSign } from "lucide-react"

export default function TeacherMessagesPage() {
  const [showCompose, setShowCompose] = useState(false)
  const [sending, setSending] = useState(false)
  const [selectedStudent, setSelectedStudent] = useState<string | undefined>()
  const [form, setForm] = useState({ recipient_email: "", subject: "", message: "" })
  const { data: messagesData, isLoading, refetch } = useMessages({ limit: 200 })
  const { data: studentsData, isLoading: studentsLoading } = useMyStudents()
  const { data: guardiansData, isLoading: guardiansLoading } = useStudentGuardians(selectedStudent)

  const messages = (messagesData ?? []).map((m: any) => ({
    id: m.id,
    from: m.sender_name || m.sender_id || "System",
    subject: m.subject || "(No subject)",
    message: m.message || m.body || "",
    date: m.created_at ? new Date(m.created_at).toLocaleDateString() : "—",
    is_read: m.is_read || m.read_at !== null,
  }))

  const students = (studentsData ?? []) as any[]
  const guardians = ((guardiansData as any)?.guardians ?? []) as {
    id: string; full_name: string; relationship: string | null; email: string | null
  }[]
  const messagable = guardians.filter((g) => g.email)

  const pickGuardian = (email: string, name: string) => {
    setForm((p) => ({ ...p, recipient_email: email, subject: p.subject || `Regarding ${name}` }))
    setShowCompose(true)
    toast({ title: "Recipient selected", description: name })
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.subject || !form.message) {
      toast({ title: "Subject and message required", variant: "destructive" })
      return
    }
    setSending(true)
    try {
      await api.post("/messages", form)
      toast({ title: "Message sent" })
      setShowCompose(false)
      setSelectedStudent(undefined)
      setForm({ recipient_email: "", subject: "", message: "" })
      refetch()
    } catch (err: any) {
      toast({ title: err.response?.data?.detail || "Failed to send", variant: "destructive" })
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="space-y-6">
      <GenericListPage
        title="Messages" description="View your messages and announcements"
        columns={[
          { key: "from", header: "From", render: (m) => <span className="font-medium">{m.from}</span> },
          { key: "subject", header: "Subject", render: (m) => <span>{m.subject}</span> },
          { key: "message", header: "Message", render: (m) => <span className="text-muted-foreground max-w-[250px] truncate block">{m.message}</span> },
          { key: "date", header: "Date", render: (m) => <span className="text-muted-foreground">{m.date}</span> },
          { key: "read", header: "", render: (m) => !m.is_read ? <span className="flex h-2 w-2 rounded-full bg-blue-500" aria-label="Unread" /> : null },
        ]}
        data={messages} keyExtractor={(m) => m.id}
        loading={isLoading} emptyTitle="No messages"
        actions={<Button onClick={() => setShowCompose(!showCompose)}>{showCompose ? <X className="mr-2 h-4 w-4" /> : <Plus className="mr-2 h-4 w-4" />}{showCompose ? "Cancel" : "Compose"}</Button>}
      />

      {showCompose && (
        <Card>
          <CardHeader>
            <CardTitle>Send Message to a Parent</CardTitle>
            <CardDescription>Pick one of your students, then choose the guardian to write to</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSend} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="student-pick">Student</Label>
                <select
                  id="student-pick"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={selectedStudent ?? ""}
                  onChange={(e) => { setSelectedStudent(e.target.value || undefined); setForm((p) => ({ ...p, recipient_email: "" })) }}
                >
                  <option value="">{studentsLoading ? "Loading students…" : "Select a student…"}</option>
                  {students.map((s: any) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name || `${s.first_name ?? ""} ${s.middle_name ?? ""} ${s.last_name ?? ""}`.trim()}
                      {s.student_id ? ` (${s.student_id})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              {selectedStudent && (
                <div className="space-y-2">
                  <Label>Guardian</Label>
                  {guardiansLoading ? (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading guardians…</div>
                  ) : messagable.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No linked parent accounts with an email for this student yet.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {messagable.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => pickGuardian(g.email!, g.full_name)}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                            form.recipient_email === g.email
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-card hover:border-primary/40 hover:bg-muted"
                          }`}
                        >
                          <AtSign className="h-3 w-3" aria-hidden="true" />
                          {g.full_name}
                          {g.relationship && <span className="opacity-70">({g.relationship})</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <Label>Recipient Email <span className="text-xs text-muted-foreground">(or type one directly)</span></Label>
                <Input
                  type="email"
                  value={form.recipient_email}
                  onChange={e => setForm(p => ({ ...p, recipient_email: e.target.value }))}
                  placeholder="parent@school.com"
                />
              </div>
              <div className="space-y-2">
                <Label>Subject</Label>
                <Input value={form.subject} onChange={e => setForm(p => ({ ...p, subject: e.target.value }))} required placeholder="Message subject" />
              </div>
              <div className="space-y-2">
                <Label>Message</Label>
                <textarea
                  value={form.message}
                  onChange={e => setForm(p => ({ ...p, message: e.target.value }))}
                  required
                  rows={4}
                  placeholder="Type your message..."
                  className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm"
                />
              </div>
              <div className="flex justify-end">
                <Button type="submit" disabled={sending}>
                  {sending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Send className="mr-2 h-4 w-4" />}
                  Send Message
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Users className="h-4 w-4 text-primary" aria-hidden="true" /> My Students
          </CardTitle>
          <CardDescription>{students.length} students across your assigned classes — pick one in the compose form to reach their guardians</CardDescription>
        </CardHeader>
        <CardContent>
          {studentsLoading ? (
            <div className="flex items-center justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-hidden="true" /></div>
          ) : students.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No class assignments yet — guardians appear once the school assigns your grades.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {students.slice(0, 40).map((s: any) => (
                <TokenBadge key={s.id} variant="neutral">{s.full_name || `${s.first_name ?? ""} ${s.last_name ?? ""}`.trim()}</TokenBadge>
              ))}
              {students.length > 40 && <TokenBadge variant="info">+{students.length - 40} more</TokenBadge>}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
