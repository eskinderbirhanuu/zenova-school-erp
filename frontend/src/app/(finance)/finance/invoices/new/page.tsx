"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"
import { PageHeader } from "@/components/ui/page-header"
import { useStudents, useAcademicYears, useCreateInvoice } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import { ArrowLeft, Loader2, Plus, Trash2, Save } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "New Invoice",
    description: "Create a new student invoice",
    invoiceDetails: "Invoice Details",
    student: "Student",
    loading: "Loading...",
    selectStudent: "Select student...",
    academicYear: "Academic Year",
    selectYear: "Select year...",
    dueDate: "Due Date",
    lineItems: "Line Items",
    addLine: "Add Line",
    descriptionLabel: "Description",
    descriptionPlaceholder: "Tuition fee, etc.",
    amount: "Amount",
    total: "Total",
    cancel: "Cancel",
    createInvoice: "Create Invoice",
    fillRequired: "Please fill all required fields",
    addLineItem: "Add at least one line item",
    created: "Invoice created successfully",
    createFailed: "Failed to create invoice",
  },
  am: {
    title: "አዲስ ደረሰኝ",
    description: "አዲስ የተማሪ ደረሰኝ ይፍጠሩ",
    invoiceDetails: "የደረሰኝ ዝርዝሮች",
    student: "ተማሪ",
    loading: "በመጫን ላይ...",
    selectStudent: "ተማሪ ይምረጡ...",
    academicYear: "የትምህርት ዓመት",
    selectYear: "ዓመት ይምረጡ...",
    dueDate: "የመክፈያ ቀን",
    lineItems: "የመስመር ዕቃዎች",
    addLine: "መስመር ጨምር",
    descriptionLabel: "መግለጫ",
    descriptionPlaceholder: "የትምህርት ክፍያ ወዘተ.",
    amount: "መጠን",
    total: "ጠቅላላ",
    cancel: "ተወው",
    createInvoice: "ደረሰኝ ፍጠር",
    fillRequired: "እባክዎ ሁሉንም አስፈላጊ መስኮች ይሙሉ",
    addLineItem: "ቢያንስ አንድ የመስመር ዕቃ ይጨምሩ",
    created: "ደረሰኝ በተሳካ ሁኔታ ተፈጥሯል",
    createFailed: "ደረሰኝ መፍጠር አልተሳካም",
  },
  om: {
    title: "Invoosii Haaraa",
    description: "Invoosii barataa haaraa uumi",
    invoiceDetails: "Bal'ina Invoosii",
    student: "Barataa",
    loading: "Fe'aa jira...",
    selectStudent: "Barataa filadhu...",
    academicYear: "Waggaa Barnootaa",
    selectYear: "Waggaa filadhu...",
    dueDate: "Guyyaa Kaffaltii",
    lineItems: "Meeyaa Sararaa",
    addLine: "Sarara Dabali",
    descriptionLabel: "Ibsa",
    descriptionPlaceholder: "Kaffaltii barnootaa, fi kkf.",
    amount: "Hamma",
    total: "Waliigala",
    cancel: "Dhiisi",
    createInvoice: "Invoosii Uumi",
    fillRequired: "Maaloo dirreewwan barbaachisoo hunda guutaa",
    addLineItem: "Yoo xiqqaate meeshaa sararaa tokko dabalaa",
    created: "Invoosii milkaaniin uumame",
    createFailed: "Invoosii uumuu hin milkoofne",
  },
  ti: {
    title: "ሓድሽ ደረሰኝ",
    description: "ሓድሽ ናይ ተማሃራይ ደረሰኝ ፍጠር",
    invoiceDetails: "ዝርዝር ደረሰኝ",
    student: "ተማሃራይ",
    loading: "ይጽዕን ኣሎ...",
    selectStudent: "ተማሃራይ ምረጽ...",
    academicYear: "ዓመት ትምህርቲ",
    selectYear: "ዓመት ምረጽ...",
    dueDate: "ዕለት ክፍሊት",
    lineItems: "ናይ መስመር ኣቕሑ",
    addLine: "መስመር ወስኽ",
    descriptionLabel: "መግለጺ",
    descriptionPlaceholder: "ክፍሊት ትምህርቲ፣ ወዘተ.",
    amount: "መጠን",
    total: "ጠቕላላ",
    cancel: "ሰርዝ",
    createInvoice: "ደረሰኝ ፍጠር",
    fillRequired: "በጃኹም ኩሎም ኣስፈላጊ መስክታት ምልኡ",
    addLineItem: "እንተወሓደ ሓደ ናይ መስመር ኣቕሓ ወስኹ",
    created: "ደረሰኝ ብዓወት ተፈጢሩ",
    createFailed: "ደረሰኝ ምፍጣር ኣይተዓወተን",
  },
}

