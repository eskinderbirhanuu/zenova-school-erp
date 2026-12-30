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
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    system: "System",
    noSubject: "(No Subject)",
    recipientSelected: "Recipient selected",
    about: "About {subject}",
    to: "To {name}",
    required: "Subject and message required",
    sent: "Message sent",
    failedSend: "Failed to send",
    title: "Messages",
    description: "View school communications and announcements",
    from: "From",
    subject: "Subject",
    message: "Message",
    date: "Date",
    empty: "No messages",
    cancel: "Cancel",
    compose: "Compose",
    sendMessage: "Send Message",
    pickTeacher: "Pick a teacher below, or leave recipient blank for the school admin",
    recipientEmail: "Recipient Email",
    optional: "(optional — leave blank for school admin)",
    subjectPlaceholder: "Message subject",
    messagePlaceholder: "Type your message...",
    teachers: "Your Children's Teachers",
    tapTeacher: "Tap a teacher to write to them directly",
    noTeachers: "Teacher assignments for your children's classes will appear here once the school sets them up.",
    noSubjects: "No subjects listed",
  },
  am: {
    system: "ሲስተም",
    noSubject: "(ርዕስ የለም)",
    recipientSelected: "ተቀባይ ተመርጧል",
    about: "ስለ {subject}",
    to: "ለ{name}",
    required: "ርዕስ እና መልእክት ያስፈልጋሉ",
    sent: "መልእክት ተልኳል",
    failedSend: "መላክ አልተሳካም",
    title: "መልእክቶች",
    description: "የትምህርት ቤት ግንኙነቶችን እና ማስታወቂያዎችን ይመልከቱ",
    from: "ከ",
    subject: "ርዕስ",
    message: "መልእክት",
    date: "ቀን",
    empty: "መልእክቶች የለም",
    cancel: "ሰርዝ",
    compose: "ጻፍ",
    sendMessage: "መልእክት ላክ",
    pickTeacher: "ከታች መምህር ይምረጡ፣ ወይም ለትምህርት ቤቱ አስተዳዳሪ ተቀባዩን ባዶ ይተዉ",
    recipientEmail: "የተቀባይ ኢሜይል",
    optional: "(አማራጭ — ለትምህርት ቤቱ አስተዳዳሪ ባዶ ይተዉ)",
    subjectPlaceholder: "የመልእክት ርዕስ",
    messagePlaceholder: "መልእክትዎን እዚህ ይጻፉ...",
    teachers: "የልጆችዎ መምህራን",
    tapTeacher: "በቀጥታ ለመጻፍ መምህርን ይንኩ",
    noTeachers: "የልጆችዎ ክፍሎች የመምህራን ምደባ ትምህርት ቤቱ ካዘጋጀው በኋላ እዚህ ይታያል።",
    noSubjects: "ምንም ትምህርት አይነቶች አልተዘረዘሩም",
  },
  om: {
    system: "Sirna",
    noSubject: "(Mata-duree Hin Qabu)",
    recipientSelected: "Fudhataan filameera",
    about: "Waa'ee {subject}",
    to: "Ergaa {name}",
    required: "Mata-dureen fi ergaan barbaachisu",
    sent: "Ergaan ergameera",
    failedSend: "Erguu hin dandeenye",
    title: "Ergaawwan",
    description: "Qunnamtii fi beeksisa mana barumsaa ilaali",
    from: "Irraa",
    subject: "Mata-duree",
    message: "Ergaa",
    date: "Guyyaa",
    empty: "Ergaawwan hin jiru",
    cancel: "Haqi",
    compose: "Barreessi",
    sendMessage: "Ergaa Ergi",
    pickTeacher: "Barsiisaa armaan gadii filadhu, yookaan fudhataa duwwaa dhiisii bulchaa mana barumsaaf ergi",
    recipientEmail: "Imeelii Fudhataa",
    optional: "(filannoo — bulchaa mana barumsaaf duwwaa dhiisi)",
    subjectPlaceholder: "Mata-duree ergaa",
    messagePlaceholder: "Ergaa kee asitti barreessi...",
    teachers: "Barsiisotaa Ijoollee Kee",
    tapTeacher: "Callisiin barsiisaa kallattiin barreessuuf",
    noTeachers: "Ramaddiin barsiisaa kutaa ijoollee kee kan mana barumsaan qindaa'e yoo jiraate asitti mul'ata.",
    noSubjects: "Barnoonni hin tarreffamne",
  },
  ti: {
    system: "ስርዓት",
    noSubject: "(ኣርእስቲ የለን)",
    recipientSelected: "ተቐባሊ ተመሪጹ",
    about: "ብዛዕባ {subject}",
    to: "ናብ {name}",
    required: "ኣርእስቲን መልእኽትን የድልዩ",
    sent: "መልእኽቲ ተላእኩ",
    failedSend: "ምልኣኽ ኣይተኻእለን",
    title: "መልእኽትታት",
    description: "ናይ ቤት ትምህርቲ ምልልስን ምልክታታትን ርአ",
    from: "ካብ",
    subject: "ኣርእስቲ",
    message: "መልእኽቲ",
    date: "ዕለት",
    empty: "መልእኽትታት የለዉን",
    cancel: "ሰርዝ",
    compose: "ጻሕፍ",
    sendMessage: "መልእኽቲ ስደድ",
    pickTeacher: "ካብ ታሕቲ መምህር ምረጽ፡ ወይ ንኣስተዳዳሪ ቤት ትምህርቲ ተቐባሊ ባዶ ግደፍ",
    recipientEmail: "ኢመይል ተቐባሊ",
    optional: "(ኣማራጺ — ንኣስተዳዳሪ ቤት ትምህርቲ ባዶ ግደፍ)",
    subjectPlaceholder: "ኣርእስቲ መልእኽቲ",
    messagePlaceholder: "መልእኽትካ ኣብዚ ጻሕፍ...",
    teachers: "መምህራን ውሉዳትካ",
    tapTeacher: "ቀጥታ ንኽትጽሕፈሉ መምህር ጠውቕ",
    noTeachers: "ናይ መምህራን ምዝገባ ውሉዳትካ ክፍልታት ቤት ትምህርቲ ምስ ኣዘጋጀሉ ኣብዚ ይርአ።",
    noSubjects: "ትምህርትታት ኣይተዘርዙን",
  },
}

