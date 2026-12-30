"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PageHeader } from "@/components/ui/page-header"
import { Key, CheckCircle, ArrowLeft, Copy, RefreshCw, Loader2 } from "lucide-react"
import Link from "next/link"
import { useSchoolList, useCreateLicense } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    generateLicense: "Generate License",
    successTitle: "License Generated Successfully",
    licenseKeyFor: "License key for {school}",
    backToLicenses: "Back to Licenses", copyKey: "Copy Key", back: "Back",
    licenseDetails: "License Details", licenseDetailsDesc: "Create a new license key for a school",
    licenseType: "License Type", main: "Main", branch: "Branch",
    school: "School", loadingSchools: "Loading schools...", selectSchool: "Select a school...",
    loading: "Loading...", noSchools: "No schools found",
    validUntil: "Valid Until", notes: "Notes", notesPlaceholder: "Optional notes...",
    generatedKey: "Generated Key", generatedKeyDesc: "This key will be created when you submit",
    regenerate: "Regenerate", copy: "Copy",
    licenseSummary: "License Summary", typeLabel: "Type:", schoolLabel: "School:",
    validUntilLabel: "Valid Until:", notSelected: "Not selected", notSet: "Not set",
    generating: "Generating...", createFailed: "Failed to create license",
  },
  am: {
    generateLicense: "ፈቃድ ፍጠር",
    successTitle: "ፈቃዱ በተሳካ ሁኔታ ተፈጥሯል",
    licenseKeyFor: "የ{school} የፈቃድ ቁልፍ",
    backToLicenses: "ወደ ፈቃዶች ተመለስ", copyKey: "ቁልፉን ቅዳ", back: "ተመለስ",
    licenseDetails: "የፈቃድ ዝርዝሮች", licenseDetailsDesc: "ለትምህርት ቤት አዲስ የፈቃድ ቁልፍ ይፍጠሩ",
    licenseType: "የፈቃድ ዓይነት", main: "ዋና", branch: "ቅርንጫፍ",
    school: "ትምህርት ቤት", loadingSchools: "ትምህርት ቤቶችን በመጫን ላይ...", selectSchool: "ትምህርት ቤት ይምረጡ...",
    loading: "በመጫን ላይ...", noSchools: "ምንም ትምህርት ቤቶች አልተገኙም",
    validUntil: "የሚሰራበት ቀን እስከ", notes: "ማስታወሻዎች", notesPlaceholder: "አማራጭ ማስታወሻዎች...",
    generatedKey: "የተፈጠረ ቁልፍ", generatedKeyDesc: "ይህ ቁልፍ ሲያስረክቡ ይፈጠራል",
    regenerate: "እንደገና ፍጠር", copy: "ቅዳ",
    licenseSummary: "የፈቃድ ማጠቃለያ", typeLabel: "ዓይነት፦", schoolLabel: "ትምህርት ቤት፦",
    validUntilLabel: "የሚሰራበት ቀን እስከ፦", notSelected: "አልተመረጠም", notSet: "አልተዘጋጀም",
    generating: "በመፍጠር ላይ...", createFailed: "ፈቃድ መፍጠር አልተሳካም",
  },
  om: {
    generateLicense: "Eeyyama Uumi",
    successTitle: "Eeyyamni Milkaa'inaan Uumameera",
    licenseKeyFor: "Furtuu eeyyamaa {school}",
    backToLicenses: "Gara Eeyyamootaa Deebi'i", copyKey: "Furtuu Koppii Godhi", back: "Deebi'i",
    licenseDetails: "Bal'ina Eeyyamaa", licenseDetailsDesc: "Mana barumsaadhaaf furtuu eeyyamaa haaraa uumaa",
    licenseType: "Gosa Eeyyamaa", main: "Ijaarsa", branch: "Damee",
    school: "Mana Barumsaa", loadingSchools: "Mana barumsaa fechaa jira...", selectSchool: "Mana barumsaa filadhaa...",
    loading: "Fechaa jira...", noSchools: "Manneen barnootaa hin argamne",
    validUntil: "Hanga Guyyaa", notes: "Yaadannoo", notesPlaceholder: "Yaadannoo filannoo...",
    generatedKey: "Furtuu Uumame", generatedKeyDesc: "Furtuun kun yeroo galchitan uumama",
    regenerate: "Irra deebi'ii Uumi", copy: "Koppii Godhi",
    licenseSummary: "Waliigala Eeyyamaa", typeLabel: "Gosa:", schoolLabel: "Mana Barumsaa:",
    validUntilLabel: "Hanga Guyyaa:", notSelected: "Hin filatne", notSet: "Hin qophaa'ne",
    generating: "Uumaa jira...", createFailed: "Eeyyama uumuu hin dandeenye",
  },
  ti: {
    generateLicense: "ፈቃድ ፍጠር",
    successTitle: "ፈቃድ ብዓወት ተፈጢሩ",
    licenseKeyFor: "ቁልፊ ፈቃድ ን{school}",
    backToLicenses: "ናብ ፈቃዳት ተመለስ", copyKey: "ቁልፊ ቅዳሕ", back: "ተመለስ",
    licenseDetails: "ዝርዝር ፈቃድ", licenseDetailsDesc: "ንቤት ትምህርቲ ሓድሽ ቁልፊ ፈቃድ ፍጠር",
    licenseType: "ዓይነት ፈቃድ", main: "ቀንዲ", branch: "ጨንፈር",
    school: "ቤት ትምህርቲ", loadingSchools: "ኣብያተ ትምህርቲ ይጽዓኑ ኣለዉ...", selectSchool: "ቤት ትምህርቲ ምረጽ...",
    loading: "ይጽዓን ኣሎ...", noSchools: "ኣብያተ ትምህርቲ ኣይተረኽቡን",
    validUntil: "ክሳብ ዝቕንየሉ", notes: "መዘክርታት", notesPlaceholder: "ኣማራጺ መዘክርታት...",
    generatedKey: "ዝተፈጥረ ቁልፊ", generatedKeyDesc: "እዚ ቁልፊ ክስዕል ከለኹም ይፍጠር",
    regenerate: "እንደገና ፍጠር", copy: "ቅዳሕ",
    licenseSummary: "ማጠቃለያ ፈቃድ", typeLabel: "ዓይነት፦", schoolLabel: "ቤት ትምህርቲ፦",
    validUntilLabel: "ክሳብ ዝቕንየሉ፦", notSelected: "ኣይተመረጸን", notSet: "ኣይተቐመጠን",
    generating: "ይፈጥር ኣሎ...", createFailed: "ፈቃድ ምፍጣር ኣይተኻእለን",
  },
}

