"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { PageHeader } from "@/components/ui/page-header"
import { GitBranch, CheckCircle, ArrowLeft, Loader2 } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useSchoolList, useCreateBranch } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    newBranch: "New Branch",
    branchCreated: "Branch Created",
    registered: "{name} ({code}) has been registered",
    viewBranches: "View Branches",
    addAnother: "Add Another",
    description: "Register a new branch under a school",
    back: "Back",
    branchDetails: "Branch Details",
    branchHint: "Fill in the branch information and license key",
    school: "School",
    selectSchool: "Select school",
    branchCode: "Branch Code",
    branchName: "Branch Name",
    phone: "Phone",
    principal: "Principal",
    licenseKey: "Branch License Key",
    address: "Address",
    addressHint: "Street, city, region",
    nameHint: "Main Campus",
    principalHint: "Full name",
    cancel: "Cancel",
    creating: "Creating...",
    createBranch: "Create Branch",
    failedCreate: "Failed to create branch",
  },
  am: {
    newBranch: "አዲስ ቅርንጫፍ",
    branchCreated: "ቅርንጫፍ ተፈጥሯል",
    registered: "{name} ({code}) ተመዝግቧል",
    viewBranches: "ቅርንጫፎችን ይመልከቱ",
    addAnother: "ሌላ ጨምር",
    description: "ከትምህርት ቤት ስር አዲስ ቅርንጫፍ ይመዝገቡ",
    back: "ተመለስ",
    branchDetails: "የቅርንጫፍ ዝርዝሮች",
    branchHint: "የቅርንጫፉን መረጃ እና የፈቃድ ቁልፍ ይሙሉ",
    school: "ትምህርት ቤት",
    selectSchool: "ትምህርት ቤት ይምረጡ",
    branchCode: "የቅርንጫፍ ኮድ",
    branchName: "የቅርንጫፍ ስም",
    phone: "ስልክ",
    principal: "ርዕሰ መምህር",
    licenseKey: "የቅርንጫፍ ፈቃድ ቁልፍ",
    address: "አድራሻ",
    addressHint: "መንገድ፣ ከተማ፣ ክልል",
    nameHint: "ዋና ካምፓስ",
    principalHint: "ሙሉ ስም",
    cancel: "ሰርዝ",
    creating: "በመፍጠር ላይ...",
    createBranch: "ቅርንጫፍ ፍጠር",
    failedCreate: "ቅርንጫፍ መፍጠር አልተሳካም",
  },
  om: {
    newBranch: "Damee Haaraa",
    branchCreated: "Damee Uumameera",
    registered: "{name} ({code}) galmaa'eera",
    viewBranches: "Dameewwan Ilaali",
    addAnother: "Kan Biraa Dabali",
    description: "Mana barumsaa jala damee haaraa galmeessi",
    back: "Deebi'i",
    branchDetails: "Bal'ina Damee",
    branchHint: "Odeeffannoo damee fi furtuu eeyyamaa guuti",
    school: "Mana barumsaa",
    selectSchool: "Mana barumsaa filadhu",
    branchCode: "Koodii Damee",
    branchName: "Maqaa Damee",
    phone: "Bilbila",
    principal: "Rakaa Barreessaa",
    licenseKey: "Furtuu Eeyyama Damee",
    address: "Teessoo",
    addressHint: "Daandii, magaalaa, naannoo",
    nameHint: "Kaampasii Guddaa",
    principalHint: "Maqaa Guutuu",
    cancel: "Haqi",
    creating: "Uumaa jira...",
    createBranch: "Damee Uumi",
    failedCreate: "Damee uumuu hin milkoofne",
  },
  ti: {
    newBranch: "ሓድሽ ጨንፈር",
    branchCreated: "ጨንፈር ተፈጢሩ",
    registered: "{name} ({code}) ተመዝጊቡ",
    viewBranches: "ጨንፈራት ርአ",
    addAnother: "ካልእ ወስኽ",
    description: "ኣብ ትሕቲ ቤት ትምህርቲ ሓድሽ ጨንፈር መዝግብ",
    back: "ተመለስ",
    branchDetails: "ዝርዝር ጨንፈር",
    branchHint: "ሓበሬታ ጨንፈርን ቁልፊ ፈቃድን መልእ",
    school: "ቤት ትምህርቲ",
    selectSchool: "ቤት ትምህርቲ ምረጽ",
    branchCode: "ኮድ ጨንፈር",
    branchName: "ስም ጨንፈር",
    phone: "ተሌፎን",
    principal: "ርእሰ መምህር",
    licenseKey: "ቁልፊ ፈቃድ ጨንፈር",
    address: "ኣድራሻ",
    addressHint: "ጎደና፣ ከተማ፣ ክልል",
    nameHint: "ቀንዲ ካምፓስ",
    principalHint: "ምሉእ ስም",
    cancel: "ሰርዝ",
    creating: "ይፈጥር ኣሎ...",
    createBranch: "ጨንፈር ፍጠር",
    failedCreate: "ጨንፈር ምፍጣር ኣይተኻእለን",
  },
}

