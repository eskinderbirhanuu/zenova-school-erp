"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PageHeader } from "@/components/ui/page-header"
import { Building2, CheckCircle, ArrowLeft, Copy, RefreshCw, Loader2 } from "lucide-react"
import Link from "next/link"
import { setupService } from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    failedCreateSchool: "Failed to create school",
    newSchool: "New School",
    createdSuccess: "School Created Successfully",
    registeredWithKey: "{name} has been registered with license key {key}",
    backToSchools: "Back to Schools", viewSchool: "View School", back: "Back",
    schoolDetails: "School Details",
    schoolDetailsDesc: "Register a new school and generate a license key",
    schoolName: "School Name", schoolNamePlaceholder: "e.g. Springfield Elementary",
    schoolCode: "School Code", schoolCodePlaceholder: "e.g. SPR001",
    address: "Address", addressPlaceholder: "Full address",
    phone: "Phone", phonePlaceholder: "Phone number",
    email: "Email", website: "Website", logoUrl: "Logo URL",
    maxBranches: "Max Branches", licenseKey: "License Key",
    regenerate: "Regenerate",
    licenseHint: "This license will be automatically assigned to the school upon creation.",
    cancel: "Cancel", creating: "Creating...", createSchool: "Create School & License",
  },
  am: {
    failedCreateSchool: "ትምህርት ቤት መፍጠር አልተሳካም",
    newSchool: "አዲስ ትምህርት ቤት",
    createdSuccess: "ትምህርት ቤት በተሳካ ሁኔታ ተፈጥሯል",
    registeredWithKey: "{name} በፈቃድ ቁልፍ {key} ተመዝግቧል",
    backToSchools: "ወደ ትምህርት ቤቶች ተመለስ", viewSchool: "ትምህርት ቤቱን ይመልከቱ", back: "ተመለስ",
    schoolDetails: "የትምህርት ቤት ዝርዝሮች",
    schoolDetailsDesc: "አዲስ ትምህርት ቤት ይመዝገቡ እና የፈቃድ ቁልፍ ይፍጠሩ",
    schoolName: "የትምህርት ቤት ስም", schoolNamePlaceholder: "ለምሳሌ፦ ስፕሪንግፊልድ አንደኛ ደረጃ",
    schoolCode: "የትምህርት ቤት ኮድ", schoolCodePlaceholder: "ለምሳሌ፦ SPR001",
    address: "አድራሻ", addressPlaceholder: "ሙሉ አድራሻ",
    phone: "ስልክ", phonePlaceholder: "የስልክ ቁጥር",
    email: "ኢሜይል", website: "ድረ-ገጽ", logoUrl: "የአርማ URL",
    maxBranches: "ከፍተኛ ቅርንጫፎች", licenseKey: "የፈቃድ ቁልፍ",
    regenerate: "እንደገና ፍጠር",
    licenseHint: "ይህ ፈቃድ በተፈጠረ ጊዜ በራስ-ሰር ለትምህርት ቤቱ ይመደባል።",
    cancel: "ሰርዝ", creating: "በመፍጠር ላይ...", createSchool: "ትምህርት ቤት እና ፈቃድ ፍጠር",
  },
  om: {
    failedCreateSchool: "Mana barumsaa uumuun hin milkoofne",
    newSchool: "Mana Barumsaa Haaraa",
    createdSuccess: "Mana Barumsaa Milkiidhaan Uumameera",
    registeredWithKey: "{name} furtuu eeyyamaa {key} waliin galmaa'eera",
    backToSchools: "Gara Manneen Barumsaa Deebi'i", viewSchool: "Mana Barumsaa Ilaali", back: "Deebi'i",
    schoolDetails: "Bal'ina Mana Barumsaa",
    schoolDetailsDesc: "Mana barumsaa haaraa galmeessiitii furtuu eeyyamaa uumi",
    schoolName: "Maqaa Mana Barumsaa", schoolNamePlaceholder: "fkn. Springfield Elementary",
    schoolCode: "Koodii Mana Barumsaa", schoolCodePlaceholder: "fkn. SPR001",
    address: "Teessoo", addressPlaceholder: "Teessoo guutuu",
    phone: "Bilbila", phonePlaceholder: "Lakkoofsa bilbilaa",
    email: "Imeelii", website: "Weebsaayitii", logoUrl: "URL Asxaa",
    maxBranches: "Damee Olaanaa", licenseKey: "Furtuu Eeyyamaa",
    regenerate: "Irra Deebi'ii Uumi",
    licenseHint: "Eeyyamni kun yeroo uumamu ofumaan mana barumsaa kanaaf kennama.",
    cancel: "Haqi", creating: "Uumaa jira...", createSchool: "Mana Barumsaa & Eeyyama Uumi",
  },
  ti: {
    failedCreateSchool: "ቤት ትምህርቲ ምፍጣር ኣይተሳነየን",
    newSchool: "ሓድሽ ቤት ትምህርቲ",
    createdSuccess: "ቤት ትምህርቲ ብዓወት ተፈጥሩ",
    registeredWithKey: "{name} ብፍቓድ ቁልፊ {key} ተመዝጊቡ",
    backToSchools: "ንኣብያተ ትምህርቲ ተመለስ", viewSchool: "ቤት ትምህርቲ ርአ", back: "ተመለስ",
    schoolDetails: "ዝርዝር ቤት ትምህርቲ",
    schoolDetailsDesc: "ሓድሽ ቤት ትምህርቲ መዝግብ እሞ ፍቓድ ቁልፊ ፍጠር",
    schoolName: "ስም ቤት ትምህርቲ", schoolNamePlaceholder: "ንኣብነት: Springfield Elementary",
    schoolCode: "ኮድ ቤት ትምህርቲ", schoolCodePlaceholder: "ንኣብነት: SPR001",
    address: "ኣድራሻ", addressPlaceholder: "ምሉእ ኣድራሻ",
    phone: "ስልኪ", phonePlaceholder: "ቁጽሪ ስልኪ",
    email: "ኢመይል", website: "ወብሳይት", logoUrl: "URL ሎጎ",
    maxBranches: "ዝለዓለ ጨናፍር", licenseKey: "ፍቓድ ቁልፊ",
    regenerate: "እንደገና ፍጠር",
    licenseHint: "እዚ ፍቓድ ምስተፈጥረ ብዘይ ጣጕራ ኣብቲ ቤት ትምህርቲ ክምደብ እዩ።",
    cancel: "ሰርዝ", creating: "ይፈጥር ኣሎ...", createSchool: "ቤት ትምህርቲን ፍቓድን ፍጠር",
  },
}

