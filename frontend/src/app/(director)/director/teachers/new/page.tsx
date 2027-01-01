"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ImageUpload } from "@/components/ui/image-upload"
import { useCreateTeacher } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import { GraduationCap, Loader2, CheckCircle2, ArrowLeft, Mail, Phone, BookOpen } from "lucide-react"
import Link from "next/link"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Add New Teacher",
    subtitle: "Create a new teacher account for the school",
    details: "Teacher Details",
    fullName: "Full Name",
    fullNameHint: "e.g. Emily Davis",
    email: "Email",
    phone: "Phone",
    subject: "Subject",
    subjectHint: "e.g. Mathematics",
    classes: "Assigned Classes",
    classesHint: "e.g. 10A, 10B",
    password: "Password",
    passwordHint: "Set initial password",
    cancel: "Cancel",
    creating: "Creating...",
    create: "Create Teacher Account",
    createdToast: "Teacher account created successfully",
    failed: "Failed to create teacher account",
    successTitle: "Teacher Account Created",
    redirecting: "Redirecting to teachers list...",
    photo: "Teacher Photo", photoRequired: "Photo and national ID are required",
    nationalId: "National ID Number", nationalIdPhoto: "National ID Photo",
    nationalIdPhotoHint: "Stored securely (locked)",
  },
  am: {
    title: "አዲስ መምህር ጨምር",
    subtitle: "ለትምህርት ቤቱ አዲስ የመምህር መመዝገቢያ ፍጠር",
    details: "የመምህሩ ዝርዝር",
    fullName: "ሙሉ ስም",
    fullNameHint: "ለምሳሌ ኤሚሊ ዴቪስ",
    email: "ኢሜይል",
    phone: "ስልክ",
    subject: "ትምህርት አይነት",
    subjectHint: "ለምሳሌ ሂሳብ",
    classes: "የተመደቡ ክፍሎች",
    classesHint: "ለምሳሌ 10A, 10B",
    password: "የይለፍ ቃል",
    passwordHint: "የመጀመሪያ የይለፍ ቃል ያዘጋጁ",
    cancel: "ሰርዝ",
    creating: "በመፍጠር ላይ...",
    create: "የመምህር መመዝገቢያ ፍጠር",
    createdToast: "የመምህር መመዝገቢያ በተሳካ ሁኔታ ተፈጥሯል",
    failed: "የመምህር መመዝገቢያ መፍጠር አልተሳካም",
    successTitle: "የመምህር መመዝገቢያ ተፈጥሯል",
    redirecting: "ወደ መምህራን ዝርዝር በመቀየር ላይ...",
    photo: "የመምህሩ ፎቶ", photoRequired: "ፎቶ እና ናሽናል አይዲ የግድ ያስፈልጋሉ",
    nationalId: "የብሔራዊ መታወቂያ ቁጥር", nationalIdPhoto: "የናሽናል አይዲ ፎቶ",
    nationalIdPhotoHint: "በደህንነት ተቆልፎ ይቀመጣል",
  },
  om: {
    title: "Barsiisaa Haaraa Dabali",
    subtitle: "Mana barumsaaf herrega barsiisaa haaraa uumi",
    details: "Bal'ina Barsiisaa",
    fullName: "Maqaa Guutuu",
    fullNameHint: "Fakkeenyaaf Emily Davis",
    email: "Iimeeilli",
    phone: "Bilbila",
    subject: "Barnoota",
    subjectHint: "Fakkeenyaaf Herrega",
    classes: "Kutaawwan Ramadaman",
    classesHint: "Fakkeenyaaf 10A, 10B",
    password: "Jecha Darbii",
    passwordHint: "Jecha darbii jalqabaa qindeessi",
    cancel: "Haqi",
    creating: "Uumaa jira...",
    create: "Herrega Barsiisaa Uumi",
    createdToast: "Herregni barsiisaa milkaa'inaan uumameera",
    failed: "Herrega barsiisaa uumuu hin dandeenye",
    successTitle: "Herregni Barsiisaa Uumameera",
    redirecting: "Gara tarreeffama barsiisotaatti jijjiiramaa jira...",
  },
  ti: {
    title: "ሓድሽ መምህር ወስኽ",
    subtitle: "ንቤት ትምህርቲ ሓድሽ ናይ መምህር ሒሳብ ፍጠር",
    details: "ዝርዝር መምህር",
    fullName: "ምሉእ ስም",
    fullNameHint: "ንኣብነት ኤሚሊ ዴቪስ",
    email: "ኢመይል",
    phone: "ተሌፎን",
    subject: "ዓይነት ትምህርቲ",
    subjectHint: "ንኣብነት ሒሳብ",
    classes: "ዝተመደባ ክፍልታት",
    classesHint: "ንኣብነት 10A, 10B",
    password: "መሕለፊ ቓል",
    passwordHint: "መጀመርታ መሕለፊ ቓል ኣዘጋጅ",
    cancel: "ሰርዝ",
    creating: "ይፈጥር ኣሎ...",
    create: "ሒሳብ መምህር ፍጠር",
    createdToast: "ሒሳብ መምህር ብዓወት ተፈጢሩ",
    failed: "ሒሳብ መምህር ምፍጣር ኣይተኻእለን",
    successTitle: "ሒሳብ መምህር ተፈጢሩ",
    redirecting: "ናብ ዝርዝር መማህራን ይመሓላለፍ ኣሎ...",
  },
}

