"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PageHeader } from "@/components/ui/page-header"
import { useCorporateDepartments, useCreateCorporateEmployee } from "@/hooks/queries"
import { Loader2 } from "lucide-react"
import Link from "next/link"
import { toast } from "@/hooks/use-toast"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "New Employee",
    description: "Register a corporate employee — a user account is provisioned automatically",
    back: "Back to Employees",
    fullName: "Full name *",
    fullNameHint: "e.g. Abebe Kebede",
    email: "Email *",
    phone: "Phone",
    department: "Department",
    noDepartment: "— No department —",
    position: "Position",
    positionHint: "e.g. Accountant",
    employmentType: "Employment type",
    fullTime: "Full-time",
    partTime: "Part-time",
    contract: "Contract",
    create: "Create Employee",
    cancel: "Cancel",
    requiredError: "Full name and email are required",
    created: "Employee created",
    createdBody: "A linked user account was provisioned automatically.",
    createFailed: "Create failed",
    emailInUse: "Email may already be in use",
  },
  am: {
    title: "አዲስ ሰራተኛ",
    description: "የድርጅት ሰራተኛ ይመዝግቡ — የተጠቃሚ መመዝገቢያ በራስ-ሰር ይዘጋጃል",
    back: "ወደ ሰራተኞች ተመለስ",
    fullName: "ሙሉ ስም *",
    fullNameHint: "ለምሳሌ አበበ ከበደ",
    email: "ኢሜይል *",
    phone: "ስልክ",
    department: "የሥራ ክፍል",
    noDepartment: "— የሥራ ክፍል የለም —",
    position: "የሥራ መደብ",
    positionHint: "ለምሳሌ አካውንታንት",
    employmentType: "የሥራ ዓይነት",
    fullTime: "ሙሉ ጊዜ",
    partTime: "የከፊል ጊዜ",
    contract: "ኮንትራት",
    create: "ሰራተኛ ፍጠር",
    cancel: "ሰርዝ",
    requiredError: "ሙሉ ስምና ኢሜይል ያስፈልጋሉ",
    created: "ሰራተኛ ተፈጥሯል",
    createdBody: "የተገናኘ የተጠቃሚ መመዝገቢያ በራስ-ሰር ተዘጋጅቷል።",
    createFailed: "መፍጠር አልተሳካም",
    emailInUse: "ኢሜይሉ አስቀድሞ በአገልግሎት ላይ ሊሆን ይችላል",
  },
  om: {
    title: "Hojjetaa Haaraa",
    description: "Hojjetaa daldalaa galmeessi — herregni fayyadamaa ofumaan qophaa'a",
    back: "Gara Hojjettootaa Deebi'i",
    fullName: "Maqaa guutuu *",
    fullNameHint: "Fakkeenyaaf Abebe Kebede",
    email: "Iimeeilli *",
    phone: "Bilbila",
    department: "Waajjira",
    noDepartment: "— Waajjira hin jiru —",
    position: "Gahee hojii",
    positionHint: "Fakkeenyaaf Herregaa",
    employmentType: "Gosa hojii",
    fullTime: "Yeroo guutuu",
    partTime: "Yeroo walakkaa",
    contract: "Waliigaltee",
    create: "Hojjetaa Uumi",
    cancel: "Haqi",
    requiredError: "Maqaa guutuu fi iimeeilli barbaachisu",
    created: "Hojjetaan uumameera",
    createdBody: "Herrega fayyadamaa walqabatee ofumaan qophaa'eera.",
    createFailed: "Uumuun hin milkoofne",
    emailInUse: "Iimeeilli duraan fayyadamaa jiraachuu danda'a",
  },
  ti: {
    title: "ሓድሽ ሰራሕተኛ",
    description: "ሰራሕተኛ ድርጅት መዝግብ — ሕዝቢ ተጠቃሚ ብራሱ ይዘጋጅ",
    back: "ናብ ሰራሕተኛታት ተመለስ",
    fullName: "ምሉእ ስም *",
    fullNameHint: "ኣብነት፡ ኣበበ ከበደ",
    email: "ኢመይል *",
    phone: "ስልኪ",
    department: "ክፍሊ",
    noDepartment: "— ክፍሊ የለን —",
    position: "ማዕረግ ስራሕ",
    positionHint: "ኣብነት፡ ኣካውንታንት",
    employmentType: "ዓይነት ስራሕ",
    fullTime: "ምሉእ ግዜ",
    partTime: "ከፊል ግዜ",
    contract: "ስምምዕ",
    create: "ሰራሕተኛ ፍጠር",
    cancel: "ሰርዝ",
    requiredError: "ምሉእ ስምን ኢመይልን የድለ",
    created: "ሰራሕተኛ ተፈጢሩ",
    createdBody: "ተያያዚ ሕዝቢ ተጠቃሚ ብራሱ ተዘጋጂሉ።",
    createFailed: "ምፍጣር ኣይተዓወተን",
    emailInUse: "ኢመይል ቀዲሙ ኣብ ጥቕሚ ክኸውን ይኽእል",
  },
}

