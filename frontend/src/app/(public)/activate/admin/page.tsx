"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useSetup } from "@/services/setup-context"
import { setupService } from "@/services/api"
import { User, Loader2, CheckCircle2, AlertCircle } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    stepLicense: "License",
    stepAdmin: "Admin",
    passwordsMismatch: "Passwords do not match",
    activationFailed: "Activation failed",
    systemActivated: "System Activated!",
    redirecting: "Redirecting to login...",
    setupTitle: "School & Admin Setup",
    setupDesc: "Create your school and admin account",
    schoolName: "School Name",
    schoolNameHint: "e.g. International School",
    schoolCode: "School Code",
    schoolCodeHint: "e.g. INT001",
    schoolLogo: "School Logo URL",
    optional: "(optional)",
    adminAccount: "Admin Account",
    fullName: "Full Name",
    fullNameHint: "Full name",
    email: "Email",
    phone: "Phone",
    password: "Password",
    passwordHint: "Min 8 characters",
    confirmPassword: "Confirm Password",
    confirmPasswordHint: "Re-enter password",
    back: "Back",
    activating: "Activating...",
    complete: "Complete Activation",
  },
  am: {
    stepLicense: "ፈቃድ",
    stepAdmin: "አስተዳዳሪ",
    passwordsMismatch: "የይለፍ ቃላት አይመሳሰሉም",
    activationFailed: "ማንቃት አልተሳካም",
    systemActivated: "ስርዓቱ ተነቅቷል!",
    redirecting: "ወደ መግቢያ በመሄድ ላይ...",
    setupTitle: "የትምህርት ቤት እና አስተዳዳሪ ማዋቀር",
    setupDesc: "ትምህርት ቤትዎን እና የአስተዳዳሪ መለያዎን ይፍጠሩ",
    schoolName: "የትምህርት ቤት ስም",
    schoolNameHint: "ለምሳሌ ኢንተርናሽናል ስኩል",
    schoolCode: "የትምህርት ቤት ኮድ",
    schoolCodeHint: "ለምሳሌ INT001",
    schoolLogo: "የትምህርት ቤት አርማ URL",
    optional: "(አማራጭ)",
    adminAccount: "የአስተዳዳሪ መለያ",
    fullName: "ሙሉ ስም",
    fullNameHint: "ሙሉ ስም",
    email: "ኢሜይል",
    phone: "ስልክ",
    password: "የይለፍ ቃል",
    passwordHint: "ቢያንስ 8 ቁምፊዎች",
    confirmPassword: "የይለፍ ቃል ያረጋግጡ",
    confirmPasswordHint: "የይለፍ ቃሉን እንደገና ያስገቡ",
    back: "ተመለስ",
    activating: "በማንቃት ላይ...",
    complete: "ማንቃት ጨርስ",
  },
  om: {
    stepLicense: "Eeyyama",
    stepAdmin: "Bulchaa",
    passwordsMismatch: "Jechoonni darbii wal hin simne",
    activationFailed: "Sochii eegaluun hin milkoofne",
    systemActivated: "Sirni Sochii Eegale!",
    redirecting: "Gara seenatti deebi'aa jira...",
    setupTitle: "Qindaa'ina Mana Barumsaa fi Bulchaa",
    setupDesc: "Mana barumsaa fi herrega bulchaa kee uumi",
    schoolName: "Maqaa Mana Barumsaa",
    schoolNameHint: "fkn. Mana Barumsaa Idil-addunyaa",
    schoolCode: "Koodii Mana Barumsaa",
    schoolCodeHint: "fkn. INT001",
    schoolLogo: "URL Asxaa Mana Barumsaa",
    optional: "(filannoo)",
    adminAccount: "Herrega Bulchaa",
    fullName: "Maqaa Guutuu",
    fullNameHint: "Maqaa guutuu",
    email: "Imeelii",
    phone: "Bilbila",
    password: "Jecha Darbii",
    passwordHint: "Yoo xiqqaate arfii 8",
    confirmPassword: "Jecha Darbii Mirkaneessi",
    confirmPasswordHint: "Jecha darbii irra deebi'ii galchi",
    back: "Deebi'i",
    activating: "Sochii eegalaa jira...",
    complete: "Sochii Eegaluu Xumuri",
  },
  ti: {
    stepLicense: "ፈቓድ",
    stepAdmin: "ኣስተዳዳሪ",
    passwordsMismatch: "ቃላት መሕለፊ ኣይሰማማዕን",
    activationFailed: "ምንቅስቓስ ኣይተዓወተን",
    systemActivated: "ስርዓቱ ተንቀሳቒሱ!",
    redirecting: "ናብ መእተዊ ይመሓላለፍ ኣሎ...",
    setupTitle: "ምድላው ቤት ትምህርትን ኣስተዳዳሪን",
    setupDesc: "ቤት ትምህርትካን ኣካውንት ኣስተዳዳሪን ፍጠር",
    schoolName: "ስም ቤት ትምህርቲ",
    schoolNameHint: "ንኣብነት፡ ኢንተርናሽናል ስኩል",
    schoolCode: "ኮድ ቤት ትምህርቲ",
    schoolCodeHint: "ንኣብነት፡ INT001",
    schoolLogo: "URL ሎጎ ቤት ትምህርቲ",
    optional: "(ኣማራጺ)",
    adminAccount: "ኣካውንት ኣስተዳዳሪ",
    fullName: "ምሉእ ስም",
    fullNameHint: "ምሉእ ስም",
    email: "ኢመይል",
    phone: "ስልኪ",
    password: "ቃል መሕለፊ",
    passwordHint: "ትንሹ 8 ፊደላት",
    confirmPassword: "ቃል መሕለፊ ኣረጋግጽ",
    confirmPasswordHint: "ቃል መሕለፊ እንደገና ኣእቱ",
    back: "ተመለስ",
    activating: "ኣንቅስቓስ ይግበር ኣሎ...",
    complete: "ምንቅስቓስ ዛዝም",
  },
}

