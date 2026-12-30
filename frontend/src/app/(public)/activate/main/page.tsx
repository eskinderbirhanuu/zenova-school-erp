"use client"

import { Suspense, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { setupService } from "@/services/api"
import { CheckCircle2, Loader2, Key, ArrowLeft, Building2, User, Copy } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    stepLicense: "License", stepSchool: "School", stepCredentials: "Credentials",
    enterKey: "Enter Main License Key", keyProvidedBy: "Provided by ZENOVA Super Admin",
    licenseKey: "License Key", validateContinue: "Validate & Continue",
    invalidKey: "Invalid or non-MAIN license key",
    validationFailed: "Validation failed. Check the license key.",
    activationFailed: "Activation failed",
    activationFailedCheck: "Activation failed. Check your inputs.",
    schoolInfo: "School Information",
    schoolInfoHint: "Set up your school and admin account",
    schoolName: "School Name", schoolCode: "School Code",
    logoUrl: "School Logo URL", optional: "(optional)",
    adminAccount: "Admin Account",
    adminFullNameAria: "Administrator full name",
    adminEmailAria: "Administrator email address",
    adminPhoneAria: "Administrator phone number",
    adminPasswordAria: "Administrator password",
    adminFullName: "Admin Full Name", adminEmail: "Admin Email",
    adminPhone: "Admin Phone", adminPassword: "Admin Password",
    activateSystem: "Activate System",
    activated: "School Activated!",
    saveCredentials: "Save these credentials. Admin will use Employee ID to login.",
    adminEmployeeId: "Admin Employee ID",
    copied: "Copied!",
    loginNote: "Admin can log in at /login using their Employee ID and chosen password.",
    goToLogin: "Go to Login", back: "Back",
  },
  am: {
    stepLicense: "ፈቃድ", stepSchool: "ትምህርት ቤት", stepCredentials: "መለያዎች",
    enterKey: "ዋና የፈቃድ ቁልፍ ያስገቡ", keyProvidedBy: "በZENOVA ሱፐር አድሚን የቀረበ",
    licenseKey: "የፈቃድ ቁልፍ", validateContinue: "አረጋግጥ እና ቀጥል",
    invalidKey: "ልክ ያልሆነ ወይም ዋና ያልሆነ የፈቃድ ቁልፍ",
    validationFailed: "ማረጋገጥ አልተሳካም። የፈቃድ ቁልፉን ያረጋግጡ።",
    activationFailed: "ማግበር አልተሳካም",
    activationFailedCheck: "ማግበር አልተሳካም። ግብዓቶችዎን ያረጋግጡ።",
    schoolInfo: "የትምህርት ቤት መረጃ",
    schoolInfoHint: "ትምህርት ቤትዎን እና የአድሚን መለያ ያዘጋጁ",
    schoolName: "የትምህርት ቤት ስም", schoolCode: "የትምህርት ቤት ኮድ",
    logoUrl: "የትምህርት ቤት አርማ URL", optional: "(አማራጭ)",
    adminAccount: "የአድሚን መለያ",
    adminFullNameAria: "የአስተዳዳሪ ሙሉ ስም",
    adminEmailAria: "የአስተዳዳሪ ኢሜይል አድራሻ",
    adminPhoneAria: "የአስተዳዳሪ ስልክ ቁጥር",
    adminPasswordAria: "የአስተዳዳሪ የይለፍ ቃል",
    adminFullName: "የአድሚን ሙሉ ስም", adminEmail: "የአድሚን ኢሜይል",
    adminPhone: "የአድሚን ስልክ", adminPassword: "የአድሚን የይለፍ ቃል",
    activateSystem: "ስርዓቱን አግብር",
    activated: "ትምህርት ቤቱ ተግብሯል!",
    saveCredentials: "እነዚህን መለያዎች ያስቀምጡ። አድሚን ለመግባት የሰራተኛ መታወቂያ ይጠቀማል።",
    adminEmployeeId: "የአድሚን የሰራተኛ መታወቂያ",
    copied: "ተቀድቷል!",
    loginNote: "አድሚን በሰራተኛ መታወቂያው እና በመረጠው የይለፍ ቃል በ /login መግባት ይችላል።",
    goToLogin: "ወደ መግቢያ ሂድ", back: "ተመለስ",
  },
  om: {
    stepLicense: "Eeyyama", stepSchool: "Mana Barumsaa", stepCredentials: "Mallattoo",
    enterKey: "Furtuu Eeyyamaa Guddaa Galchi", keyProvidedBy: "ZENOVA Super Admin dhaan kennames",
    licenseKey: "Furtuu Eeyyamaa", validateContinue: "Mirkaneessi & Itti fufi",
    invalidKey: "Furtuu eeyyamaa sirrii hin taane yookaan guddaa hin taane",
    validationFailed: "Mirkaneessuun hin milkoofne. Furtuu eeyyamaa ilaali.",
    activationFailed: "Tajaa'alli hin milkoofne",
    activationFailedCheck: "Tajaa'alli hin milkoofne. Galchakee ilaali.",
    schoolInfo: "Odeeffannoo Mana Barumsaa",
    schoolInfoHint: "Mana barumsaa fi herrega admin keessan qindeessaa",
    schoolName: "Maqaa Mana Barumsaa", schoolCode: "Koodii Mana Barumsaa",
    logoUrl: "URL Asxaa Mana Barumsaa", optional: "(dirqamaa miti)",
    adminAccount: "Herrega Admin",
    adminFullNameAria: "Maqaa guutuu bulchaa",
    adminEmailAria: "Teessoo imeelii bulchaa",
    adminPhoneAria: "Lakkoofsa bilbila bulchaa",
    adminPasswordAria: "Jecha darbii bulchaa",
    adminFullName: "Maqaa Guutuu Admin", adminEmail: "Imeelii Admin",
    adminPhone: "Bilbila Admin", adminPassword: "Jecha Darbii Admin",
    activateSystem: "Sirna Tajaa'ali",
    activated: "Mana Barumsaa Tajaa'aleera!",
    saveCredentials: "Mallattoowwan kana olkaa'aa. Admin seenuuf Employee ID fayyadama.",
    adminEmployeeId: "Employee ID Admin",
    copied: "Waraabameera!",
    loginNote: "Admin Employee ID fi jecha darbii filateen /login irratti seenuu danda'a.",
    goToLogin: "Gara Seenaa", back: "Deebi'i",
  },
  ti: {
    stepLicense: "ፈቓድ", stepSchool: "ቤት ትምህርቲ", stepCredentials: "ምልክታት መእተዊ",
    enterKey: "ቁልፊ ዋና ፈቓድ ኣእቱ", keyProvidedBy: "ብ ZENOVA ሱፐር ኣድሚን ዝቀረበ",
    licenseKey: "ቁልፊ ፈቓድ", validateContinue: "ኣረጋግጽ እሞ ቀጽል",
    invalidKey: "ዘይግቡእ ወይ ናይ ዋና ዘይኮነ ቁልፊ ፈቓድ",
    validationFailed: "ምርግጋጽ ኣይተዓወተን። ቁልፊ ፈቓድ ኣረጋግጽ።",
    activationFailed: "ምንቅስቓስ ኣይተዓወተን",
    activationFailedCheck: "ምንቅስቓስ ኣይተዓወተን። ኣእታዊትካ ኣረጋግጽ።",
    schoolInfo: "ሓበሬታ ቤት ትምህርቲ",
    schoolInfoHint: "ቤት ትምህርትካን ኣካውንት ኣስተዳዳሪን ኣዳሉ",
    schoolName: "ስም ቤት ትምህርቲ", schoolCode: "ኮድ ቤት ትምህርቲ",
    logoUrl: "URL ሎጎ ቤት ትምህርቲ", optional: "(ኣማራጺ)",
    adminAccount: "ኣካውንት ኣስተዳዳሪ",
    adminFullNameAria: "ምሉእ ስም ኣስተዳዳሪ",
    adminEmailAria: "ኣድራሻ ኢመይል ኣስተዳዳሪ",
    adminPhoneAria: "ቁጽሪ ስልኪ ኣስተዳዳሪ",
    adminPasswordAria: "ቃል መሕለፊ ኣስተዳዳሪ",
    adminFullName: "ምሉእ ስም ኣስተዳዳሪ", adminEmail: "ኢመይል ኣስተዳዳሪ",
    adminPhone: "ስልኪ ኣስተዳዳሪ", adminPassword: "ቃል መሕለፊ ኣስተዳዳሪ",
    activateSystem: "ስርዓቱ ኣንቕስቕ",
    activated: "ቤት ትምህርቲ ተንቀሳቒሱ!",
    saveCredentials: "እዞም ምልክታት መእተዊ ዓቅቦም። ኣስተዳዳሪ ንምእታው መለለዪ ሰራሕተኛ ክጥቀም እዩ።",
    adminEmployeeId: "መለለዪ ሰራሕተኛ ኣስተዳዳሪ",
    copied: "ተቐዲሑ!",
    loginNote: "ኣስተዳዳሪ ብመለለዪ ሰራሕተኛኡን ብዝመረጾ ቃል መሕለፍን ኣብ /login ክኣቱ ይኽእል።",
    goToLogin: "ናብ መእተዊ ኺድ", back: "ተመለስ",
  },
}

