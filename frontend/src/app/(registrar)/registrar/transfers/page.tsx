"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { studentService } from "@/services/api"
import { useClasses } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import { Search, ArrowRightLeft } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "Student Transfers",
    searchStudent: "Search Student",
    searchPlaceholder: "Search by name or student ID...",
    search: "Search",
    results: "Results ({count})",
    id: "ID", name: "Name", currentClass: "Current Class", actions: "Actions",
    selected: "Selected", select: "Select",
    transferStudent: "Transfer Student",
    noClass: "No class",
    targetClass: "Target Class",
    selectTargetClass: "Select target class",
    reasonOptional: "Reason (optional)",
    reasonPlaceholder: "e.g. Academic performance",
    transferring: "Transferring...",
    confirmTransfer: "Confirm Transfer",
    emptyHint: "Search for a student to begin a transfer",
    searchFailed: "Search failed",
    selectRequired: "Select a student and target class",
    transferSuccess: "Transfer successful",
    movedToClass: "{name} moved to new class",
    transferFailed: "Transfer failed",
  },
  am: {
    heading: "የተማሪ ዝውውር",
    searchStudent: "ተማሪ ፈልግ",
    searchPlaceholder: "በስም ወይም በተማሪ መለያ ፈልግ...",
    search: "ፈልግ",
    results: "ውጤቶች ({count})",
    id: "መለያ", name: "ስም", currentClass: "አሁን ያለበት ክፍል", actions: "ተግባራት",
    selected: "ተመርጧል", select: "ምረጥ",
    transferStudent: "ተማሪ አዛውር",
    noClass: "ክፍል የለም",
    targetClass: "መድረሻ ክፍል",
    selectTargetClass: "መድረሻ ክፍል ምረጥ",
    reasonOptional: "ምክንያት (አማራጭ)",
    reasonPlaceholder: "ለምሳሌ የትምህርት አፈጻጸም",
    transferring: "በማዛወር ላይ...",
    confirmTransfer: "ዝውውሩን አረጋግጥ",
    emptyHint: "ዝውውር ለመጀመር ተማሪ ይፈልጉ",
    searchFailed: "ፍለጋ አልተሳካም",
    selectRequired: "ተማሪና መድረሻ ክፍል ይምረጡ",
    transferSuccess: "ዝውውር ተሳክቷል",
    movedToClass: "{name} ወደ አዲስ ክፍል ተዛውሯል",
    transferFailed: "ዝውውር አልተሳካም",
  },
  om: {
    heading: "Ce'umsa Barattootaa",
    searchStudent: "Barataa Barbaadi",
    searchPlaceholder: "Maqaa yookaan eenyummaa barataatiin barbaadi...",
    search: "Barbaadi",
    results: "Bu'aa ({count})",
    id: "Eenyummaa", name: "Maqaa", currentClass: "Kutaa Ammaa", actions: "Gochaalee",
    selected: "Filatameera", select: "Filadhu",
    transferStudent: "Barataa Ce'isi",
    noClass: "Kutaa hin qabu",
    targetClass: "Kutaa Barbaadame",
    selectTargetClass: "Kutaa barbaadame filadhu",
    reasonOptional: "Sababa (filannoo)",
    reasonPlaceholder: "fkn. Raawwii barnootaa",
    transferring: "Ce'isaa jira...",
    confirmTransfer: "Ce'umsa Mirkaneessi",
    emptyHint: "Ce'umsa jalqabuuf barataa barbaadi",
    searchFailed: "Barbaachisuu hin milkoofne",
    selectRequired: "Barataa fi kutaa barbaadame filadhu",
    transferSuccess: "Ce'umsi milkaa'eera",
    movedToClass: "{name} gara kutaa haaraa ce'era",
    transferFailed: "Ce'umsi hin milkoofne",
  },
  ti: {
    heading: "ዝውውር ተማሪዎች",
    searchStudent: "ተማሪ ድለ",
    searchPlaceholder: "ብስም ወይ ብመለያ ተማሪ ድለ...",
    search: "ድለ",
    results: "ውጽኢታት ({count})",
    id: "መለያ", name: "ስም", currentClass: "እንክብ ክፍሊ", actions: "ተግባራት",
    selected: "ተመሪጹ", select: "ምረጽ",
    transferStudent: "ተማሪ ኣዝውር",
    noClass: "ክፍሊ የለን",
    targetClass: "መድረሻ ክፍሊ",
    selectTargetClass: "መድረሻ ክፍሊ ምረጽ",
    reasonOptional: "ምኽንያት (ኣማራጺ)",
    reasonPlaceholder: "ንኣብነት ትምህርታዊ ኣፈጻጽማ",
    transferring: "የዝውዉር ኣሎ...",
    confirmTransfer: "ዝውውር ኣረጋግጽ",
    emptyHint: "ዝውውር ንምጅማር ተማሪ ድለ",
    searchFailed: "ድሌት ኣይተዓወተን",
    selectRequired: "ተማሪን መድረሻ ክፍልን ምረጽ",
    transferSuccess: "ዝውውር ተዓዊቱ",
    movedToClass: "{name} ናብ ሓድሽ ክፍሊ ተዛወረ",
    transferFailed: "ዝውውር ኣይተዓወተን",
  },
}