function generateLicenseKey() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
  const segments = [4, 4, 4, 4]
  return segments.map((len: any) =>
    Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join("")
  ).join("-")
}

export default function NewSchool() {
  const [name, setName] = useState("")
  const [code, setCode] = useState("")
  const [address, setAddress] = useState("")
  const [phone, setPhone] = useState("")
  const [email, setEmail] = useState("")
  const [website, setWebsite] = useState("")
  const [logoUrl, setLogoUrl] = useState("")
  const [licenseKey, setLicenseKey] = useState(generateLicenseKey())
  const [maxBranches, setMaxBranches] = useState("5")
  const [success, setSuccess] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [lang] = useLang()
  const t = pick(COPY, lang)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      await setupService.createSchool({
        name, code, address: address || undefined, phone: phone || undefined,
        email: email || undefined, website: website || undefined,
        logo_url: logoUrl || undefined,
        max_branches: parseInt(maxBranches) || 5,
        license_key: licenseKey,
      })
      setSuccess(true)
    } catch (err: any) {
      toast({ title: t.failedCreateSchool, description: err.response?.data?.detail || err.message, variant: "destructive" })
    } finally {
      setSubmitting(false)
    }
  }

  if (success) {
    return (
      <div className="space-y-6">
        <PageHeader title={t.newSchool} />
        <Card>
          <CardContent className="flex flex-col items-center py-12">
            <div className="rounded-full bg-emerald-500/10 p-3 mb-4"><CheckCircle className="h-8 w-8 text-emerald-600 dark:text-emerald-400" aria-hidden="true" /></div>
            <h2 className="text-xl font-bold mb-2">{t.createdSuccess}</h2>
            <p className="text-muted-foreground mb-6 text-center max-w-md">{t.registeredWithKey.replace("{name}", name).replace("{key}", licenseKey)}</p>
            <div className="flex gap-3">
              <Link href="/super-admin/schools"><Button variant="outline"><ArrowLeft className="h-4 w-4" /> {t.backToSchools}</Button></Link>
              <Link href="/super-admin/schools"><Button>{t.viewSchool}</Button></Link>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/super-admin/schools"><Button variant="ghost" size="sm"><ArrowLeft className="h-4 w-4" /> {t.back}</Button></Link>
        <h1 className="text-3xl font-bold">{t.newSchool}</h1>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Building2 className="h-5 w-5" /> {t.schoolDetails}</CardTitle>
          <CardDescription>{t.schoolDetailsDesc}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name">{t.schoolName} <span className="text-destructive" aria-hidden="true">*</span></Label>
                <Input id="name" placeholder={t.schoolNamePlaceholder} value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="code">{t.schoolCode} <span className="text-destructive" aria-hidden="true">*</span></Label>
                <Input id="code" placeholder={t.schoolCodePlaceholder} value={code} onChange={(e) => setCode(e.target.value)} required />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="address">{t.address}</Label>
                <Input id="address" placeholder={t.addressPlaceholder} value={address} onChange={(e) => setAddress(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">{t.phone}</Label>
                <Input id="phone" placeholder={t.phonePlaceholder} value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">{t.email}</Label>
                <Input id="email" type="email" placeholder="admin@school.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="website">{t.website}</Label>
                <Input id="website" placeholder="https://school.com" value={website} onChange={(e) => setWebsite(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="logoUrl">{t.logoUrl}</Label>
                <Input id="logoUrl" placeholder="https://school.com/logo.png" value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="maxBranches">{t.maxBranches}</Label>
                <Input id="maxBranches" type="number" min="1" value={maxBranches} onChange={(e) => setMaxBranches(e.target.value)} />
              </div>
            </div>
            <div className="rounded-lg border p-4 space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-base font-medium">{t.licenseKey}</Label>
                <Button type="button" variant="outline" size="sm" onClick={() => setLicenseKey(generateLicenseKey())}>
                  <RefreshCw className="h-3.5 w-3.5 mr-1" /> {t.regenerate}
                </Button>
              </div>
              <div className="flex gap-2">
                <Input value={licenseKey} readOnly className="font-mono text-sm tracking-wider bg-muted" />
                <Button type="button" variant="outline" size="icon" onClick={() => navigator.clipboard.writeText(licenseKey)}>
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">{t.licenseHint}</p>
            </div>
            <div className="flex gap-3 justify-end">
              <Link href="/super-admin/schools"><Button type="button" variant="outline">{t.cancel}</Button></Link>
              <Button type="submit" disabled={!name || !code || submitting}>
                {submitting ? <><Loader2 className="h-4 w-4 animate-spin" /> {t.creating}</> : <><Building2 className="h-4 w-4" /> {t.createSchool}</>}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