export default function NewEmployeePage() {
  const router = useRouter()
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: departments } = useCorporateDepartments(false)
  const createMutation = useCreateCorporateEmployee()
  const [form, setForm] = useState({
    full_name: "", email: "", phone: "", department_id: "", position: "",
    employment_type: "full-time",
  })
  const [saving, setSaving] = useState(false)

  const setField = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }))

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.full_name.trim() || !form.email.trim()) {
      toast({ title: t.requiredError, variant: "destructive" })
      return
    }
    setSaving(true)
    try {
      // user_id is omitted on purpose: the backend provisions the linked user
      // account automatically (corporate admins cannot enumerate platform users).
      await createMutation.mutateAsync({
        full_name: form.full_name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim() || undefined,
        department_id: form.department_id || undefined,
        position: form.position.trim() || undefined,
        employment_type: form.employment_type,
      })
      toast({ title: t.created, description: t.createdBody })
      router.push("/corporate/employees")
    } catch (err: any) {
      toast({
        title: t.createFailed,
        description: err?.response?.data?.detail || t.emailInUse,
        variant: "destructive",
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <PageHeader
        title={t.title}
        description={t.description}
        actions={<Link href="/corporate/employees"><Button variant="outline">{t.back}</Button></Link>}
      />
      <Card>
        <CardHeader />
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="emp-name">{t.fullName}</Label>
              <Input id="emp-name" value={form.full_name} onChange={e => setField("full_name", e.target.value)}
                     placeholder={t.fullNameHint} maxLength={200} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="emp-email">{t.email}</Label>
              <Input id="emp-email" type="email" value={form.email} onChange={e => setField("email", e.target.value)}
                     placeholder="employee@company.et" maxLength={200} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="emp-phone">{t.phone}</Label>
              <Input id="emp-phone" value={form.phone} onChange={e => setField("phone", e.target.value)}
                     placeholder="+251..." maxLength={50} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="emp-dept">{t.department}</Label>
              <select id="emp-dept" value={form.department_id} onChange={e => setField("department_id", e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm">
                <option value="">{t.noDepartment}</option>
                {(departments || []).map((d: any) => (
                  <option key={d.id} value={d.id}>{d.name} ({d.code})</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="emp-position">{t.position}</Label>
              <Input id="emp-position" value={form.position} onChange={e => setField("position", e.target.value)}
                     placeholder={t.positionHint} maxLength={100} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="emp-type">{t.employmentType}</Label>
              <select id="emp-type" value={form.employment_type} onChange={e => setField("employment_type", e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm">
                <option value="full-time">{t.fullTime}</option>
                <option value="part-time">{t.partTime}</option>
                <option value="contract">{t.contract}</option>
              </select>
            </div>
            <div className="flex gap-3 pt-2">
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                {t.create}
              </Button>
              <Button type="button" variant="outline" onClick={() => router.push("/corporate/employees")}>
                {t.cancel}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