interface LineItem { description: string; amount: string }

export default function NewInvoicePage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const router = useRouter()
  const { data: students, isLoading: studentsLoading } = useStudents({ limit: 500 } as any)
  const { data: years, isLoading: yearsLoading } = useAcademicYears()

  const { mutateAsync: createInvoice, isPending: submitting } = useCreateInvoice()

  const [studentId, setStudentId] = useState("")
  const [yearId, setYearId] = useState("")
  const [dueDate, setDueDate] = useState("")
  const [lines, setLines] = useState<LineItem[]>([{ description: "", amount: "" }])

  const addLine = () => setLines(prev => [...prev, { description: "", amount: "" }])
  const removeLine = (idx: number) => setLines(prev => prev.filter((_, i) => i !== idx))
  const updateLine = (idx: number, field: keyof LineItem, value: string) => {
    setLines(prev => prev.map((l, i) => i === idx ? { ...l, [field]: value } : l))
  }

  const total = lines.reduce((sum, l) => sum + (parseFloat(l.amount) || 0), 0)

  const handleSubmit = async () => {
    if (!studentId || !yearId || !dueDate) {
      toast({ title: t.fillRequired, variant: "destructive" })
      return
    }
    const validLines = lines.filter((l: any) => l.description && l.amount)
    if (validLines.length === 0) {
      toast({ title: t.addLineItem, variant: "destructive" })
      return
    }

    try {
      await createInvoice({
        student_id: studentId,
        academic_year_id: yearId,
        due_date: dueDate,
        lines: validLines.map((l: any) => ({ description: l.description, amount: parseFloat(l.amount) })),
      } as any)
      toast({ title: t.created })
      router.push("/finance/invoices")
    } catch (err: any) {
      toast({ title: err.response?.data?.detail || t.createFailed, variant: "destructive" })
    }
  }

  const studentsList = students || []
  const yearsList = years || []

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.push("/finance/invoices")}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <PageHeader title={t.title} description={t.description} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t.invoiceDetails}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="invoice-student">{t.student}</Label>
              <Select value={studentId} onValueChange={setStudentId}>
                <SelectTrigger id="invoice-student">
                  <SelectValue placeholder={studentsLoading ? t.loading : t.selectStudent} />
                </SelectTrigger>
                <SelectContent>
                  {studentsList.map((s: any) => (
                    <SelectItem key={s.id} value={s.id}>{s.full_name || s.student_id}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="invoice-year">{t.academicYear}</Label>
              <Select value={yearId} onValueChange={setYearId}>
                <SelectTrigger id="invoice-year">
                  <SelectValue placeholder={yearsLoading ? t.loading : t.selectYear} />
                </SelectTrigger>
                <SelectContent>
                  {yearsList.map((y: any) => (
                    <SelectItem key={y.id} value={y.id}>{y.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="invoice-due-date">{t.dueDate}</Label>
            <Input id="invoice-due-date" type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>{t.lineItems}</CardTitle>
          <Button variant="outline" size="sm" onClick={addLine}>
            <Plus className="mr-1 h-4 w-4" /> {t.addLine}
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {lines.map((line, idx) => (
            <div key={idx} className="flex items-end gap-3">
              <div className="flex-1 space-y-1">
                <Label htmlFor={`invoice-line-${idx}-description`} className="text-xs">{t.descriptionLabel}</Label>
                <Input
                  id={`invoice-line-${idx}-description`}
                  value={line.description}
                  onChange={e => updateLine(idx, "description", e.target.value)}
                  placeholder={t.descriptionPlaceholder}
                />
              </div>
              <div className="w-32 space-y-1">
                <Label htmlFor={`invoice-line-${idx}-amount`} className="text-xs">{t.amount}</Label>
                <Input
                  id={`invoice-line-${idx}-amount`}
                  type="number"
                  min="0"
                  step="0.01"
                  value={line.amount}
                  onChange={e => updateLine(idx, "amount", e.target.value)}
                  placeholder="0.00"
                />
              </div>
              {lines.length > 1 && (
                <Button variant="ghost" size="icon" onClick={() => removeLine(idx)} className="mb-0.5">
                  <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
                </Button>
              )}
            </div>
          ))}

          <div className="flex justify-end pt-3 border-t">
            <p className="text-lg font-bold">{t.total}: ${total.toFixed(2)}</p>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-3">
        <Button variant="outline" onClick={() => router.push("/finance/invoices")}>{t.cancel}</Button>
        <Button onClick={handleSubmit} disabled={submitting}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="mr-2 h-4 w-4" />}
          {t.createInvoice}
        </Button>
      </div>
    </div>
  )
}
