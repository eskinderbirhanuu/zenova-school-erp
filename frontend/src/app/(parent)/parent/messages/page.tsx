"use client"

import { useState } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { TokenBadge } from "@/components/ui/token-badge"
import { Loader2, Send, Plus, X, GraduationCap, AtSign } from "lucide-react"
import { useMessages, useParentTeachers } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import api from "@/services/api"

export default function ParentMessagesPage() {
  const [showCompose, setShowCompose] = useState(false)
  const [sending, setSending] = useState(false)
  const [form, setForm] = useState({ recipient_email: "", subject: "", message: "" })
  const { data: messagesData, isLoading: loading, refetch } = useMessages({ limit: 200 })
  const { data: teachersData, isLoading: teachersLoading } = useParentTeachers()

  const messages = (messagesData ?? []).map((m: any) => ({
    id: m.id,
    from: m.sender_name || m.sender_id || "System",
    subject: m.subject || "(No Subject)",
    message: m.message || m.body || "",
    date: m.date || m.created_at || m.sent_at || "—",
  }))

  const teachers = ((teachersData as any)?.teachers ?? []) as {
    teacher_id: string; full_name: string; email: string | null; subjects: string[]; classes: string[]
  }[]
  const messagable = teachers.filter((t) => t.email)

  const pickTeacher = (email: string, name: string, subject?: string) => {
    setForm((p) => ({
      ...p,
      recipient_email: email,
      subject: p.subject || (subject ? `About ${subject}` : `To ${name}`),
    }))
    setShowCompose(true)
    toast({ title: "Recipient selected", description: `${name}${subject ? ` — ${subject}` : ""}` })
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
        title="Messages" description="View school communications and announcements"
        columns={[
          { key: "from", header: "From", render: (m) => <span className="font-medium">{m.from}</span> },
          { key: "subject", header: "Subject", render: (m) => <span>{m.subject}</span> },
          { key: "message", header: "Message", render: (m) => <span className="text-muted-foreground max-w-[250px] truncate block">{m.message}</span> },
          { key: "date", header: "Date", render: (m) => <span className="text-muted-foreground">{m.date}</span> },
        ]}
        data={messages} keyExtractor={(m) => m.id}
        loading={loading} emptyTitle="No messages"
        actions={<Button onClick={() => setShowCompose(!showCompose)}>{showCompose ? <X className="mr-2 h-4 w-4" /> : <Plus className="mr-2 h-4 w-4" />}{showCompose ? "Cancel" : "Compose"}</Button>}
      />

      {showCompose && (
        <Card>
          <CardHeader>
            <CardTitle>Send Message</CardTitle>
            <CardDescription>Pick a teacher below, or leave recipient blank for the school admin</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSend} className="space-y-4">
              <div className="space-y-2">
                <Label>Recipient Email <span className="text-xs text-muted-foreground">(optional — leave blank for school admin)</span></Label>
                <Input
                  type="email"
                  value={form.recipient_email}
                  onChange={e => setForm(p => ({ ...p, recipient_email: e.target.value }))}
                  placeholder="teacher@school.com"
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
            <GraduationCap className="h-4 w-4 text-primary" aria-hidden="true" /> Your Children's Teachers
          </CardTitle>
          <CardDescription>Tap a teacher to write to them directly</CardDescription>
        </CardHeader>
        <CardContent>
          {teachersLoading ? (
            <div className="flex items-center justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-hidden="true" /></div>
          ) : teachers.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Teacher assignments for your children's classes will appear here once the school sets them up.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {teachers.map((t) => (
                <button
                  key={t.teacher_id}
                  onClick={() => t.email && pickTeacher(t.email, t.full_name, t.subjects[0])}
                  disabled={!t.email}
                  className={`rounded-xl border border-border bg-card p-4 text-left shadow-sm transition-all ${
                    t.email ? "hover:border-primary/40 hover:shadow-md" : "opacity-60"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <p className="font-medium">{t.full_name}</p>
                    {t.email ? (
                      <AtSign className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                    ) : null}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {t.subjects.length > 0
                      ? t.subjects.map((s) => <TokenBadge key={s} variant="info">{s}</TokenBadge>)
                      : <span className="text-xs text-muted-foreground">No subjects listed</span>}
                  </div>
                  {t.classes.length > 0 && (
                    <p className="mt-2 text-xs text-muted-foreground">{t.classes.join(", ")}</p>
                  )}
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
