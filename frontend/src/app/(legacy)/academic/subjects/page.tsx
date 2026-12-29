"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useClasses, useSubjects, useCreateSubject } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "Subjects", addSubject: "Add Subject", classLabel: "Class", selectClass: "Select class",
    name: "Name", namePlaceholder: "Mathematics", code: "Code", optional: "Optional", add: "Add",
    noSubjects: "No subjects", subjectCreated: "Subject created", errorTitle: "Error",
  },
  am: {
    heading: "ትምህርት አይነቶች", addSubject: "ትምህርት አይነት ጨምር", classLabel: "ክፍል", selectClass: "ክፍል ይምረጡ",
    name: "ስም", namePlaceholder: "ሒሳብ", code: "ኮድ", optional: "አማራጭ", add: "ጨምር",
    noSubjects: "ትምህርት አይነቶች የሉም", subjectCreated: "ትምህርት አይነት ተፈጥሯል", errorTitle: "ስህተት",
  },
  om: {
    heading: "Barnootawwan", addSubject: "Barnoota Dabali", classLabel: "Kutaa", selectClass: "Kutaa filadhu",
    name: "Maqaa", namePlaceholder: "Herrega", code: "Koodii", optional: "Filannoo", add: "Dabali",
    noSubjects: "Barnootawwan hin jiran", subjectCreated: "Barnootni uumameera", errorTitle: "Dogoggora",
  },
  ti: {
    heading: "ትምህርቲ ዓይነታት", addSubject: "ትምህርቲ ዓይነት ወስኽ", classLabel: "ክፍሊ", selectClass: "ክፍሊ ምረጽ",
    name: "ስም", namePlaceholder: "ሒሳብ", code: "ኮድ", optional: "ኣማራጺ", add: "ወስኽ",
    noSubjects: "ትምህርቲ ዓይነታት የለዉን", subjectCreated: "ትምህርቲ ዓይነት ተፈጢሩ", errorTitle: "ስሕተት",
  },
}

export default function SubjectsPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [classId, setClassId] = useState("")
  const [name, setName] = useState("")
  const [code, setCode] = useState("")
  const [isOptional, setIsOptional] = useState(false)
  const { data: classes } = useClasses()
  const { data: subjects } = useSubjects(classId ? { class_id: classId } : undefined)
  const createMutation = useCreateSubject()

  const create = async () => {
    try {
      await createMutation.mutateAsync({ name, code, class_id: classId, is_optional: isOptional } as any)
      toast({ title: t.subjectCreated }); setName(""); setCode(""); setIsOptional(false)
    } catch (e: any) {
      toast({ title: t.errorTitle, description: e.response?.data?.detail, variant: "destructive" })
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">{t.heading}</h1>
      <Card>
        <CardHeader><CardTitle>{t.addSubject}</CardTitle></CardHeader>
        <CardContent className="flex gap-4 items-end flex-wrap">
          <div className="space-y-2">
            <Label>{t.classLabel}</Label>
            <Select value={classId} onValueChange={setClassId}>
              <SelectTrigger className="w-48"><SelectValue placeholder={t.selectClass} /></SelectTrigger>
              <SelectContent>
                {(classes || []).map((c: any) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2"><Label>{t.name}</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t.namePlaceholder} /></div>
          <div className="space-y-2"><Label>{t.code}</Label><Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="MATH" /></div>
          <div className="flex items-center gap-2 pb-2">
            <input type="checkbox" id="opt" checked={isOptional} onChange={(e) => setIsOptional(e.target.checked)} />
            <Label htmlFor="opt">{t.optional}</Label>
          </div>
          <Button onClick={create}>{t.add}</Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>{t.heading}</CardTitle></CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="pb-3 font-medium">{t.name}</th><th className="pb-3 font-medium">{t.code}</th><th className="pb-3 font-medium">{t.optional}</th>
              </tr>
            </thead>
            <tbody>
              {(subjects || []).map((s: any) => (
                <tr key={s.id} className="border-b last:border-0">
                  <td className="py-3">{s.name}</td><td className="py-3">{s.code}</td>
                  <td className="py-3">{s.is_optional ? "✅" : "—"}</td>
                </tr>
              ))}
              {(subjects || []).length === 0 && <tr><td colSpan={3} className="py-6 text-center text-muted-foreground">{t.noSubjects}</td></tr>}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
