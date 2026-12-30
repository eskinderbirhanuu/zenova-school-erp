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
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Communication",
    subtitle: "Write to a specific guardian, or send school-wide announcements",
    cancel: "Cancel", compose: "Compose",
    inbox: "Inbox", inboxDesc: "Messages and announcements",
    colFrom: "From", colSubject: "Subject", colMessage: "Message", colDate: "Date",
    unread: "Unread", noMessages: "No messages",
    sendMessage: "Send Message",
    sendMessageDesc: "Pick a student to reach one guardian specifically — or switch to announcement mode for school-wide notes",
    specificGuardian: "Specific guardian", schoolAnnouncement: "School announcement",
    findStudent: "Find student",
    studentPlaceholder: "Type a name or ID (e.g. Samuel, STU0014)…",
    noStudentsMatch: "No students match \"{query}\".",
    guardian: "Guardian",
    loadingGuardians: "Loading guardians…",
    noGuardians: "No linked parent accounts with an email for this student yet.",
    recipientEmail: "Recipient Email",
    broadcastHint: "(blank = school admin)",
    autoFilledHint: "(auto-filled, editable)",
    recipientPlaceholder: "parent@school.com",
    subject: "Subject", subjectPlaceholder: "Message subject",
    message: "Message", messagePlaceholder: "Type your message...",
    sendAnnouncement: "Send Announcement", sendMessageButton: "Send Message",
    studentBody: "Student Body",
    studentsCount: "{count} enrolled students — search above to reach any guardian",
    moreCount: "+{count} more",
    system: "System", noSubject: "(No subject)",
    regarding: "Regarding {name}",
    recipientSelected: "Recipient selected",
    subjectMessageRequired: "Subject and message required",
    announcementSent: "Announcement sent",
    announcementDesc: "Delivered to the school admin for distribution.",
    messageSent: "Message sent",
    failedToSend: "Failed to send",
  },
  am: {
    title: "ግንኙነት",
    subtitle: "ለተወሰነ አሳዳጊ ይጻፉ ወይም ለመላው ትምህርት ቤት ማስታወቂያ ይላኩ",
    cancel: "ሰርዝ", compose: "አዘጋጅ",
    inbox: "መልዕክት ሳጥን", inboxDesc: "መልእክቶችና ማስታወቂያዎች",
    colFrom: "ከ", colSubject: "ርዕስ", colMessage: "መልእክት", colDate: "ቀን",
    unread: "ያልተነበበ", noMessages: "መልእክቶች የሉም",
    sendMessage: "መልእክት ላክ",
    sendMessageDesc: "አንድን አሳዳጊ ለመድረስ ተማሪ ይምረጡ — ወይም ለመላው ትምህርት ቤት ማስታወቂያ ሁኔታ ይቀይሩ",
    specificGuardian: "የተወሰነ አሳዳጊ", schoolAnnouncement: "የትምህርት ቤት ማስታወቂያ",
    findStudent: "ተማሪ ፈልግ",
    studentPlaceholder: "ስም ወይም መለያ ይጻፉ (ለምሳሌ ሳሙኤል፣ STU0014)…",
    noStudentsMatch: "\"{query}\" የሚመስል ተማሪ የለም።",
    guardian: "አሳዳጊ",
    loadingGuardians: "አሳዳጊዎችን በመጫን ላይ…",
    noGuardians: "ለዚህ ተማሪ ኢሜይል ያላቸው የተገናኙ የወላጅ መለያዎች እስካሁን የሉም።",
    recipientEmail: "የተቀባዩ ኢሜይል",
    broadcastHint: "(ባዶ = የትምህርት ቤት አስተዳዳሪ)",
    autoFilledHint: "(በራስ-ሰር ተሞልቷል፣ ሊስተካከል ይችላል)",
    recipientPlaceholder: "parent@school.com",
    subject: "ርዕስ", subjectPlaceholder: "የመልእክት ርዕስ",
    message: "መልእክት", messagePlaceholder: "መልእክትዎን ይጻፉ...",
    sendAnnouncement: "ማስታወቂያ ላክ", sendMessageButton: "መልእክት ላክ",
    studentBody: "የተማሪዎች አካል",
    studentsCount: "{count} የተመዘገቡ ተማሪዎች — ማንኛውንም አሳዳጊ ለመድረስ ከላይ ይፈልጉ",
    moreCount: "+{count} ተጨማሪ",
    system: "ሲስተም", noSubject: "(ርዕስ የለውም)",
    regarding: "ስለ {name}",
    recipientSelected: "ተቀባይ ተመርጧል",
    subjectMessageRequired: "ርዕስና መልእክት ያስፈልጋሉ",
    announcementSent: "ማስታወቂያ ተልኳል",
    announcementDesc: "ለስርጭት ለትምህርት ቤቱ አስተዳዳሪ ተልኳል።",
    messageSent: "መልእክት ተልኳል",
    failedToSend: "መላክ አልተሳካም",
  },
  om: {
    title: "Quunnamtii",
    subtitle: "Eegduu addaatiif barreessi, yookaan beeksisa mana barumsaa guutuu ergi",
    cancel: "Haqi", compose: "Barreessi",
    inbox: "Saanduqa Ergaa", inboxDesc: "Ergaawwan fi beeksisawwan",
    colFrom: "Irraa", colSubject: "Mata-duree", colMessage: "Ergaa", colDate: "Guyyaa",
    unread: "Hin dubbifamne", noMessages: "Ergaawwan hin jiran",
    sendMessage: "Ergaa Ergi",
    sendMessageDesc: "Eegduu tokko quunnamuuf barataa filadhu — yookaan haala beeksisaa mana barumsaa guutuutiif jijjiiri",
    specificGuardian: "Eegduu addaa", schoolAnnouncement: "Beeksisa mana barumsaa",
    findStudent: "Barataa barbaadi",
    studentPlaceholder: "Maqaa yookaan eenyummaa barreessi (fkn. Samuel, STU0014)…",
    noStudentsMatch: "Barataan \"{query}\" waliin walsimu hin jiru.",
    guardian: "Eegduu",
    loadingGuardians: "Eegduuwwan fe'aa jira…",
    noGuardians: "Barataa kanaaf herregni maatii imeeylii qabu ammaaf hin hidhamne.",
    recipientEmail: "Imeeylii Fudhataa",
    broadcastHint: "(duwwaa = bulchaa mana barumsaa)",
    autoFilledHint: "(ofumaan guutame, gulaalamuu danda'a)",
    recipientPlaceholder: "parent@school.com",
    subject: "Mata-duree", subjectPlaceholder: "Mata-duree ergaa",
    message: "Ergaa", messagePlaceholder: "Ergaa keessan barreessaa...",
    sendAnnouncement: "Beeksisa Ergi", sendMessageButton: "Ergaa Ergi",
    studentBody: "Gareen Barattootaa",
    studentsCount: "Barattoota galmaa'an {count} — eegduu kamiyyuu quunnamuuf gara olitti barbaadi",
    moreCount: "+{count} dabalataa",
    system: "Sisteemii", noSubject: "(Mata-dureen hin jiru)",
    regarding: "Waa'ee {name}",
    recipientSelected: "Fudhataan filatameera",
    subjectMessageRequired: "Mata-dureen fi ergaan barbaachisu",
    announcementSent: "Beeksisni ergameera",
    announcementDesc: "Raabsuuf bulchaa mana barumsaatti dhiyaateera.",
    messageSent: "Ergaan ergameera",
    failedToSend: "Erguun hin milkoofne",
  },
  ti: {
    title: "ርክብ",
    subtitle: "ንሓደ ፍሉይ ሓላዊ ጻሕፍ፣ ወይ ንዅሉ ቤት ትምህርቲ ዝወሃብ ማስታወቂያ ስደድ",
    cancel: "ሰርዝ", compose: "ጻሕፍ",
    inbox: "ሳጹን መልእኽቲ", inboxDesc: "መልእኽትታትን ማስታወቂያታትን",
    colFrom: "ካብ", colSubject: "ኣርእስቲ", colMessage: "መልእኽቲ", colDate: "ዕለት",
    unread: "ዘይተነበበ", noMessages: "መልእኽትታት የለዉን",
    sendMessage: "መልእኽቲ ስደድ",
    sendMessageDesc: "ንሓደ ሓላዊ ብፍላይ ንምርካብ ተማሃራይ ምረጽ — ወይም ንዅሉ ቤት ትምህርቲ ናይ ማስታወቂያ ኣገባብ ለውጥ",
    specificGuardian: "ፍሉይ ሓላዊ", schoolAnnouncement: "ማስታወቂያ ቤት ትምህርቲ",
    findStudent: "ተማሃራይ ድለ",
    studentPlaceholder: "ስም ወይ መለለዪ ጻሕፍ (ንኣብነት ሳሙኤል፣ STU0014)…",
    noStudentsMatch: "ምስ \"{query}\" ዝሰማማዕ ተማሃራይ የለን።",
    guardian: "ሓላዊ",
    loadingGuardians: "ሓላውቲ ይጽዕኑ ኣለዉ…",
    noGuardians: "ንዚ ተማሃራይ ኢመይል ዘለዎም ዝተኣሳሰሩ መእተዊ ወላዲ ክሳብ ሕጂ የለዉን።",
    recipientEmail: "ኢመይል ተቐባሊ",
    broadcastHint: "(ባዶ = ኣስተዳዳሪ ቤት ትምህርቲ)",
    autoFilledHint: "(ብራስ-ሰር ተሞሊኡ፣ ክትዕረም ይከኣል)",
    recipientPlaceholder: "parent@school.com",
    subject: "ኣርእስቲ", subjectPlaceholder: "ኣርእስቲ መልእኽቲ",
    message: "መልእኽቲ", messagePlaceholder: "መልእኽትኻ ጻሕፍ...",
    sendAnnouncement: "ማስታወቂያ ስደድ", sendMessageButton: "መልእኽቲ ስደድ",
    studentBody: "ኣካል ተማሃሮ",
    studentsCount: "{count} ዝተመዝገቡ ተማሃሮ — ንዝኾነ ሓላዊ ንምርካብ ኣብ ላዕሊ ድለ",
    moreCount: "+{count} ተወሳኺ",
    system: "ስርዓት", noSubject: "(ኣርእስቲ የለን)",
    regarding: "ብዛዕባ {name}",
    recipientSelected: "ተቐባሊ ተመሪጹ",
    subjectMessageRequired: "ኣርእስትን መልእኽትን የድለ",
    announcementSent: "ማስታወቂያ ተላኢኹ",
    announcementDesc: "ንምእራፍ ናብ ኣስተዳዳሪ ቤት ትምህርቲ ተላኢኹ።",
    messageSent: "መልእኽቲ ተላኢኹ",
    failedToSend: "ምስዳድ ኣይተዓወቐን",
  },
}

