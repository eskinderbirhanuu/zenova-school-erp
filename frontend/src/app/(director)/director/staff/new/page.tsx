"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PageHeader } from "@/components/ui/page-header"
import { useCreateStaff } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import { Users, Loader2, CheckCircle2, ArrowLeft, Mail, Phone, Briefcase } from "lucide-react"
import Link from "next/link"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Add New Staff", description: "Create a new staff account for the school",
    details: "Staff Details", fullName: "Full Name", nameHint: "e.g. Jane Doe",
    email: "Email", phone: "Phone", department: "Department", role: "Role", password: "Password",
    selectDepartment: "Select department", selectRole: "Select role",
    administration: "Administration", facilities: "Facilities", it: "IT", finance: "Finance", hr: "HR",
    registrar: "Registrar", inventory: "Inventory", library: "Library", cafeteria: "Cafeteria", auditor: "Auditor",
    passwordHint: "Set initial password", cancel: "Cancel", create: "Create Staff Account",
    creating: "Creating...", created: "Staff account created successfully",
    failed: "Failed to create staff account",
    accountCreated: "Staff Account Created", redirecting: "Redirecting to staff list...",
  },
  am: {
    title: "አዲስ ሰራተኛ ጨምር", description: "ለትምህርት ቤቱ አዲስ የሰራተኛ መለያ ይፍጠሩ",
    details: "የሰራተኛ ዝርዝር", fullName: "ሙሉ ስም", nameHint: "ለምሳሌ ጄን ዶ",
    email: "ኢሜይል", phone: "ስልክ", department: "ክፍል", role: "ሚና", password: "የይለፍ ቃል",
    selectDepartment: "ክፍል ይምረጡ", selectRole: "ሚና ይምረጡ",
    administration: "አስተዳደር", facilities: "አገልግሎቶች", it: "አይቲ", finance: "ፋይናንስ", hr: "ሰው ኃይል",
    registrar: "ሬጅስትራር", inventory: "ክምችት", library: "ቤተ መጻሕፍት", cafeteria: "ካፊቴሪያ", auditor: "ኦዲተር",
    passwordHint: "የመጀመሪያ የይለፍ ቃል ያስገቡ", cancel: "ተወው", create: "የሰራተኛ መለያ ፍጠር",
    creating: "በመፍጠር ላይ...", created: "የሰራተኛ መለያ በተሳካ ሁኔታ ተፈጥሯል",
    failed: "የሰራተኛ መለያ መፍጠር አልተሳካም",
    accountCreated: "የሰራተኛ መለያ ተፈጥሯል", redirecting: "ወደ ሰራተኞች ዝርዝር በመቀየር ላይ...",
  },
  om: {
    title: "Hojjetaa Haaraa Dabali", description: "Mana barnootaatiif herrega hojjetaa haaraa uumi",
    details: "Bal'ina Hojjetaa", fullName: "Maqaa Guutuu", nameHint: "fkn. Jane Doe",
    email: "Imeelii", phone: "Bilbila", department: "Muummii", role: "Gahee", password: "Jecha Darbii",
    selectDepartment: "Muummii filadhu", selectRole: "Gahee filadhu",
    administration: "Bulchiinsa", facilities: "Dhaabbata", it: "IT", finance: "Faayinaansii", hr: "Hojjettoota",
    registrar: "Galmeessaa", inventory: "Kuusaa", library: "Manasa", cafeteria: "Kafateeriyaa", auditor: "Odiitara",
    passwordHint: "Jecha darbii jalqabaa galchi", cancel: "Dhiisi", create: "Herrega Hojjetaa Uumi",
    creating: "Uumaa jira...", created: "Herregni hojjetaa milkaa'inaan uumameera",
    failed: "Herrega hojjetaa uumuu hin dandeenye",
    accountCreated: "Herrega Hojjetaa Uumameera", redirecting: "Gara tarree hojjettootaatti deebi'aa jira...",
  },
  ti: {
    title: "ሓድሽ ሰራሕተኛ ወስኽ", description: "ንቤት ትምህርቲ ሓድሽ መእተዊ ሰራሕተኛ ፍጠር",
    details: "ዝርዝር ሰራሕተኛ", fullName: "ምሉእ ስም", nameHint: "ንኣብነት ጄይን ዶ",
    email: "ኢመይል", phone: "ስልኪ", department: "ክፍሊ", role: "ተራ", password: "መሕለፊ ቃል",
    selectDepartment: "ክፍሊ ምረጽ", selectRole: "ተራ ምረጽ",
    administration: "ኣስተዳደር", facilities: "ኣገልግሎታት", it: "ኣይቲ", finance: "ፋይናንስ", hr: "ሰብኣዊ ሃብቲ",
    registrar: "ሬጅስትራር", inventory: "ክምችት", library: "ቤተ መጻሕፍቲ", cafeteria: "ካፊቴርያ", auditor: "ኦዲተር",
    passwordHint: "መጀመርታዊ መሕለፊ ቃል ምዕርግ", cancel: "ሰርዝ", create: "መእተዊ ሰራሕተኛ ፍጠር",
    creating: "ይፈጥር ኣሎ...", created: "መእተዊ ሰራሕተኛ ብዓወት ተፈጢሩ",
    failed: "መእተዊ ሰራሕተኛ ምፍጣር ኣይተዓወቐን",
    accountCreated: "መእተዊ ሰራሕተኛ ተፈጢሩ", redirecting: "ናብ ዝርዝር ሰራሕተኛታት ተሓላሊፉ ኣሎ...",
  },
}

