"use client"

import { useState } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { TokenBadge } from "@/components/ui/token-badge"
import { PageHeader } from "@/components/ui/page-header"
import api from "@/services/api"
import { useMessages, useStudentGuardians } from "@/hooks/queries"
import { useStudents } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import { Loader2, Send, Plus, X, Users, AtSign, Megaphone } from "lucide-react"

export default function DirectorMessagesPage() {
  const [showCompose, setShowCompose] = useState(false)
  const [broadcast, setBroadcast] = useState(false)
  const [sending, setSending] = useState(false)
  const [studentQuery, setStudentQuery] = useState("")
  const [selectedStudent, setSelectedStudent] = useState<string | undefined>()
  const [form, setForm] = useState({ recipient_email: "", subject: "", message: "" })
  const { data: messagesData, isLoading, refetch } = useMessages({ limit: 200 })
  const { data: studentsData } = useStudents({ limit: 200 } as any)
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
  const matchedStudents = students.filter((s: any) => {
    if (!studentQuery) return false
    const hay = `${s.full_name ?? ""} ${s.first_name ?? ""} ${s.middle_name ?? ""} ${s.last_name ?? ""} ${s.student_id ?? ""}`.toLowerCase()
    return hay.includes(studentQuery.toLowerCase())
  }).slice(0, 6)

  const guardians = ((guardiansData as any)?.guardians ?? []) as {
    id: string; full_name: string; relationship: string | null; email: string | null
  }[]
  const messagable = guardians.filter((g) => g.email)

  const pickGuardian = (email: string, name: string) => {
    setForm((p) => ({ ...p, recipient_email: email, subject: p.subject || `Regarding ${name}` }))
    setShowCompose(true)
    setBroadcast(false)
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
      toast({
        title: broadcast ? "Announcement sent" : "Message sent",
        description: broadcast ? "Delivered to the school admin for distribution." : undefined,
      })
      setShowCompose(false)
      setSelectedStudent(undefined)
      setStudentQuery("")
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
      <PageHeader
        title="Communication"
        description="Write to a specific guardian, or send school-wide announcements"
        actions={
          <Button onClick={() => setShowCompose(!showCompose)}>
            {showCompose ? <X className="mr-2 h-4 w-4" aria-hidden="true" /> : <Plus className="mr-2 h-4 w-4" aria-hidden="true" />}
            {showCompose ? "Cancel" : "Compose"}
          </Button>
        }
      />

      <GenericListPage
        title="Inbox" description="Messages and announcements"
        columns={[
          { key: "from", header: "From", render: (m) => <span className="font-medium">{m.from}</span> },
          { key: "subject", header: "Subject", render: (m) => <span>{m.subject}</span> },
          { key: "message", header: "Message", render: (m) => <span className="text-muted-foreground max-w-[250px] truncate block">{m.message}</span> },
          { key: "date", header: "Date", render: (m) => <span className="text-muted-foreground">{m.date}</span> },
          { key: "read", header: "", render: (m) => !m.is_read ? <span className="flex h-2 w-2 rounded-full bg-blue-500" aria-label="Unread" /> : null },
        ]}
        data={messages} keyExtractor={(m) => m.id}
        loading={isLoading} emptyTitle="No messages"
      />

      {showCompose && (
        <Card>
          <CardHeader>
            <CardTitle>Send Message</CardTitle>
            <CardDescription>
              Pick a student to reach one guardian specifically — or switch to announcement mode for school-wide notes
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSend} className="space-y-4">
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant={!broadcast ? "default" : "outline"}
                  size="sm"
                  onClick={() => setBroadcast(false)}
                >
                  <AtSign className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> Specific guardian
                </Button>
                <Button
                  type="button"
                  variant={broadcast ? "default" : "outline"}
                  size="sm"
                  onClick={() => { setBroadcast(true); setForm((p) => ({ ...p, recipient_email: "" })) }}
                >
                  <Megaphone className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> School announcement
                </Button>
              </div>

              {!broadcast && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="student-search">Find student</Label>
                    <Input
                      id="student-search"
                      value={studentQuery}
                      onChange={(e) => { setStudentQuery(e.target.value); setSelectedStudent(undefined) }}
                      placeholder="Type a name or ID (e.g. Samuel, STU0014)…"
                    />
                    {studentQuery && (
                      <div className="flex flex-wrap gap-2">
                        {matchedStudents.length === 0 ? (
                          <p className="text-sm text-muted-foreground">No students match "{studentQuery}".</p>
                        ) : (
                          matchedStudents.map((s: any) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => setSelectedStudent(s.id)}
                              className={`inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                                selectedStudent === s.id
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-card hover:border-primary/40 hover:bg-muted"
                              }`}
                            >
                              {s.full_name || `${s.first_name ?? ""} ${s.middle_name ?? ""} ${s.last_name ?? ""}`.trim()}
                              {s.student_id ? <span className="ml-1 opacity-60">({s.student_id})</span> : null}
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>

                  {selectedStudent && (
                    <div className="space-y-2">
                      <Label>Guardian</Label>
                      {guardiansLoading ? (
                        <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading guardians…</div>
                      ) : messagable.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No linked parent accounts with an email for this student yet.</p>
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
                </>
              )}

              <div className="space-y-2">
                <Label>Recipient Email <span className="text-xs text-muted-foreground">{broadcast ? "(blank = school admin)" : "(auto-filled, editable)"}</span></Label>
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
                  {sending ? <Loader2 className="h-4 w-4 animate-spin mr-2" aria-hidden="true" /> : <Send className="mr-2 h-4 w-4" aria-hidden="true" />}
                  {broadcast ? "Send Announcement" : "Send Message"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Users className="h-4 w-4 text-primary" aria-hidden="true" /> Student Body
          </CardTitle>
          <CardDescription>{students.length} enrolled students — search above to reach any guardian</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {students.slice(0, 40).map((s: any) => (
              <TokenBadge key={s.id} variant="neutral">
                {s.full_name || `${s.first_name ?? ""} ${s.middle_name ?? ""} ${s.last_name ?? ""}`.trim()}
              </TokenBadge>
            ))}
            {students.length > 40 && <TokenBadge variant="info">+{students.length - 40} more</TokenBadge>}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