export default function DirectorMessagesPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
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
    from: m.sender_name || m.sender_id || t.system,
    subject: m.subject || t.noSubject,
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
    setForm((p) => ({ ...p, recipient_email: email, subject: p.subject || t.regarding.replace("{name}", name) }))
    setShowCompose(true)
    setBroadcast(false)
    toast({ title: t.recipientSelected, description: name })
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.subject || !form.message) {
      toast({ title: t.subjectMessageRequired, variant: "destructive" })
      return
    }
    setSending(true)
    try {
      await api.post("/messages", form)
      toast({
        title: broadcast ? t.announcementSent : t.messageSent,
        description: broadcast ? t.announcementDesc : undefined,
      })
      setShowCompose(false)
      setSelectedStudent(undefined)
      setStudentQuery("")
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
      <PageHeader
        title={t.title}
        description={t.subtitle}
        actions={
          <Button onClick={() => setShowCompose(!showCompose)}>
            {showCompose ? <X className="mr-2 h-4 w-4" aria-hidden="true" /> : <Plus className="mr-2 h-4 w-4" aria-hidden="true" />}
            {showCompose ? t.cancel : t.compose}
          </Button>
        }
      />

      <GenericListPage
        title={t.inbox} description={t.inboxDesc}
        columns={[
          { key: "from", header: t.colFrom, render: (m) => <span className="font-medium">{m.from}</span> },
          { key: "subject", header: t.colSubject, render: (m) => <span>{m.subject}</span> },
          { key: "message", header: t.colMessage, render: (m) => <span className="text-muted-foreground max-w-[250px] truncate block">{m.message}</span> },
          { key: "date", header: t.colDate, render: (m) => <span className="text-muted-foreground">{m.date}</span> },
          { key: "read", header: "", render: (m) => !m.is_read ? <span className="flex h-2 w-2 rounded-full bg-blue-500" aria-label={t.unread} /> : null },
        ]}
        data={messages} keyExtractor={(m) => m.id}
        loading={isLoading} emptyTitle={t.noMessages}
      />

      {showCompose && (
        <Card>
          <CardHeader>
            <CardTitle>{t.sendMessage}</CardTitle>
            <CardDescription>
              {t.sendMessageDesc}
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
                  <AtSign className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> {t.specificGuardian}
                </Button>
                <Button
                  type="button"
                  variant={broadcast ? "default" : "outline"}
                  size="sm"
                  onClick={() => { setBroadcast(true); setForm((p) => ({ ...p, recipient_email: "" })) }}
                >
                  <Megaphone className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> {t.schoolAnnouncement}
                </Button>
              </div>

              {!broadcast && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="student-search">{t.findStudent}</Label>
                    <Input
                      id="student-search"
                      value={studentQuery}
                      onChange={(e) => { setStudentQuery(e.target.value); setSelectedStudent(undefined) }}
                      placeholder={t.studentPlaceholder}
                    />
                    {studentQuery && (
                      <div className="flex flex-wrap gap-2">
                        {matchedStudents.length === 0 ? (
                          <p className="text-sm text-muted-foreground">{t.noStudentsMatch.replace("{query}", studentQuery)}</p>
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
                      <Label>{t.guardian}</Label>
                      {guardiansLoading ? (
                        <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> {t.loadingGuardians}</div>
                      ) : messagable.length === 0 ? (
                        <p className="text-sm text-muted-foreground">{t.noGuardians}</p>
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
                <Label>{t.recipientEmail} <span className="text-xs text-muted-foreground">{broadcast ? t.broadcastHint : t.autoFilledHint}</span></Label>
                <Input
                  type="email"
                  value={form.recipient_email}
                  onChange={e => setForm(p => ({ ...p, recipient_email: e.target.value }))}
                  placeholder={t.recipientPlaceholder}
                />
              </div>
              <div className="space-y-2">
                <Label>{t.subject}</Label>
                <Input value={form.subject} onChange={e => setForm(p => ({ ...p, subject: e.target.value }))} required placeholder={t.subjectPlaceholder} />
              </div>
              <div className="space-y-2">
                <Label>{t.message}</Label>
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
                  {sending ? <Loader2 className="h-4 w-4 animate-spin mr-2" aria-hidden="true" /> : <Send className="mr-2 h-4 w-4" aria-hidden="true" />}
                  {broadcast ? t.sendAnnouncement : t.sendMessageButton}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Users className="h-4 w-4 text-primary" aria-hidden="true" /> {t.studentBody}
          </CardTitle>
          <CardDescription>{t.studentsCount.replace("{count}", String(students.length))}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {students.slice(0, 40).map((s: any) => (
              <TokenBadge key={s.id} variant="neutral">
                {s.full_name || `${s.first_name ?? ""} ${s.middle_name ?? ""} ${s.last_name ?? ""}`.trim()}
              </TokenBadge>
            ))}
            {students.length > 40 && <TokenBadge variant="info">{t.moreCount.replace("{count}", String(students.length - 40))}</TokenBadge>}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
