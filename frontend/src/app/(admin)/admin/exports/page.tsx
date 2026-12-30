"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Download, FileSpreadsheet, Calendar, Users, DollarSign, BookOpen, Loader2 } from "lucide-react"
import api from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "Data Export",
    subheading: "Export school data to Excel spreadsheets",
    configure: "Configure export options then download",
    exportTitle: "Export {type}",
    data: "Data",
    dateFrom: "Date From",
    dateTo: "Date To",
    exporting: "Exporting...",
    download: "Download {type}.xlsx",
    exportFailed: "Export of {type} failed",
    students: "Students",
    studentsDesc: "All student records with class and status",
    invoices: "Invoices",
    invoicesDesc: "Invoice records with amounts and status",
    payments: "Payments",
    paymentsDesc: "Payment records and transaction history",
    examResults: "Exam Results",
    examResultsDesc: "Exam results with scores and grades",
    attendance: "Attendance",
    attendanceDesc: "Attendance records with date range filter",
    errForbidden: "Your role cannot export this data.",
    errNotFound: "This export is not available on this server.",
    errNetwork: "The server could not be reached. Check your connection.",
    errFallback: "Check permissions and try again.",
  },
  am: {
    heading: "የመረጃ ማውጣት",
    subheading: "የትምህርት ቤት መረጃን ወደ Excel ሉሆች ያውጡ",
    configure: "የማውጣት አማራጮችን ያዘጋጁ ከዚያ ያውርዱ",
    exportTitle: "{type} ማውጣት",
    data: "መረጃ",
    dateFrom: "ከቀን",
    dateTo: "እስከ ቀን",
    exporting: "በማውጣት ላይ...",
    download: "{type}.xlsx አውርድ",
    exportFailed: "የ{type} ማውጣት አልተሳካም",
    students: "ተማሪዎች",
    studentsDesc: "ሁሉም የተማሪ መዝገቦች ከክፍል እና ከሁኔታ ጋር",
    invoices: "ደረሰኝ ጥያቄዎች",
    invoicesDesc: "የደረሰኝ ጥያቄ መዝገቦች ከመጠን እና ከሁኔታ ጋር",
    payments: "ክፍያዎች",
    paymentsDesc: "የክፍያ መዝገቦች እና የግብይት ታሪክ",
    examResults: "የፈተና ውጤቶች",
    examResultsDesc: "የፈተና ውጤቶች ከነጥብ እና ከደረጃ ጋር",
    attendance: "መገኘት",
    attendanceDesc: "የመገኘት መዝገቦች በቀን ክልል ማጣሪያ",
    errForbidden: "ሚናዎ ይህን መረጃ ማውጣት አይችልም።",
    errNotFound: "ይህ ማውጣት በዚህ አገልጋይ ላይ የለም።",
    errNetwork: "አገልጋዩ ላይ መድረስ አልተቻለም። ግንኙነትዎን ያረጋግጡ።",
    errFallback: "ፈቃዶችን ያረጋግጡ እና እንደገና ይሞክሩ።",
  },
  om: {
    heading: "Daataa Baasuu",
    subheading: "Daataa mana barumsaa gara waraqaa Exceltti baasaa",
    configure: "Filannoowwan baasuu qindeessitii buufadhaa",
    exportTitle: "Baasuu {type}",
    data: "Daataa",
    dateFrom: "Guyyaa Jalqabaa",
    dateTo: "Guyyaa Dhumaa",
    exporting: "Baasaa jira...",
    download: "{type}.xlsx buufadhu",
    exportFailed: "Baasuu {type} hin milkoofne",
    students: "Barattoota",
    studentsDesc: "Galmee barattootaa hunda kutaa fi haala waliin",
    invoices: "Nagahee Gaafannoo",
    invoicesDesc: "Galmee nagahee gaafannoo gatii fi haala waliin",
    payments: "Kaffaltiiwwan",
    paymentsDesc: "Galmee kaffaltii fi seenaa waliigalaa",
    examResults: "Bu'aalee Qormaataa",
    examResultsDesc: "Bu'aalee qormaataa qabxii fi sadarkaa waliin",
    attendance: "Argannaa",
    attendanceDesc: "Galmee argannaa filtara guyyaa waliin",
    errForbidden: "Gaheen keessan daataa kana baasuu hin danda'u.",
    errNotFound: "Baasuu kun tajaajilaa kana irratti hin jiru.",
    errNetwork: "Tajaajilaan hin argamne. Quunnamtii keessan ilaalaa.",
    errFallback: "Eeyyama ilaalaatii irra deebi'ii yaalaa.",
  },
  ti: {
    heading: "ምውጻእ ዳታ",
    subheading: "ዳታ ቤት ትምህርቲ ናብ ሉሓት Excel ኣውጽእ",
    configure: "ኣማራጺታት ምውጻእ ኣቐምጥካ ኣውርድ",
    exportTitle: "ኣውጽእ {type}",
    data: "ዳታ",
    dateFrom: "ካብ ዕለት",
    dateTo: "ክሳብ ዕለት",
    exporting: "ኣብ ምውጻእ...",
    download: "ኣውርድ {type}.xlsx",
    exportFailed: "ምውጻእ {type} ኣይተዓወተን",
    students: "ተማሃሮ",
    studentsDesc: "ኩሎም መዝገባት ተማሃሮ ምስ ክፍሊን ኩነታትን",
    invoices: "ኢንቮይሳት",
    invoicesDesc: "መዝገባት ኢንቮይስ ምስ መጠንን ኩነታትን",
    payments: "ክፍሊታት",
    paymentsDesc: "መዝገባት ክፍሊትን ታሪኽ ግብይትን",
    examResults: "ውጽኢት ፈተና",
    examResultsDesc: "ውጽኢት ፈተና ምስ ነጥብታትን ደረጃታትን",
    attendance: "ምግኣዝ",
    attendanceDesc: "መዝገባት ምግኣዝ ምስ ማጣሪያ ክልል ዕለት",
    errForbidden: "ሚናኻ ነዚ ዳታ ክውጽእ ኣይክእልን።",
    errNotFound: "እዚ ምውጻእ ኣብዚ ኣገልጋሊ የለን።",
    errNetwork: "ናብ ኣገልጋሊ ምብጻሕ ኣይተኻእለን። ምስራሕካ ኣረጋግጽ።",
    errFallback: "ፍቓድ ኣረጋግጽን መልስኻ ፈትን።",
  },
}

