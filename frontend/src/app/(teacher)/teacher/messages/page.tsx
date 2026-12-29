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
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    system: "System", noSubject: "(No subject)", regarding: "Regarding {name}",
    recipientSelected: "Recipient selected", subjectRequired: "Subject and message required",
    messageSent: "Message sent", failedToSend: "Failed to send",
    messages: "Messages", messagesDesc: "View your messages and announcements",
    from: "From", subject: "Subject", message: "Message", date: "Date", unread: "Unread",
    noMessages: "No messages", cancel: "Cancel", compose: "Compose",
    sendToParent: "Send Message to a Parent",
    sendToParentDesc: "Pick one of your students, then choose the guardian to write to",
    student: "Student", loadingStudents: "Loading students…", selectStudent: "Select a student…",
    guardian: "Guardian", loadingGuardians: "Loading guardians…",
    noGuardians: "No linked parent accounts with an email for this student yet.",
    recipientEmail: "Recipient Email", orType: "(or type one directly)",
    subjectLabel: "Subject", subjectPlaceholder: "Message subject",
    messageLabel: "Message", messagePlaceholder: "Type your message...",
    sendMessage: "Send Message",
    myStudents: "My Students",
    studentsDesc: "{count} students across your assigned classes — pick one in the compose form to reach their guardians",
    noAssignments: "No class assignments yet — guardians appear once the school assigns your grades.",
    more: "+{count} more",
  },
  am: {
    system: "ስርዓት", noSubject: "(ርዕስ የለም)", regarding: "ስለ {name}",
    recipientSelected: "ተቀባይ ተመርጧል", subjectRequired: "ርዕስ እና መልእክት ያስፈልጋሉ",
    messageSent: "መልእክት ተልኳል", failedToSend: "መላክ አልተሳካም",
    messages: "መልእክቶች", messagesDesc: "መልእክቶችዎን እና ማስታወቂያዎችዎን ይመልከቱ",
    from: "ከ", subject: "ርዕስ", message: "መልእክት", date: "ቀን", unread: "ያልተነበበ",
    noMessages: "መልእክቶች የሉም", cancel: "ሰርዝ", compose: "አዘጋጅ",
    sendToParent: "ለወላጅ መልእክት ላክ",
    sendToParentDesc: "ከተማሪዎችዎ አንዱን ይምረጡ፣ ከዚያ መልእክት የሚልኩለትን አሳዳጊ ይምረጡ",
    student: "ተማሪ", loadingStudents: "ተማሪዎችን በመጫን ላይ…", selectStudent: "ተማሪ ይምረጡ…",
    guardian: "አሳዳጊ", loadingGuardians: "አሳዳጊዎችን በመጫን ላይ…",
    noGuardians: "ለዚህ ተማሪ እስካሁን ኢሜይል ያላቸው የተገናኙ የወላጅ መለያዎች የሉም።",
    recipientEmail: "የተቀባይ ኢሜይል", orType: "(ወይም በቀጥታ ይተይቡ)",
    subjectLabel: "ርዕስ", subjectPlaceholder: "የመልእክት ርዕስ",
    messageLabel: "መልእክት", messagePlaceholder: "መልእክትዎን ይተይቡ...",
    sendMessage: "መልእክት ላክ",
    myStudents: "የእኔ ተማሪዎች",
    studentsDesc: "{count} ተማሪዎች በተመደቡልዎ ክፍሎች ውስጥ — ወላጆቻቸውን ለማግኘት በመልእክት አዘጋጅ ቅጽ ውስጥ አንዱን ይምረጡ",
    noAssignments: "እስካሁን የክፍል ምደባ የለም — ትምህርት ቤቱ ደረጃዎን ሲመድብልዎ ወላጆች ይታያሉ።",
    more: "+{count} ተጨማሪ",
  },
  om: {
    system: "Sirna", noSubject: "(Mata-duree hin qabu)", regarding: "Waa'ee {name}",
    recipientSelected: "Fudhataan filatameera", subjectRequired: "Mata-dureen fi ergaan barbaachisu",
    messageSent: "Ergaan ergameera", failedToSend: "Erguun hin milkoofne",
    messages: "Ergaawwan", messagesDesc: "Ergaawwan keessan fi beeksisawwan keessan ilaalaa",
    from: "Irraa", subject: "Mata-duree", message: "Ergaa", date: "Guyyaa", unread: "Hin dubbifne",
    noMessages: "Ergaawwan hin jiran", cancel: "Dhiisi", compose: "Qopheessi",
    sendToParent: "Ergaa Maatiitti Ergi",
    sendToParentDesc: "Barattoota keessan keessaa tokko filadhaa, sana booda eegduu itti barreessitan filadhaa",
    student: "Barataa", loadingStudents: "Barattoota fe'aa jira…", selectStudent: "Barataa filadhaa…",
    guardian: "Eegduu", loadingGuardians: "Eegduwwan fe'aa jiran…",
    noGuardians: "Barataa kanaaf herrega maatii hidhamee imeelii qabu ammaaf hin jiru.",
    recipientEmail: "Imeelii Fudhataa", orType: "(yookaan kallattiin barreessaa)",
    subjectLabel: "Mata-duree", subjectPlaceholder: "Mata-duree ergaa",
    messageLabel: "Ergaa", messagePlaceholder: "Ergaa keessan barreessaa...",
    sendMessage: "Ergaa Ergi",
    myStudents: "Barattoota Koo",
    studentsDesc: "Barattoota {count} kutaa keessaniin ramadaman keessaa — eegduwwan isaanii bira ga'uuf unka qopheessuu keessaa tokko filadhaa",
    noAssignments: "Ramaddiin kutaa ammaaf hin jiru — mana barumsaa sadarkaa keessaniin ramaduun eegduwwan ni mul'atu.",
    more: "+{count} dabalataa",
  },
  ti: {
    system: "ስርዓት", noSubject: "(ኣርእስቲ የለን)", regarding: "ብዛዕባ {name}",
    recipientSelected: "ተቐባሊ ተመሪጹ", subjectRequired: "ኣርእስትን መልእኽትን የድለ",
    messageSent: "መልእኽቲ ተላእኩ", failedToSend: "ምስዳድ ኣይተኻእለን",
    messages: "መልእኽትታት", messagesDesc: "መልእኽትታትካን ሓበሬታታትካን ርአ",
    from: "ካብ", subject: "ኣርእስቲ", message: "መልእኽቲ", date: "ዕለት", unread: "ዘይተነበበ",
    noMessages: "መልእኽትታት የለን", cancel: "ሰርዝ", compose: "ኣዘጋጅ",
    sendToParent: "ንወላጅ መልእኽቲ ስደድ",
    sendToParentDesc: "ካብ ተማሃሮኻ ሓደ ምረጽ፣ ደሓር እቲ እትጽሕፈሉ ሓላፊ ቆልዓ ምረጽ",
    student: "ተማሃራይ", loadingStudents: "ተማሃሮ ይጽዕኑ ኣለዉ…", selectStudent: "ተማሃራይ ምረጽ…",
    guardian: "ሓላፊ ቆልዓ", loadingGuardians: "ሓላፍቲ ቆልዓ ይጽዕኑ ኣለዉ…",
    noGuardians: "ንዚ ተማሃራይ ክሳብ ሕጂ ኢመይል ዘለዎም ዝተኣሳሰሩ ኣካውንቲ ወላጅ የለዉን።",
    recipientEmail: "ኢመይል ተቐባሊ", orType: "(ወይ ብቐጥታ ጽሓፍ)",
    subjectLabel: "ኣርእስቲ", subjectPlaceholder: "ኣርእስቲ መልእኽቲ",
    messageLabel: "መልእኽቲ", messagePlaceholder: "መልእኽትኻ ጽሓፍ...",
    sendMessage: "መልእኽቲ ስደድ",
    myStudents: "ተማሃሮየ",
    studentsDesc: "{count} ተማሃሮ ኣብ ዝተመደቡልካ ክፍልታት — ናቦም ሓላፍቲ ቆልዓ ንምብጻሕ ኣብ ቅጥዒ ምድላው ሓደ ምረጽ",
    noAssignments: "ክሳብ ሕጂ ናይ ክፍሊ ምደባ የለን — ቤት ትምህርቲ ደረጃኻ ምስ ወሰነ ወላጅታት ክርአዩ እዮም።",
    more: "+{count} ተወሳኺ",
  },
}