export default function ParentMessagesPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [showCompose, setShowCompose] = useState(false)
  const [sending, setSending] = useState(false)
  const [form, setForm] = useState({ recipient_email: "", subject: "", message: "" })
  const { data: messagesData, isLoading: loading, refetch } = useMessages({ limit: 200 })
  const { data: teachersData, isLoading: teachersLoading } = useParentTeachers()

  const messages = (messagesData ?? []).map((m: any) => ({
    id: m.id,
    from: m.sender_name || m.sender_id || t.system,
    subject: m.subject || t.noSubject,
    message: m.message || m.body || "",
    date: m.date || m.created_at || m.sent_at || "—",
  }))

  const teachers = ((teachersData as any)?.teachers ?? []) as {
    teacher_id: string; full_name: string; email: string | null; subjects: string[]; classes: string[]
  }[]
  const messagable = teachers.filter((teacher) => teacher.email)

  const pickTeacher = (email: string, name: string, subject?: string) => {
    setForm((p) => ({
      ...p,
      recipient_email: email,
      subject: p.subject || (subject ? t.about.replace("{subject}", subject) : t.to.replace("{name}", name)),
    }))
    setShowCompose(true)
    toast({ title: t.recipientSelected, description: `${name}${subject ? ` — ${subject}` : ""}` })
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.subject || !form.message) {
      toast({ title: t.required, variant: "destructive" })
      return
    }
    setSending(true)
    try {
      await api.post("/messages", form)
      toast({ title: t.sent })
      setShowCompose(false)
      setForm({ recipient_email: "", subject: "", message: "" })
      refetch()
    } catch (err: any) {
      toast({ title: err.response?.data?.detail || t.failedSend, variant: "destructive" })
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="space-y-6">
      <GenericListPage
        title={t.title} description={t.description}
        columns={[
          { key: "from", header: t.from, render: (m) => <span className="font-medium">{m.from}</span> },
          { key: "subject", header: t.subject, render: (m) => <span>{m.subject}</span> },
          { key: "message", header: t.message, render: (m) => <span className="text-muted-foreground max-w-[250px] truncate block">{m.message}</span> },
          { key: "date", header: t.date, render: (m) => <span className="text-muted-foreground">{m.date}</span> },
        ]}
        data={messages} keyExtractor={(m) => m.id}
        loading={loading} emptyTitle={t.empty}
        actions={<Button onClick={() => setShowCompose(!showCompose)}>{showCompose ? <X className="mr-2 h-4 w-4" /> : <Plus className="mr-2 h-4 w-4" />}{showCompose ? t.cancel : t.compose}</Button>}
      />

      {showCompose && (
        <Card>
          <CardHeader>
            <CardTitle>{t.sendMessage}</CardTitle>
            <CardDescription>{t.pickTeacher}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSend} className="space-y-4">
              <div className="space-y-2">
                <Label>{t.recipientEmail} <span className="text-xs text-muted-foreground">{t.optional}</span></Label>
                <Input
                  type="email"
                  value={form.recipient_email}
                  onChange={e => setForm(p => ({ ...p, recipient_email: e.target.value }))}
                  placeholder="teacher@school.com"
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
            <GraduationCap className="h-4 w-4 text-primary" aria-hidden="true" /> {t.teachers}
          </CardTitle>
          <CardDescription>{t.tapTeacher}</CardDescription>
        </CardHeader>
        <CardContent>
          {teachersLoading ? (
            <div className="flex items-center justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-hidden="true" /></div>
          ) : teachers.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {t.noTeachers}
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {teachers.map((teacher) => (
                <button
                  key={teacher.teacher_id}
                  onClick={() => teacher.email && pickTeacher(teacher.email, teacher.full_name, teacher.subjects[0])}
                  disabled={!teacher.email}
                  className={`rounded-xl border border-border bg-card p-4 text-left shadow-sm transition-all ${
                    teacher.email ? "hover:border-primary/40 hover:shadow-md" : "opacity-60"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <p className="font-medium">{teacher.full_name}</p>
                    {teacher.email ? (
                      <AtSign className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                    ) : null}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {teacher.subjects.length > 0
                      ? teacher.subjects.map((s) => <TokenBadge key={s} variant="info">{s}</TokenBadge>)
                      : <span className="text-xs text-muted-foreground">{t.noSubjects}</span>}
                  </div>
                  {teacher.classes.length > 0 && (
                    <p className="mt-2 text-xs text-muted-foreground">{teacher.classes.join(", ")}</p>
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