function generateLicenseKey() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
  const segments = [4, 4, 4, 4]
  return segments.map((len: any) =>
    Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join("")
  ).join("-")
}

export default function NewLicense() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [licenseType, setLicenseType] = useState("Main")
  const [schoolId, setSchoolId] = useState("")
  const [validUntil, setValidUntil] = useState("")
  const [notes, setNotes] = useState("")
  const [licenseKey, setLicenseKey] = useState(generateLicenseKey())
  const [success, setSuccess] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const { data: schoolsData, isLoading: schoolsLoading } = useSchoolList({ limit: 100 } as any)
  const schools = ((schoolsData as any)?.schools ?? schoolsData ?? []) as any[]
  const licenseMutation = useCreateLicense()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      await licenseMutation.mutateAsync({
        key: licenseKey,
        license_type: licenseType,
        school_id: schoolId,
        valid_from: new Date().toISOString().split("T")[0],
        valid_until: validUntil,
        notes: notes || undefined,
      } as any)
      setSuccess(true)
    } catch (err: any) {
      toast({ title: t.createFailed, description: (err as any)?.response?.data?.detail || (err as any)?.message, variant: "destructive" })
    } finally {
      setSubmitting(false)
    }
  }

  if (success) {
    return (
      <div className="space-y-6">
        <PageHeader title={t.generateLicense} />
        <Card>
          <CardContent className="flex flex-col items-center py-12">
            <div className="rounded-full bg-emerald-500/10 p-3 mb-4"><CheckCircle className="h-8 w-8 text-emerald-600 dark:text-emerald-400" aria-hidden="true" /></div>
            <h2 className="text-xl font-bold mb-2">{t.successTitle}</h2>
            <p className="text-muted-foreground mb-2">{t.licenseKeyFor.replace("{school}", schools.find((s: any) => s.id === schoolId)?.name || schoolId)}</p>
            <p className="font-mono text-lg font-bold tracking-wider mb-6">{licenseKey}</p>
            <div className="flex gap-3">
              <Link href="/super-admin/licenses"><Button variant="outline"><ArrowLeft className="h-4 w-4" /> {t.backToLicenses}</Button></Link>
              <Button variant="outline" onClick={() => navigator.clipboard.writeText(licenseKey)}><Copy className="h-4 w-4" /> {t.copyKey}</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/super-admin/licenses"><Button variant="ghost" size="sm"><ArrowLeft className="h-4 w-4" /> {t.back}</Button></Link>
        <h1 className="text-3xl font-bold">{t.generateLicense}</h1>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Key className="h-5 w-5" /> {t.licenseDetails}</CardTitle>
            <CardDescription>{t.licenseDetailsDesc}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label>{t.licenseType} <span className="text-destructive" aria-hidden="true">*</span></Label>
                <div className="flex gap-2">
                  {[
                    { value: "Main", label: t.main },
                    { value: "Branch", label: t.branch },
                  ].map((lt) => (
                    <Button key={lt.value} type="button" variant={licenseType === lt.value ? "default" : "outline"} onClick={() => setLicenseType(lt.value)} className="flex-1">{lt.label}</Button>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="school">{t.school} <span className="text-destructive" aria-hidden="true">*</span></Label>
                <select
                  id="school"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  value={schoolId}
                  onChange={(e) => setSchoolId(e.target.value)}
                  required
                >
                  <option value="">{schoolsLoading ? t.loadingSchools : t.selectSchool}</option>
                  {schoolsLoading ? (
                    <option value="" disabled>{t.loading}</option>
                  ) : schools.length === 0 ? (
                    <option value="" disabled>{t.noSchools}</option>
                  ) : schools.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="validUntil">{t.validUntil} <span className="text-destructive" aria-hidden="true">*</span></Label>
                <Input id="validUntil" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="notes">{t.notes}</Label>
                <textarea
                  id="notes"
                  className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  placeholder={t.notesPlaceholder}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Key className="h-5 w-5" /> {t.generatedKey}</CardTitle>
            <CardDescription>{t.generatedKeyDesc}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg bg-muted p-6 text-center">
              <p className="font-mono text-lg font-bold tracking-[0.2em]">{licenseKey}</p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => setLicenseKey(generateLicenseKey())}>
                <RefreshCw className="h-4 w-4 mr-1" /> {t.regenerate}
              </Button>
              <Button variant="outline" className="flex-1" onClick={() => navigator.clipboard.writeText(licenseKey)}>
                <Copy className="h-4 w-4 mr-1" /> {t.copy}
              </Button>
            </div>
            <div className="rounded-lg border p-3 text-sm space-y-1">
              <p className="font-medium">{t.licenseSummary}</p>
              <p className="text-muted-foreground">{t.typeLabel} <span className="font-medium text-foreground">{licenseType === "Main" ? t.main : t.branch}</span></p>
              <p className="text-muted-foreground">{t.schoolLabel} <span className="font-medium text-foreground">{schools.find((s: any) => s.id === schoolId)?.name || schoolId || t.notSelected}</span></p>
              <p className="text-muted-foreground">{t.validUntilLabel} <span className="font-medium text-foreground">{validUntil || t.notSet}</span></p>
            </div>
            <Button className="w-full" onClick={handleSubmit} disabled={!schoolId || !validUntil || submitting}>
              {submitting ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> {t.generating}</> : <><Key className="h-4 w-4 mr-2" /> {t.generateLicense}</>}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