export default function TeacherMessagesPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [showCompose, setShowCompose] = useState(false)
  const [sending, setSending] = useState(false)
  const [selectedStudent, setSelectedStudent] = useState<string | undefined>()
  const [form, setForm] = useState({ recipient_email: "", subject: "", message: "" })
  const { data: messagesData, isLoading, refetch } = useMessages({ limit: 200 })
  const { data: studentsData, isLoading: studentsLoading } = useMyStudents()
  const { data: guardiansData, isLoading: guardiansLoading } = useStudentGuardians(selectedStudent)

  const messages = (messagesData ?? []).map((m: any) => ({
    id: m.id,
    from: m.sender_name || m.sender_id || t.system,
    subject: m.subject || t.noSubject,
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
    setForm((p) => ({ ...p, recipient_email: email, subject: p.subject || t.regarding.replace("{name}", name) }))
    setShowCompose(true)
    toast({ title: t.recipientSelected, description: name })
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.subject || !form.message) {
      toast({ title: t.subjectRequired, variant: "destructive" })
      return
    }
    setSending(true)
    try {
      await api.post("/messages", form)
      toast({ title: t.messageSent })
      setShowCompose(false)
      setSelectedStudent(undefined)
      setForm({ recipient_email: "", subject: "", message: "" })
      refetch()
    } catch (err: any) {
      toast({ title: err.response?.data?.detail || t.failedToSend, variant: "destructive" })
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="space-y-6">
      <GenericListPage
        title={t.messages} description={t.messagesDesc}
        columns={[
          { key: "from", header: t.from, render: (m) => <span className="font-medium">{m.from}</span> },
          { key: "subject", header: t.subject, render: (m) => <span>{m.subject}</span> },
          { key: "message", header: t.message, render: (m) => <span className="text-muted-foreground max-w-[250px] truncate block">{m.message}</span> },
          { key: "date", header: t.date, render: (m) => <span className="text-muted-foreground">{m.date}</span> },
          { key: "read", header: "", render: (m) => !m.is_read ? <span className="flex h-2 w-2 rounded-full bg-blue-500" aria-label={t.unread} /> : null },
        ]}
        data={messages} keyExtractor={(m) => m.id}
        loading={isLoading} emptyTitle={t.noMessages}
        actions={<Button onClick={() => setShowCompose(!showCompose)}>{showCompose ? <X className="mr-2 h-4 w-4" /> : <Plus className="mr-2 h-4 w-4" />}{showCompose ? t.cancel : t.compose}</Button>}
      />

      {showCompose && (
        <Card>
          <CardHeader>
            <CardTitle>{t.sendToParent}</CardTitle>
            <CardDescription>{t.sendToParentDesc}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSend} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="student-pick">{t.student}</Label>
                <select
                  id="student-pick"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={selectedStudent ?? ""}
                  onChange={(e) => { setSelectedStudent(e.target.value || undefined); setForm((p) => ({ ...p, recipient_email: "" })) }}
                >
                  <option value="">{studentsLoading ? t.loadingStudents : t.selectStudent}</option>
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
                  <Label>{t.guardian}</Label>
                  {guardiansLoading ? (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> {t.loadingGuardians}</div>
                  ) : messagable.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {t.noGuardians}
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
                <Label>{t.recipientEmail} <span className="text-xs text-muted-foreground">{t.orType}</span></Label>
                <Input
                  type="email"
                  value={form.recipient_email}
                  onChange={e => setForm(p => ({ ...p, recipient_email: e.target.value }))}
                  placeholder="parent@school.com"
                />
              </div>
              <div className="space-y-2">
                <Label>{t.subjectLabel}</Label>
                <Input value={form.subject} onChange={e => setForm(p => ({ ...p, subject: e.target.value }))} required placeholder={t.subjectPlaceholder} />
              </div>
              <div className="space-y-2">
                <Label>{t.messageLabel}</Label>
                <textarea
                  value={form.message}
                  onChange={e => setForm(p => ({ ...p, message: e.target.value }))}
                  required
                  rows={4}
                  placeholder={t.messagePlaceholder}
                  className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm"
                />
              </div>
              <div className="flex justify-end">
                <Button type="submit" disabled={sending}>
                  {sending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Send className="mr-2 h-4 w-4" />}
                  {t.sendMessage}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Users className="h-4 w-4 text-primary" aria-hidden="true" /> {t.myStudents}
          </CardTitle>
          <CardDescription>{t.studentsDesc.replace("{count}", String(students.length))}</CardDescription>
        </CardHeader>
        <CardContent>
          {studentsLoading ? (
            <div className="flex items-center justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-hidden="true" /></div>
          ) : students.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{t.noAssignments}</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {students.slice(0, 40).map((s: any) => (
                <TokenBadge key={s.id} variant="neutral">{s.full_name || `${s.first_name ?? ""} ${s.last_name ?? ""}`.trim()}</TokenBadge>
              ))}
              {students.length > 40 && <TokenBadge variant="info">{t.more.replace("{count}", String(students.length - 40))}</TokenBadge>}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
