"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PageHeader } from "@/components/ui/page-header"
import { useCreateStaff } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import { UserCheck, Loader2, CheckCircle2, ArrowLeft, Mail, Phone } from "lucide-react"
import Link from "next/link"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    createdToast: "Registrar account created successfully",
    failedToast: "Failed to create registrar account",
    accountCreated: "Registrar Account Created",
    redirecting: "Redirecting to registrars list...",
    title: "Add New Registrar",
    description: "Create a new registrar account for the school",
    details: "Registrar Details",
    fullName: "Full Name",
    namePlaceholder: "e.g. Karen White",
    email: "Email",
    phone: "Phone",
    password: "Password",
    passwordPlaceholder: "Set initial password",
    cancel: "Cancel",
    creating: "Creating...",
    submit: "Create Registrar Account",
  },
  am: {
    createdToast: "የሬጅስትራር መለያ በተሳካ ሁኔታ ተፈጥሯል",
    failedToast: "የሬጅስትራር መለያ መፍጠር አልተሳካም",
    accountCreated: "የሬጅስትራር መለያ ተፈጥሯል",
    redirecting: "ወደ ሬጅስትራሮች ዝርዝር በመቀየር ላይ...",
    title: "አዲስ ሬጅስትራር ጨምር",
    description: "ለትምህርት ቤቱ አዲስ የሬጅስትራር መለያ ይፍጠሩ",
    details: "የሬጅስትራር ዝርዝር",
    fullName: "ሙሉ ስም",
    namePlaceholder: "ለምሳሌ፡ ካረን ዋይት",
    email: "ኢሜይል",
    phone: "ስልክ",
    password: "የይለፍ ቃል",
    passwordPlaceholder: "የመጀመሪያ ይለፍ ቃል ያዘጋጁ",
    cancel: "ሰርዝ",
    creating: "በመፍጠር ላይ...",
    submit: "የሬጅስትራር መለያ ፍጠር",
  },
  om: {
    createdToast: "Herrega galmeessaa milkaa'inaan uumame",
    failedToast: "Herrega galmeessaa uumuu hin dandeenye",
    accountCreated: "Herrega Galmeessaa Uumame",
    redirecting: "Gara tarree galmeessotaa deebi'aa jira...",
    title: "Galmeessaa Haaraa Dabali",
    description: "Mana barumsaaf herrega galmeessaa haaraa uumi",
    details: "Bal'ina Galmeessaa",
    fullName: "Maqaa Guutuu",
    namePlaceholder: "fkn. Karen White",
    email: "Imeelii",
    phone: "Bilbila",
    password: "Jecha Darbii",
    passwordPlaceholder: "Jecha darbii jalqabaa kaayi",
    cancel: "Haqi",
    creating: "Uumaa jira...",
    submit: "Herrega Galmeessaa Uumi",
  },
  ti: {
    createdToast: "መእተዊ ሬጅስትራር ብዓወት ተፈጢሩ",
    failedToast: "መእተዊ ሬጅስትራር ምፍጣር ኣይተዓወቐን",
    accountCreated: "መእተዊ ሬጅስትራር ተፈጢሩ",
    redirecting: "ናብ ዝርዝር ሬጅስትራራት ተሓላሊፉ ኣሎ...",
    title: "ሓድሽ ሬጅስትራር ወስኽ",
    description: "ንቤት ትምህርቲ ሓድሽ መእተዊ ሬጅስትራር ፍጠር",
    details: "ዝርዝር ሬጅስትራር",
    fullName: "ምሉእ ስም",
    namePlaceholder: "ንኣብነት ካረን ዋይት",
    email: "ኢመይል",
    phone: "ስልኪ",
    password: "መሕለፊ ቃል",
    passwordPlaceholder: "መጀመርታዊ መሕለፊ ቃል ምዕርግ",
    cancel: "ሰርዝ",
    creating: "ይፈጥር ኣሎ...",
    submit: "መእተዊ ሬጅስትራር ፍጠር",
  },
}

export default function NewRegistrarPage() {
  const router = useRouter()
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "" })
  const [success, setSuccess] = useState(false)

  const { mutateAsync: createStaff, isPending: saving } = useCreateStaff()

  const update = (p: Partial<typeof form>) => setForm(prev => ({ ...prev, ...p }))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await createStaff({ full_name: form.name, email: form.email, phone: form.phone, password: form.password, role_name: "REGISTRAR" } as any)
      toast({ title: t.createdToast })
      setSuccess(true)
      setTimeout(() => router.push("/director/registrars"), 1500)
    } catch (err: any) {
      toast({ title: err?.response?.data?.detail || t.failedToast, variant: "destructive" })
    }
  }

  if (success) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Card className="w-full max-w-md text-center">
          <CardContent className="pt-8 pb-8">
            <CheckCircle2 className="mx-auto h-12 w-12 text-green-600 mb-4" />
            <h2 className="text-xl font-semibold">{t.accountCreated}</h2>
            <p className="text-sm text-muted-foreground mt-2">{t.redirecting}</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      <PageHeader
        title={t.title}
        description={t.description}
        actions={
          <Link href="/director/registrars">
            <Button variant="ghost" size="icon"><ArrowLeft className="h-4 w-4" /></Button>
          </Link>
        }
      />

      <Card shadow="default">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><UserCheck className="h-5 w-5" /> {t.details}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">{t.fullName}</label>
              <Input placeholder={t.namePlaceholder} value={form.name} onChange={e => update({ name: e.target.value })} required />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-2"><Mail className="h-3 w-3" /> {t.email}</label>
                <Input type="email" placeholder="registrar@school.edu" value={form.email} onChange={e => update({ email: e.target.value })} required />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-2"><Phone className="h-3 w-3" /> {t.phone}</label>
                <Input type="tel" placeholder="+251..." value={form.phone} onChange={e => update({ phone: e.target.value })} />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{t.password}</label>
              <Input type="password" placeholder={t.passwordPlaceholder} value={form.password} onChange={e => update({ password: e.target.value })} required />
            </div>
            <div className="border-t pt-4 flex justify-end gap-3">
              <Link href="/director/registrars"><Button type="button" variant="outline">{t.cancel}</Button></Link>
              <Button type="submit" className="gap-2" disabled={saving}>
                {saving ? <><Loader2 className="h-4 w-4 animate-spin" /> {t.creating}</> : t.submit}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