export default function NewStaffPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const router = useRouter()
  const [form, setForm] = useState({ name: "", email: "", phone: "", department: "", role: "", password: "" })
  const [success, setSuccess] = useState(false)

  const { mutateAsync: createStaff, isPending: saving } = useCreateStaff()

  const update = (p: Partial<typeof form>) => setForm(prev => ({ ...prev, ...p }))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await createStaff({ full_name: form.name, email: form.email, phone: form.phone, department: form.department, role_name: form.role, password: form.password } as any)
      toast({ title: t.created })
      setSuccess(true)
      setTimeout(() => router.push("/director/staff"), 1500)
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
          <Link href="/director/staff">
            <Button variant="ghost" size="icon"><ArrowLeft className="h-4 w-4" /></Button>
          </Link>
        }
      />

      <Card shadow="default">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Users className="h-5 w-5" /> {t.details}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">{t.fullName}</label>
              <Input placeholder={t.nameHint} value={form.name} onChange={e => update({ name: e.target.value })} required />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-2"><Mail className="h-3 w-3" /> {t.email}</label>
                <Input type="email" placeholder="staff@school.edu" value={form.email} onChange={e => update({ email: e.target.value })} required />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-2"><Phone className="h-3 w-3" /> {t.phone}</label>
                <Input type="tel" placeholder="+251..." value={form.phone} onChange={e => update({ phone: e.target.value })} />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-2"><Briefcase className="h-3 w-3" /> {t.department}</label>
                <select value={form.department} onChange={e => update({ department: e.target.value })} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" required>
                  <option value="">{t.selectDepartment}</option>
                  <option value="Administration">{t.administration}</option>
                  <option value="Facilities">{t.facilities}</option>
                  <option value="IT">{t.it}</option>
                  <option value="Finance">{t.finance}</option>
                  <option value="HR">{t.hr}</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">{t.role}</label>
                <select value={form.role} onChange={e => update({ role: e.target.value })} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" required>
                  <option value="">{t.selectRole}</option>
                  <option value="REGISTRAR">{t.registrar}</option>
                  <option value="FINANCE">{t.finance}</option>
                  <option value="HR">{t.hr}</option>
                  <option value="INVENTORY">{t.inventory}</option>
                  <option value="LIBRARY">{t.library}</option>
                  <option value="CAFETERIA">{t.cafeteria}</option>
                  <option value="AUDITOR">{t.auditor}</option>
                </select>
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{t.password}</label>
              <Input type="password" placeholder={t.passwordHint} value={form.password} onChange={e => update({ password: e.target.value })} required />
            </div>
            <div className="border-t pt-4 flex justify-end gap-3">
              <Link href="/director/staff"><Button type="button" variant="outline">{t.cancel}</Button></Link>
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