export default function TransfersPage() {
  const [students, setStudents] = useState<any[]>([])
  const [search, setSearch] = useState("")
  const [selectedStudent, setSelectedStudent] = useState<any | null>(null)
  const [targetClassId, setTargetClassId] = useState("")
  const [reason, setReason] = useState("")
  const [transferring, setTransferring] = useState(false)
  const { data: classesData } = useClasses()
  const [lang] = useLang()
  const t = pick(COPY, lang)

  const classes = classesData || []

  const searchStudents = async () => {
    if (!search.trim()) return
    try {
      const res = await studentService.list({ search: search.trim(), limit: 20 })
      setStudents(res.data || [])
    } catch { toast({ title: t.searchFailed, variant: "destructive" }) }
  }

  const doTransfer = async () => {
    if (!selectedStudent || !targetClassId) { toast({ title: t.selectRequired, variant: "destructive" }); return }
    setTransferring(true)
    try {
      await studentService.transfer(selectedStudent.id, { to_class_id: targetClassId, reason: reason || undefined } as any)
      toast({ title: t.transferSuccess, description: t.movedToClass.replace("{name}", selectedStudent.first_name) })
      setSelectedStudent(null)
      setTargetClassId("")
      setReason("")
      searchStudents()
    } catch { toast({ title: t.transferFailed, variant: "destructive" }) }
    setTransferring(false)
  }

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">{t.heading}</h1>
      <Card>
        <CardHeader><CardTitle>{t.searchStudent}</CardTitle></CardHeader>
        <CardContent>
          <div className="flex items-center gap-2">
            <Input placeholder={t.searchPlaceholder} value={search} onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && searchStudents()} className="max-w-sm" />
            <Button onClick={searchStudents}><Search className="mr-2 h-4 w-4" />{t.search}</Button>
          </div>
        </CardContent>
      </Card>
      {students.length > 0 && (
        <Card>
          <CardHeader><CardTitle>{t.results.replace("{count}", String(students.length))}</CardTitle></CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="pb-3 font-medium">{t.id}</th><th className="pb-3 font-medium">{t.name}</th>
                  <th className="pb-3 font-medium">{t.currentClass}</th><th className="pb-3 font-medium">{t.actions}</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s: any) => (
                  <tr key={s.id} className={`border-b last:border-0 ${selectedStudent?.id === s.id ? "bg-blue-50" : ""}`}>
                    <td className="py-3">{s.student_id}</td>
                    <td className="py-3">{s.first_name} {s.last_name}</td>
                    <td className="py-3">{s.current_class_name || "—"}</td>
                    <td className="py-3">
                      <Button variant="outline" size="sm" onClick={() => setSelectedStudent(s)}>
                        {selectedStudent?.id === s.id ? t.selected : t.select}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
      {selectedStudent && (
        <Card className="border-blue-200">
          <CardHeader><CardTitle className="flex items-center gap-2"><ArrowRightLeft className="h-5 w-5" /> {t.transferStudent}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg bg-muted/50 p-3">
              <p className="text-sm font-medium">{selectedStudent.first_name} {selectedStudent.last_name}</p>
              <p className="text-xs text-muted-foreground">{selectedStudent.student_id} — {selectedStudent.current_class_name || t.noClass}</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium">{t.targetClass}</label>
              <select value={targetClassId} onChange={e => setTargetClassId(e.target.value)}
                className="flex h-10 w-full max-w-sm rounded-md border border-input bg-background px-3 py-2 text-sm">
                <option value="">{t.selectTargetClass}</option>
                {classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium">{t.reasonOptional}</label>
              <Input value={reason} onChange={e => setReason(e.target.value)} placeholder={t.reasonPlaceholder} />
            </div>
            <Button onClick={doTransfer} disabled={!targetClassId || transferring}>
              {transferring ? t.transferring : t.confirmTransfer}
            </Button>
          </CardContent>
        </Card>
      )}
      {!students.length && !selectedStudent && (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">{t.emptyHint}</CardContent>
        </Card>
      )}
    </div>
  )
}