const STEPS = [
  { num: 1, labelKey: "stepLicense" as const },
  { num: 2, labelKey: "stepAdmin" as const },
]

export default function ActivateAdminPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const router = useRouter()
  const { data, update } = useSetup()
  const [confirmPassword, setConfirmPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (data.adminPassword !== confirmPassword) {
      setError(t.passwordsMismatch)
      return
    }
    setLoading(true)
    setError("")
    try {
      const res = await setupService.activateInitialize({
        key: data.mainKey,
        school_name: data.schoolName,
        school_code: data.schoolCode,
        logo_url: data.logoUrl || undefined,
        admin_full_name: data.adminFullName,
        admin_email: data.adminEmail,
        admin_phone: data.adminPhone || null,
        admin_password: data.adminPassword,
      })
      if (res.data.success) {
        setSuccess(true)
        setTimeout(() => router.push("/login"), 2000)
      }
    } catch (err: any) {
      setError(err?.response?.data?.detail || t.activationFailed)
    } finally {
      setLoading(false)
    }
  }

  if (success) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background via-background to-primary/5 p-4">
        <Card className="w-full max-w-md text-center">
          <CardContent className="pt-8 pb-8">
            <CheckCircle2 className="mx-auto h-12 w-12 text-green-600 mb-4" />
            <h2 className="text-xl font-semibold">{t.systemActivated}</h2>
            <p className="text-sm text-muted-foreground mt-2">{t.redirecting}</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-background via-background to-primary/5 p-4">
      <div className="mb-8 flex items-center gap-2">
        {STEPS.map((s, i) => (
          <div key={s.num} className="flex items-center gap-2">
            <div className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-medium ${s.num <= 2 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{s.num}</div>
            <span className={`text-sm ${s.num <= 2 ? "font-semibold" : "text-muted-foreground"}`}>{t[s.labelKey]}</span>
            {i < STEPS.length - 1 && <div className="mx-2 h-px w-8 bg-border" />}
          </div>
        ))}
      </div>

      <Card className="w-full max-w-lg">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-primary/10">
            <User className="h-7 w-7 text-primary" />
          </div>
          <CardTitle className="text-2xl">{t.setupTitle}</CardTitle>
          <p className="text-sm text-muted-foreground mt-1">{t.setupDesc}</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2 sm:col-span-2">
                  <label className="text-sm font-medium" htmlFor="activate-admin-school-name">{t.schoolName}</label>
                  <Input id="activate-admin-school-name" placeholder={t.schoolNameHint} value={data.schoolName} onChange={e => update({ schoolName: e.target.value })} required />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium" htmlFor="activate-admin-school-code">{t.schoolCode}</label>
                  <Input id="activate-admin-school-code" placeholder={t.schoolCodeHint} value={data.schoolCode} onChange={e => update({ schoolCode: e.target.value })} required />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium" htmlFor="activate-admin-school-logo-url-optional">{t.schoolLogo} <span className="text-muted-foreground">{t.optional}</span></label>
                  <Input id="activate-admin-school-logo-url-optional" placeholder="https://school.com/logo.png" value={data.logoUrl} onChange={e => update({ logoUrl: e.target.value })} />
                </div>
              </div>

            <div className="border-t pt-4">
              <p className="text-sm font-semibold mb-3">{t.adminAccount}</p>
              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="activate-admin-full-name">{t.fullName}</label>
                <Input id="activate-admin-full-name" placeholder={t.fullNameHint} value={data.adminFullName} onChange={e => update({ adminFullName: e.target.value })} required />
              </div>
              <div className="grid gap-4 sm:grid-cols-2 mt-2">
                <div className="space-y-2">
                  <label className="text-sm font-medium" htmlFor="activate-admin-email">{t.email}</label>
                  <Input id="activate-admin-email" type="email" placeholder="admin@school.com" value={data.adminEmail} onChange={e => update({ adminEmail: e.target.value })} required />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium" htmlFor="activate-admin-phone">{t.phone}</label>
                  <Input id="activate-admin-phone" type="tel" placeholder="+251..." value={data.adminPhone} onChange={e => update({ adminPhone: e.target.value })} />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 mt-2">
                <div className="space-y-2">
                  <label className="text-sm font-medium" htmlFor="activate-admin-password">{t.password}</label>
                  <Input id="activate-admin-password" type="password" placeholder={t.passwordHint} value={data.adminPassword} onChange={e => update({ adminPassword: e.target.value })} required minLength={8} />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium" htmlFor="activate-admin-confirm-password">{t.confirmPassword}</label>
                  <Input id="activate-admin-confirm-password" type="password" placeholder={t.confirmPasswordHint} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required minLength={8} />
                </div>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0" /> {error}
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <Button type="button" variant="outline" onClick={() => router.push("/activate")} className="flex-1">{t.back}</Button>
              <Button type="submit" className="flex-1 gap-2" disabled={loading}>
                {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> {t.activating}</> : t.complete}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