export default function NewTeacherPage() {
  const router = useRouter()
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [form, setForm] = useState({ name: "", email: "", phone: "", subject: "", classes: "", password: "", photo_url: "", national_id: "", national_id_photo_url: "" })
  const [success, setSuccess] = useState(false)

  const { mutateAsync: createTeacher, isPending: saving } = useCreateTeacher()

  const update = (p: Partial<typeof form>) => setForm(prev => ({ ...prev, ...p }))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.photo_url || !form.national_id.trim() || !form.national_id_photo_url) {
      toast({ title: (t as any).photoRequired, variant: "destructive" })
      return
    }
    try {
      await createTeacher({
        full_name: form.name, email: form.email, phone: form.phone, subject: form.subject,
        assigned_classes: form.classes, password: form.password,
        photo_url: form.photo_url, national_id: form.national_id.trim(),
        national_id_photo_url: form.national_id_photo_url,
      } as any)
      toast({ title: t.createdToast })
      setSuccess(true)
      setTimeout(() => router.push("/director/teachers"), 1500)
    } catch (err: any) {
      toast({ title: err?.response?.data?.detail || t.failed, variant: "destructive" })
    }
  }

  if (success) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Card className="w-full max-w-md text-center">
          <CardContent className="pt-8 pb-8">
            <CheckCircle2 className="mx-auto h-12 w-12 text-green-600 mb-4" />
            <h2 className="text-xl font-semibold">{t.successTitle}</h2>
            <p className="text-sm text-muted-foreground mt-2">{t.redirecting}</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/director/teachers"><Button variant="ghost" size="icon"><ArrowLeft className="h-4 w-4" /></Button></Link>
        <div>
          <h1 className="text-2xl font-bold">{t.title}</h1>
          <p className="text-sm text-muted-foreground">{t.subtitle}</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><GraduationCap className="h-5 w-5" /> {t.details}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <ImageUpload
                id="teacher-photo"
                label={(t as any).photo}
                hint={(t as any).photoRequired}
                required
                value={form.photo_url}
                onChange={(url) => update({ photo_url: url })}
              />
              <ImageUpload
                id="teacher-national-id-photo"
                label={(t as any).nationalIdPhoto}
                hint={(t as any).nationalIdPhotoHint}
                required
                variant="id"
                value={form.national_id_photo_url}
                onChange={(url) => update({ national_id_photo_url: url })}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{(t as any).nationalId} <span className="text-red-500">*</span></label>
              <Input value={form.national_id} onChange={e => update({ national_id: e.target.value })} required />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{t.fullName}</label>
              <Input placeholder={t.fullNameHint} value={form.name} onChange={e => update({ name: e.target.value })} required />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-2"><Mail className="h-3 w-3" /> {t.email}</label>
                <Input type="email" placeholder="teacher@school.edu" value={form.email} onChange={e => update({ email: e.target.value })} required />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-2"><Phone className="h-3 w-3" /> {t.phone}</label>
                <Input type="tel" placeholder="+251..." value={form.phone} onChange={e => update({ phone: e.target.value })} />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-2"><BookOpen className="h-3 w-3" /> {t.subject}</label>
                <Input placeholder={t.subjectHint} value={form.subject} onChange={e => update({ subject: e.target.value })} required />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">{t.classes}</label>
                <Input placeholder={t.classesHint} value={form.classes} onChange={e => update({ classes: e.target.value })} />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{t.password}</label>
              <Input type="password" placeholder={t.passwordHint} value={form.password} onChange={e => update({ password: e.target.value })} required />
            </div>

            <div className="border-t pt-4 flex justify-end gap-3">
              <Link href="/director/teachers"><Button type="button" variant="outline">{t.cancel}</Button></Link>
              <Button type="submit" className="gap-2" disabled={saving}>
                {saving ? <><Loader2 className="h-4 w-4 animate-spin" /> {t.creating}</> : t.create}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
