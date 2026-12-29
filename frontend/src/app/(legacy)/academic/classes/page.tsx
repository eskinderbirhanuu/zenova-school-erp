"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useClasses, useCreateClass } from "@/hooks/queries"
import { Plus } from "lucide-react"
import { toast } from "@/hooks/use-toast"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    created: "Class created",
    error: "Error",
    failed: "Failed",
    heading: "Classes",
    addClass: "Add Class",
    newClass: "New Class",
    name: "Name",
    namePlaceholder: "Grade 1",
    code: "Code",
    codePlaceholder: "G1",
    save: "Save",
    allClasses: "All Classes",
    noClasses: "No classes",
  },
  am: {
    created: "ክፍል ተፈጥሯል",
    error: "ስህተት",
    failed: "አልተሳካም",
    heading: "ክፍሎች",
    addClass: "ክፍል ጨምር",
    newClass: "አዲስ ክፍል",
    name: "ስም",
    namePlaceholder: "ክፍል 1",
    code: "ኮድ",
    codePlaceholder: "G1",
    save: "አስቀምጥ",
    allClasses: "ሁሉም ክፍሎች",
    noClasses: "ክፍሎች የሉም",
  },
  om: {
    created: "Kutaan uumameera",
    error: "Dogongora",
    failed: "Hin milkoofne",
    heading: "Kutaa",
    addClass: "Kutaa Dabali",
    newClass: "Kutaa Haaraa",
    name: "Maqaa",
    namePlaceholder: "Kutaa 1",
    code: "Koodii",
    codePlaceholder: "G1",
    save: "Olkaa'i",
    allClasses: "Kutaa Hunda",
    noClasses: "Kutaan hin jiru",
  },
  ti: {
    created: "ክፍሊ ተፈጢሩ",
    error: "ጌጋ",
    failed: "ኣይተኻእለን",
    heading: "ክፍልታት",
    addClass: "ክፍሊ ወስኽ",
    newClass: "ሓድሽ ክፍሊ",
    name: "ስም",
    namePlaceholder: "ክፍሊ 1",
    code: "ኮድ",
    codePlaceholder: "G1",
    save: "ኣቐምጥ",
    allClasses: "ኩሎም ክፍልታት",
    noClasses: "ክፍልታት የለዉን",
  },
}

export default function ClassesPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [name, setName] = useState("")
  const [code, setCode] = useState("")
  const [showForm, setShowForm] = useState(false)
  const { data: classes } = useClasses()
  const createMutation = useCreateClass()

  const create = async () => {
    try {
      await createMutation.mutateAsync({ name, code } as any)
      toast({ title: t.created })
      setName(""); setCode(""); setShowForm(false)
    } catch (e: any) {
      toast({ title: t.error, description: e.response?.data?.detail || t.failed, variant: "destructive" })
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">{t.heading}</h1>
        <Button onClick={() => setShowForm(!showForm)}><Plus className="mr-2 h-4 w-4" />{t.addClass}</Button>
      </div>

      {showForm && (
        <Card>
          <CardHeader><CardTitle>{t.newClass}</CardTitle></CardHeader>
          <CardContent className="flex gap-4 items-end">
            <div className="space-y-2">
              <Label>{t.name}</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t.namePlaceholder} />
            </div>
            <div className="space-y-2">
              <Label>{t.code}</Label>
              <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder={t.codePlaceholder} />
            </div>
            <Button onClick={create}>{t.save}</Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>{t.allClasses}</CardTitle></CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="pb-3 font-medium">{t.name}</th>
                <th className="pb-3 font-medium">{t.code}</th>
              </tr>
            </thead>
            <tbody>
              {(classes || []).map((c: any) => (
                <tr key={c.id} className="border-b last:border-0">
                  <td className="py-3">{c.name}</td>
                  <td className="py-3 text-muted-foreground">{c.code}</td>
                </tr>
              ))}
              {(classes || []).length === 0 && <tr><td colSpan={2} className="py-6 text-center text-muted-foreground">{t.noClasses}</td></tr>}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
