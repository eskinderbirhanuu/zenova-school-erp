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
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    created: "Director created successfully",
    createFailed: "Failed to create director",
    successTitle: "Director Created",
    redirecting: "Redirecting to directors list...",
    pageTitle: "Add New Director",
    pageDescription: "Create a new director account for the school",
    details: "Director Details",
    fullName: "Full Name",
    fullNamePlaceholder: "e.g. Dr. John Smith",
    email: "Email",
    phone: "Phone",
    department: "Department",
    departmentPlaceholder: "e.g. Academics",
    password: "Password",
    passwordPlaceholder: "Set initial password",
    cancel: "Cancel",
    creating: "Creating...",
    create: "Create Director",
  },
  am: {
    created: "ዳይሬክተሩ በተሳካ ሁኔታ ተፈጥሯል",
    createFailed: "ዳይሬክተር መፍጠር አልተሳካም",
    successTitle: "ዳይሬክተር ተፈጥሯል",
    redirecting: "ወደ ዳይሬክተሮች ዝርዝር በመሄድ ላይ...",
    pageTitle: "አዲስ ዳይሬክተር ጨምር",
    pageDescription: "ለትምህርት ቤቱ አዲስ የዳይሬክተር መለያ ይፍጠሩ",
    details: "የዳይሬክተር መረጃ",
    fullName: "ሙሉ ስም",
    fullNamePlaceholder: "ለምሳሌ፡ ዶ/ር ጆን ስሚዝ",
    email: "ኢሜይል",
    phone: "ስልክ",
    department: "ክፍል",
    departmentPlaceholder: "ለምሳሌ፡ አካዳሚክ",
    password: "የይለፍ ቃል",
    passwordPlaceholder: "የመጀመሪያ የይለፍ ቃል ያዘጋጁ",
    cancel: "ሰርዝ",
    creating: "በመፍጠር ላይ...",
    create: "ዳይሬክተር ፍጠር",
  },
  om: {
    created: "Daayrektaraan milkaa'inaan uumameera",
    createFailed: "Daayrektara uumuu hin milkoofne",
    successTitle: "Daayrektaraan Uumameera",
    redirecting: "Gara tarree daayrektarootaatti ce'aa jira...",
    pageTitle: "Daayrektara Haaraa Ida'i",
    pageDescription: "Mana barumsaaf herrega daayrektaraa haaraa uumi",
    details: "Ibsa Daayrektaraa",
    fullName: "Maqaa Guutuu",
    fullNamePlaceholder: "fkn. Dr. John Smith",
    email: "Imeelii",
    phone: "Bilbila",
    department: "Damee",
    departmentPlaceholder: "fkn. Barnoota",
    password: "Jecha Darbii",
    passwordPlaceholder: "Jecha darbii jalqabaa qindeessi",
    cancel: "Haqi",
    creating: "Uumaa jira...",
    create: "Daayrektara Uumi",
  },
  ti: {
    created: "ዳይሬክተር ብዓወት ተፈጢሩ",
    createFailed: "ዳይሬክተር ምፍጣር ኣይተኻእለን",
    successTitle: "ዳይሬክተር ተፈጢሩ",
    redirecting: "ናብ ዝርዝር ዳይሬክተራት ትቐይድ ኣለኻ...",
    pageTitle: "ሓድሽ ዳይሬክተር ወስኽ",
    pageDescription: "ንቤት ትምህርቲ ሓድሽ ሕሳብ ዳይሬክተር ፍጠር",
    details: "ዝርዝር ዳይሬክተር",
    fullName: "ምሉእ ስም",
    fullNamePlaceholder: "ንኣብነት፡ ዶ/ር ጆን ስሚዝ",
    email: "ኢመይል",
    phone: "ስልኪ",
    department: "ክፍሊ",
    departmentPlaceholder: "ንኣብነት፡ ኣካዳሚክ",
    password: "ቃል መሕለፊ",
    passwordPlaceholder: "ቀዳማይ ቃል መሕለፊ ኣቐምጥ",
    cancel: "ሰርዝ",
    creating: "ኣብ ምፍጣር...",
    create: "ዳይሬክተር ፍጠር",
  },
}

export default function NewDirectorPage() {
  const router = useRouter()
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [form, setForm] = useState({ name: "", email: "", phone: "", department: "", password: "" })
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)

  const update = (p: Partial<typeof form>) => setForm(prev => ({ ...prev, ...p }))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      await staffService.create({ full_name: form.name, email: form.email, phone: form.phone, department: form.department, password: form.password, role_name: "DIRECTOR" } as Partial<Staff>)
      toast({ title: t.created })
      setSuccess(true)
      setTimeout(() => router.push("/admin/directors"), 1500)
    } catch (err: any) {
      toast({ title: err?.response?.data?.detail || t.createFailed, variant: "destructive" })
    } finally { setLoading(false) }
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
    <div className="max-w-2xl mx-auto space-y-8">
      <PageHeader
        title={t.pageTitle}
        description={t.pageDescription}
        actions={
          <Link href="/admin/directors">
            <Button variant="ghost" size="icon"><ArrowLeft className="h-4 w-4" /></Button>
          </Link>
        }
      />

      <Card shadow="default">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><UserCog className="h-5 w-5" /> {t.details}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="director-new-full-name">{t.fullName}</label>
              <Input id="director-new-full-name" placeholder={t.fullNamePlaceholder} value={form.name} onChange={e => update({ name: e.target.value })} required />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-2" htmlFor="director-new-email"><Mail className="h-3 w-3" /> {t.email}</label>
                <Input id="director-new-email" type="email" placeholder="director@school.edu" value={form.email} onChange={e => update({ email: e.target.value })} required />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-2" htmlFor="director-new-phone"><Phone className="h-3 w-3" /> {t.phone}</label>
                <Input id="director-new-phone" type="tel" placeholder="+251..." value={form.phone} onChange={e => update({ phone: e.target.value })} />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-2" htmlFor="director-new-department"><Briefcase className="h-3 w-3" /> {t.department}</label>
                <Input id="director-new-department" placeholder={t.departmentPlaceholder} value={form.department} onChange={e => update({ department: e.target.value })} />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="director-new-password">{t.password}</label>
                <Input id="director-new-password" type="password" placeholder={t.passwordPlaceholder} value={form.password} onChange={e => update({ password: e.target.value })} required />
              </div>
            </div>

            <div className="border-t pt-4 flex justify-end gap-3">
              <Link href="/admin/directors"><Button type="button" variant="outline">{t.cancel}</Button></Link>
              <Button type="submit" className="gap-2" disabled={loading}>
                {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> {t.creating}</> : t.create}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
