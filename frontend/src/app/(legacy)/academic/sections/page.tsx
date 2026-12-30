"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useClasses, useSections, useCreateSection } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Sections", class: "Class", selectClass: "Select class", sectionName: "Section Name",
    capacity: "Capacity", add: "Add", name: "Name", noSections: "No sections",
    sectionCreated: "Section created", error: "Error", failed: "Failed",
  },
  am: {
    title: "ክፍልፍሎች", class: "ክፍል", selectClass: "ክፍል ይምረጡ", sectionName: "የክፍልፍል ስም",
    capacity: "አቅም", add: "ጨምር", name: "ስም", noSections: "ክፍልፍሎች የሉም",
    sectionCreated: "ክፍልፍል ተፈጥሯል", error: "ስህተት", failed: "አልተሳካም",
  },
  om: {
    title: "Kutawwan Xiqqaa", class: "Kutaa", selectClass: "Kutaa filadhaa", sectionName: "Maqaa Kutaa Xiqqaa",
    capacity: "Dandeettii", add: "Dabali", name: "Maqaa", noSections: "Kutawwan xiqqaan hin jiran",
    sectionCreated: "Kutaan xiqqaa uumameera", error: "Dogoggora", failed: "Hin milkoofne",
  },
  ti: {
    title: "ክፍልታት ንኣሽቱ", class: "ክፍሊ", selectClass: "ክፍሊ ምረጹ", sectionName: "ስም ክፍል",
    capacity: "ዓቕሚ", add: "ወስኽ", name: "ስም", noSections: "ክፍልታት ንኣሽቱ የለዉን",
    sectionCreated: "ክፍሊ ተፈጢሩ", error: "ጌጋ", failed: "ኣይተኻእለን",
  },
}

export default function SectionsPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [selectedClass, setSelectedClass] = useState("")
  const [name, setName] = useState("")
  const [capacity, setCapacity] = useState("")
  const { data: classes } = useClasses()
  const { data: sections } = useSections(selectedClass ? { class_id: selectedClass } : undefined)
  const createMutation = useCreateSection()

  const create = async () => {
    try {
      await createMutation.mutateAsync({ name, class_id: selectedClass, capacity: capacity ? Number(capacity) : null } as any)
      toast({ title: t.sectionCreated }); setName(""); setCapacity("")
    } catch (e: any) {
      toast({ title: t.error, description: e.response?.data?.detail || t.failed, variant: "destructive" })
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">{t.title}</h1>
      <div className="flex gap-4 items-end">
        <div className="space-y-2">
          <Label>{t.class}</Label>
          <Select value={selectedClass} onValueChange={setSelectedClass}>
            <SelectTrigger className="w-48"><SelectValue placeholder={t.selectClass} /></SelectTrigger>
            <SelectContent>
              {(classes || []).map((c: any) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>{t.sectionName}</Label>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="A" />
        </div>
        <div className="space-y-2">
          <Label>{t.capacity}</Label>
          <Input value={capacity} onChange={(e) => setCapacity(e.target.value)} placeholder="40" />
        </div>
        <Button onClick={create}>{t.add}</Button>
      </div>
      <Card>
        <CardHeader><CardTitle>{t.title}</CardTitle></CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="pb-3 font-medium">{t.name}</th><th className="pb-3 font-medium">{t.capacity}</th>
              </tr>
            </thead>
            <tbody>
              {(sections || []).map((s: any) => (
                <tr key={s.id} className="border-b last:border-0">
                  <td className="py-3">{s.name}</td><td className="py-3">{s.capacity || "—"}</td>
                </tr>
              ))}
              {(sections || []).length === 0 && <tr><td colSpan={2} className="py-6 text-center text-muted-foreground">{t.noSections}</td></tr>}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