// The export request uses responseType "blob", so an error body arrives as a Blob
// rather than JSON — the status code is the only reliable signal here.
function exportErrorMessage(err: any, t: (typeof COPY)["en"]): string {
  const status = err?.response?.status
  const data = err?.response?.data
  if (typeof data?.detail === "string" && data.detail) return data.detail
  if (status === 401 || status === 403) return t.errForbidden
  if (status === 404) return t.errNotFound
  if (!err?.response) return t.errNetwork
  return t.errFallback
}

const EXPORT_TYPES = [
  { id: "students", labelKey: "students", descriptionKey: "studentsDesc", icon: Users, endpoint: "/students/export-excel" },
  { id: "invoices", labelKey: "invoices", descriptionKey: "invoicesDesc", icon: DollarSign, endpoint: "/invoices/export-excel" },
  { id: "payments", labelKey: "payments", descriptionKey: "paymentsDesc", icon: DollarSign, endpoint: "/payments/export-excel" },
  { id: "exam-results", labelKey: "examResults", descriptionKey: "examResultsDesc", icon: BookOpen, endpoint: "/exam-results/export-excel" },
  { id: "attendance", labelKey: "attendance", descriptionKey: "attendanceDesc", icon: Calendar, endpoint: "/attendance/export" },
] as const

export default function ExportCenterPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [selected, setSelected] = useState<string>("students")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [loading, setLoading] = useState<string | null>(null)

  const exportType = EXPORT_TYPES.find((e: any) => e.id === selected)
  const exportLabel = exportType ? t[exportType.labelKey] : ""
  const needsDate = selected === "attendance"

  const doExport = async () => {
    if (!exportType) return
    setLoading(selected)
    try {
      const params: Record<string, string> = {}
      if (needsDate) {
        if (dateFrom) params.date_from = dateFrom
        if (dateTo) params.date_to = dateTo
      }
      const r = await api.get(exportType.endpoint, { params, responseType: "blob" })
      const url = URL.createObjectURL(new Blob([r.data]))
      const a = document.createElement("a")
      a.href = url
      a.download = `${selected}.xlsx`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err: any) {
      toast({
        title: t.exportFailed.replace("{type}", exportLabel.toLowerCase()),
        description: exportErrorMessage(err, t),
        variant: "destructive",
      })
    } finally {
      setLoading(null)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{t.heading}</h1>
        <p className="text-sm text-muted-foreground">{t.subheading}</p>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {EXPORT_TYPES.map((e: any) => {
          const Icon = e.icon
          return (
            <Card
              key={e.id}
              className={`cursor-pointer transition-all hover:border-primary ${selected === e.id ? "border-primary ring-1 ring-primary" : ""}`}
              onClick={() => setSelected(e.id)}
            >
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Icon className="h-4 w-4" /> {t[e.labelKey as keyof typeof t]}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription>{t[e.descriptionKey as keyof typeof t]}</CardDescription>
              </CardContent>
            </Card>
          )
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5" />
            {t.exportTitle.replace("{type}", exportLabel || t.data)}
          </CardTitle>
          <CardDescription>{t.configure}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {needsDate && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>{t.dateFrom}</Label>
                <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>{t.dateTo}</Label>
                <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
              </div>
            </div>
          )}

          <Button onClick={doExport} disabled={loading !== null} className="gap-2">
            {loading === selected ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            {loading === selected ? t.exporting : t.download.replace("{type}", exportLabel)}
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
