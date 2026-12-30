"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { PageHeader } from "@/components/ui/page-header"
import { useCreateCorporateDepartment } from "@/hooks/queries"
import { Loader2 } from "lucide-react"
import Link from "next/link"
import { toast } from "@/hooks/use-toast"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    nameRequired: "Name and code are required", created: "Department created",
    createFailed: "Create failed", duplicate: "Department name or code may already exist",
    title: "New Department", description: "Create a corporate department", back: "Back to Departments",
    name: "Name *", namePlaceholder: "e.g. Human Resources",
    code: "Code *", codePlaceholder: "e.g. HR",
    desc: "Description", descPlaceholder: "What does this department do?",
    create: "Create Department", cancel: "Cancel",
  },
  am: {
    nameRequired: "ስምና ኮድ ያስፈልጋሉ", created: "የሥራ ክፍል ተፈጥሯል",
    createFailed: "መፍጠር አልተሳካም", duplicate: "የሥራ ክፍል ስም ወይም ኮድ አስቀድሞ ሊኖር ይችላል",
    title: "አዲስ የሥራ ክፍል", description: "የኮርፖሬት የሥራ ክፍል ይፍጠሩ", back: "ወደ የሥራ ክፍሎች ተመለስ",
    name: "ስም *", namePlaceholder: "ለምሳሌ፡ የሰው ሀብት",
    code: "ኮድ *", codePlaceholder: "ለምሳሌ፡ HR",
    desc: "መግለጫ", descPlaceholder: "ይህ የሥራ ክፍል ምን ይሠራል?",
    create: "የሥራ ክፍል ፍጠር", cancel: "ሰርዝ",
  },
  om: {
    nameRequired: "Maqaa fi koodiin barbaachisu", created: "Dameen uumameera",
    createFailed: "Uumuun hin milkoofne", duplicate: "Maqaan yookaan koodiin damee duraan jiraachuu danda'a",
    title: "Damee Haaraa", description: "Damee koorpooraatii uumaa", back: "Deebi'i Dameewwanitti",
    name: "Maqaa *", namePlaceholder: "fkn. Qabeenya Namaa",
    code: "Koodii *", codePlaceholder: "fkn. HR",
    desc: "Ibsa", descPlaceholder: "Dameen kun maal hojjata?",
    create: "Damee Uumi", cancel: "Haqi",
  },
  ti: {
    nameRequired: "ስምን ኮድን የድለ", created: "ክፍሊ ተፈጢሩ",
    createFailed: "ምፍጣር ኣይተዓወተን", duplicate: "ስም ወይ ኮድ ክፍሊ ቀዲሙ ክህሉ ይኽእል",
    title: "ሓድሽ ክፍሊ", description: "ክፍሊ ድርጅት ፍጠር", back: "ናብ ክፍልታት ተመለስ",
    name: "ስም *", namePlaceholder: "ኣብነት፡ ሰብኣዊ ሃብቲ",
    code: "ኮድ *", codePlaceholder: "ኣብነት፡ HR",
    desc: "መግለጺ", descPlaceholder: "እዚ ክፍሊ እንታይ ይሰርሕ?",
    create: "ክፍሊ ፍጠር", cancel: "ሰርዝ",
  },
}

export default function NewDepartmentPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const router = useRouter()
  const createMutation = useCreateCorporateDepartment()
  const [form, setForm] = useState({ name: "", code: "", description: "" })
  const [saving, setSaving] = useState(false)

  const setField = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }))

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim() || !form.code.trim()) {
      toast({ title: t.nameRequired, variant: "destructive" })
      return
    }
    setSaving(true)
    try {
      await createMutation.mutateAsync({
        name: form.name.trim(),
        code: form.code.trim().toUpperCase(),
        description: form.description.trim() || undefined,
      })
      toast({ title: t.created })
      router.push("/corporate/departments")
    } catch (err: any) {
      toast({
        title: t.createFailed,
        description: err?.response?.data?.detail || t.duplicate,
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
        actions={<Link href="/corporate/departments"><Button variant="outline">{t.back}</Button></Link>}
      />
      <Card>
        <CardHeader />
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="dept-name">{t.name}</Label>
              <Input id="dept-name" value={form.name} onChange={e => setField("name", e.target.value)}
                     placeholder={t.namePlaceholder} maxLength={100} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="dept-code">{t.code}</Label>
              <Input id="dept-code" value={form.code} onChange={e => setField("code", e.target.value)}
                     placeholder={t.codePlaceholder} maxLength={20} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="dept-desc">{t.desc}</Label>
              <Textarea id="dept-desc" value={form.description} onChange={e => setField("description", e.target.value)}
                        placeholder={t.descPlaceholder} rows={3} maxLength={500} />
            </div>
            <div className="flex gap-3 pt-2">
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                {t.create}
              </Button>
              <Button type="button" variant="outline" onClick={() => router.push("/corporate/departments")}>
                {t.cancel}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