export default function NewBranch() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const router = useRouter()
  const { data: schoolsData } = useSchoolList()
  const schools = ((schoolsData as any)?.schools ?? schoolsData ?? []) as { id: string; name: string; code: string }[]
  const [schoolId, setSchoolId] = useState("")
  const [name, setName] = useState("")
  const [code, setCode] = useState("")
  const [address, setAddress] = useState("")
  const [phone, setPhone] = useState("")
  const [principal, setPrincipal] = useState("")
  const [licenseKey, setLicenseKey] = useState("")
  const [success, setSuccess] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const branchMutation = useCreateBranch()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      await branchMutation.mutateAsync({
        name, code,
        address: address || undefined,
        phone: phone || undefined,
        principal: principal || undefined,
        license_key: licenseKey,
        school_id: schoolId || undefined,
      } as any)
      setSuccess(true)
    } catch (err: any) {
      toast({ title: t.failedCreate, description: (err as any)?.response?.data?.detail || (err as any)?.message, variant: "destructive" })
    } finally {
      setSubmitting(false)
    }
  }

  if (success) {
    return (
      <div className="space-y-6">
        <PageHeader title={t.newBranch} />
        <Card>
          <CardContent className="flex flex-col items-center py-12">
            <div className="rounded-full bg-emerald-500/10 p-3 mb-4"><CheckCircle className="h-8 w-8 text-emerald-600 dark:text-emerald-400" aria-hidden="true" /></div>
            <h2 className="text-xl font-bold mb-2">{t.branchCreated}</h2>
            <p className="text-sm text-muted-foreground mb-6">{t.registered.replace("{name}", name).replace("{code}", code)}</p>
            <div className="flex gap-3">
              <Button variant="outline" onClick={() => router.push("/super-admin/branches")}>
                <GitBranch className="h-4 w-4 mr-2" /> {t.viewBranches}
              </Button>
              <Button onClick={() => { setSuccess(false); setName(""); setCode(""); setLicenseKey("") }}>
                <GitBranch className="h-4 w-4 mr-2" /> {t.addAnother}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.newBranch}
        description={t.description}
        actions={
          <Link href="/super-admin/branches">
            <Button variant="outline"><ArrowLeft className="h-4 w-4 mr-2" /> {t.back}</Button>
          </Link>
        }
      />
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><GitBranch className="h-4 w-4" /> {t.branchDetails}</CardTitle>
          <CardDescription>{t.branchHint}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="school">{t.school} *</Label>
                <Select value={schoolId} onValueChange={setSchoolId} required>
                  <SelectTrigger><SelectValue placeholder={t.selectSchool} /></SelectTrigger>
                  <SelectContent>
                    {schools.map((s: any) => (
                      <SelectItem key={s.id} value={s.id}>{s.name} ({s.code})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="code">{t.branchCode} *</Label>
                <Input id="code" value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="BR-001" className="font-mono" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="name">{t.branchName} *</Label>
                <Input id="name" value={name} onChange={e => setName(e.target.value)} placeholder={t.nameHint} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">{t.phone}</Label>
                <Input id="phone" value={phone} onChange={e => setPhone(e.target.value)} placeholder="+251..." />
              </div>
              <div className="space-y-2">
                <Label htmlFor="principal">{t.principal}</Label>
                <Input id="principal" value={principal} onChange={e => setPrincipal(e.target.value)} placeholder={t.principalHint} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="license">{t.licenseKey} *</Label>
                <Input id="license" value={licenseKey} onChange={e => setLicenseKey(e.target.value.toUpperCase())} placeholder="BRN-XXXX-XXXX" className="font-mono" required />
              </div>
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="address">{t.address}</Label>
              <Input id="address" value={address} onChange={e => setAddress(e.target.value)} placeholder={t.addressHint} />
            </div>
            <div className="flex justify-end gap-3 pt-4">
              <Button type="button" variant="outline" onClick={() => router.back()}>{t.cancel}</Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <GitBranch className="h-4 w-4" />}
                {submitting ? t.creating : t.createBranch}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