export default function ActivateMainPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><Loader2 className="h-8 w-8 animate-spin" /></div>}>
      <ActivateMainContent />
    </Suspense>
  )
}

function ActivateMainContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const preValidatedKey = searchParams.get("key") || ""
  const preSchoolId = searchParams.get("schoolId") || ""

  const [step, setStep] = useState<"license" | "school" | "result">(
    preValidatedKey ? "school" : "license"
  )
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const [key, setKey] = useState(preValidatedKey)
  const [schoolName, setSchoolName] = useState("")
  const [schoolCode, setSchoolCode] = useState(preSchoolId)
  const [logoUrl, setLogoUrl] = useState("")
  const [adminName, setAdminName] = useState("")
  const [adminEmail, setAdminEmail] = useState("")
  const [adminPhone, setAdminPhone] = useState("")
  const [adminPassword, setAdminPassword] = useState("")

  const [result, setResult] = useState<{
    school_id?: string; admin_id?: string;
    admin_email?: string; admin_employee_id?: string;
  } | null>(null)
  const [copied, setCopied] = useState("")

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text)
    setCopied(label)
    setTimeout(() => setCopied(""), 2000)
  }

  const handleValidateLicense = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")
    try {
      const res = await setupService.validateLicenseType(key)
      const vld = res.data as any
      if (vld.valid && vld.is_main) {
        setStep("school")
      } else {
        setError(vld.message || t.invalidKey)
      }
    } catch {
      setError(t.validationFailed)
    } finally { setLoading(false) }
  }

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")
    try {
      const res = await setupService.initializeMain({
        key, school_name: schoolName, school_code: schoolCode,
        logo_url: logoUrl || undefined,
        admin_full_name: adminName, admin_email: adminEmail,
        admin_phone: adminPhone, admin_password: adminPassword,
      } as any)
      const rd = res.data as any
      if (rd.success) {
        setResult(rd)
        setStep("result")
      } else {
        setError(rd.message || t.activationFailed)
      }
    } catch {
      setError(t.activationFailedCheck)
    } finally { setLoading(false) }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-background via-background to-primary/5 p-4">
      <div className="mb-8 flex items-center gap-2">
        <div className={`flex items-center gap-2 ${step === "license" ? "opacity-100" : "opacity-50"}`}>
          <div className="flex h-8 w-8 items-center justify-center rounded-full text-sm font-medium bg-primary text-primary-foreground">1</div>
          <span className="text-sm font-semibold">{t.stepLicense}</span>
        </div>
        <div className="mx-2 h-px w-8 bg-border" />
        <div className={`flex items-center gap-2 ${step === "school" ? "opacity-100" : step === "result" ? "opacity-100" : "opacity-50"}`}>
          <div className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-medium ${step === "school" || step === "result" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>2</div>
          <span className={`text-sm ${step === "school" || step === "result" ? "font-semibold" : "text-muted-foreground"}`}>{t.stepSchool}</span>
        </div>
        <div className="mx-2 h-px w-8 bg-border" />
        <div className={`flex items-center gap-2 ${step === "result" ? "opacity-100" : "opacity-50"}`}>
          <div className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-medium ${step === "result" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>3</div>
          <span className={`text-sm ${step === "result" ? "font-semibold" : "text-muted-foreground"}`}>{t.stepCredentials}</span>
        </div>
      </div>

      <Card className="w-full max-w-lg">
        <CardContent className="p-6">
          {step === "license" ? (
            <>
              <div className="text-center mb-6">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-primary/10">
                  <Key className="h-7 w-7 text-primary" />
                </div>
                <h2 className="text-xl font-semibold">{t.enterKey}</h2>
                <p className="text-sm text-muted-foreground mt-1">{t.keyProvidedBy}</p>
              </div>
              <form onSubmit={handleValidateLicense} className="space-y-4">
                <div>
                  <label className="text-sm font-medium" htmlFor="activate-main-license-key">{t.licenseKey}</label>
                  <Input id="activate-main-license-key"
                    placeholder="ZNV-XXXX-XXXX-XXXX-XXXX"
                    value={key}
                    onChange={e => setKey(e.target.value.toUpperCase())}
                    required
                    className="text-center font-mono tracking-widest mt-1.5"
                  />
                </div>
                <Button type="submit" className="w-full gap-2" size="lg" disabled={loading}>
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : t.validateContinue}
                </Button>
                {error && <p className="text-sm text-red-500 text-center">{error}</p>}
              </form>
            </>
          ) : step === "school" ? (
            <>
              <div className="text-center mb-6">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-primary/10">
                  <Building2 className="h-7 w-7 text-primary" />
                </div>
                <h2 className="text-xl font-semibold">{t.schoolInfo}</h2>
                <p className="text-sm text-muted-foreground mt-1">{t.schoolInfoHint}</p>
              </div>
              <form onSubmit={handleActivate} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium" htmlFor="activate-main-school-name">{t.schoolName}</label>
                    <Input id="activate-main-school-name" value={schoolName} onChange={e => setSchoolName(e.target.value)} required className="mt-1" placeholder="Zenova Academy" />
                  </div>
                  <div>
                    <label className="text-sm font-medium" htmlFor="activate-main-school-code">{t.schoolCode}</label>
                    <Input id="activate-main-school-code" value={schoolCode} onChange={e => setSchoolCode(e.target.value.toUpperCase())} required className="mt-1 font-mono" placeholder="ZNV001" />
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium" htmlFor="activate-main-school-logo-url-optional">{t.logoUrl} <span className="text-muted-foreground">{t.optional}</span></label>
                  <Input id="activate-main-school-logo-url-optional" value={logoUrl} onChange={e => setLogoUrl(e.target.value)} className="mt-1" placeholder="https://school.com/logo.png" />
                </div>
                <div className="border-t pt-4 mt-4">
                  <h3 className="text-sm font-semibold mb-3 flex items-center gap-2"><User className="h-4 w-4" /> {t.adminAccount}</h3>
                  <div className="space-y-3">
                    <Input id="activate-admin-name" aria-label={t.adminFullNameAria} value={adminName} onChange={e => setAdminName(e.target.value)} required placeholder={t.adminFullName} />
                    <div className="grid grid-cols-2 gap-3">
                      <Input id="activate-admin-email" aria-label={t.adminEmailAria} type="email" value={adminEmail} onChange={e => setAdminEmail(e.target.value)} required placeholder={t.adminEmail} />
                      <Input id="activate-admin-phone" aria-label={t.adminPhoneAria} value={adminPhone} onChange={e => setAdminPhone(e.target.value)} placeholder={t.adminPhone} />
                    </div>
                    <Input id="activate-admin-password" aria-label={t.adminPasswordAria} type="password" value={adminPassword} onChange={e => setAdminPassword(e.target.value)} required placeholder={t.adminPassword} minLength={8} />
                  </div>
                </div>
                <Button type="submit" className="w-full gap-2" size="lg" disabled={loading}>
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : t.activateSystem}
                </Button>
                {error && <p className="text-sm text-red-500 text-center">{error}</p>}
              </form>
            </>
          ) : (
            <>
              <div className="text-center mb-6">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-green-500/10">
                  <CheckCircle2 className="h-7 w-7 text-green-500" />
                </div>
                <h2 className="text-xl font-semibold">{t.activated}</h2>
                <p className="text-sm text-muted-foreground mt-1">{t.saveCredentials}</p>
              </div>

              <div className="space-y-3">
                {[
                  { label: t.schoolCode, value: schoolCode },
                  { label: t.adminEmployeeId, value: result?.admin_employee_id },
                  { label: t.adminEmail, value: result?.admin_email },
                ].map(item => item.value ? (
                  <div key={item.label} className="rounded-lg border p-3">
                    <div className="text-xs text-muted-foreground mb-1">{item.label}</div>
                    <div className="flex items-center justify-between">
                      <code className="text-sm font-mono font-medium">{item.value}</code>
                      <button onClick={() => handleCopy(item.value!, item.label)} className="p-1 hover:bg-muted rounded">
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {copied === item.label && <span className="text-xs text-green-500 mt-1">{t.copied}</span>}
                  </div>
                ) : null)}

                <p className="text-xs text-muted-foreground text-center mt-4">
                  {t.loginNote}
                </p>

                <Button className="w-full mt-2" onClick={() => router.push("/login")}>
                  {t.goToLogin}
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <button onClick={() => {
        if (step === "result") { router.push("/login") }
        else if (step === "school") { setStep(preValidatedKey ? "school" : "license") }
        else { router.push("/") }
      }} className="mt-4 text-sm text-muted-foreground hover:text-foreground flex items-center gap-1">
        <ArrowLeft className="h-3.5 w-3.5" /> {step === "result" ? t.goToLogin : t.back}
      </button>
    </div>
  )
}
