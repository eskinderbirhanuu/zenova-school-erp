"use client"

import { Suspense, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ImageUpload } from "@/components/ui/image-upload"
import { setupService } from "@/services/api"
import { CheckCircle2, Loader2, Key, ArrowLeft, Building2, User, Copy, Globe, Share2 } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    stepLicense: "License", stepSchool: "School", stepCredentials: "Credentials",
    mainActivation: "Main School Activation", licenseHint: "Enter your MAIN license key to start",
    licenseKey: "Main License Key", validate: "Validate License", validating: "Validating...",
    invalidKey: "This is not a valid MAIN license key",
    validationFailed: "License validation failed. Check the key and try again.",
    schoolInfo: "School & Branding", schoolInfoHint: "Logo and school name are mandatory — they replace the ZENOVA branding immediately.",
    schoolName: "School Name", schoolCode: "School ID / Code",
    logo: "School Logo", logoRequired: "Logo is mandatory", logoUpload: "Upload file", logoUrlTab: "From URL",
    logoUrl: "Logo image URL", website: "Website",
    social: "Social Media Links", telegram: "Telegram", instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", youtube: "YouTube",
    about: "About the School", aboutHint: "Short description of the school",
    adminAccount: "Administrator (Owner)", adminHint: "The admin becomes the school owner",
    adminFullName: "Admin Full Name", adminEmail: "Admin Email", adminPhone: "Admin Phone",
    adminNationalId: "Admin National ID", adminPhoto: "Admin Photo",
    adminNationalIdPhoto: "Admin National ID Photo", adminNationalIdPhotoHint: "Stored securely (locked, never public)",
    adminPassword: "Admin Password", adminPasswordHint: "At least 12 characters with uppercase, lowercase, digit and special character",
    activate: "Activate School", activating: "Activating...",
    activationFailed: "Activation failed", activationFailedCheck: "Activation failed. Check the fields and try again.",
    missing: "Missing required fields", missingHint: "School name, logo, admin name, email, national ID, national ID photo and a strong password are required",
    schoolActivated: "School Activated", goToLogin: "Go to Login", back: "Back", copied: "Copied",
    schoolId: "School ID", adminEmailLabel: "Admin Email", adminEmployeeId: "Admin Employee ID",
    brandingNote: "The school name and logo now replace ZENOVA on the login page and the app.",
  },
  am: {
    stepLicense: "ፈቃድ", stepSchool: "ትምህርት ቤት", stepCredentials: "መግቢያ",
    mainActivation: "የዋና ትምህርት ቤት ማግበር", licenseHint: "ለመጀመር የዋና (MAIN) ፈቃድ ቁልፍዎን ያስገቡ",
    licenseKey: "የዋና ፈቃድ ቁልፍ", validate: "ፈቃድ አረጋግጥ", validating: "በማረጋገጥ ላይ...",
    invalidKey: "ይህ ትክክለኛ የዋና (MAIN) ፈቃድ ቁልፍ አይደለም",
    validationFailed: "የፈቃድ ማረጋገጫ አልተሳካም። ቁልፉን አረጋግጠው እንደገና ይሞክሩ።",
    schoolInfo: "ትምህርት ቤትና ብራንዲንግ", schoolInfoHint: "ሎጎና የትምህርት ቤቱ ስም ግዴታ ናቸው — የZENOVA ብራንዲንግ ወዲያውኑ ይቀየራል።",
    schoolName: "የትምህርት ቤት ስም", schoolCode: "የትምህርት ቤት መለያ / ኮድ",
    logo: "የትምህርት ቤት ሎጎ", logoRequired: "ሎጎ ግዴታ ነው", logoUpload: "ከፋይል ጫን", logoUrlTab: "ከURL ሊንክ",
    logoUrl: "የሎጎ ምስል URL", website: "ዌብሳይት",
    social: "የሶሻል ሚዲያ ሊንኮች", telegram: "ቴሌግራም", instagram: "ኢንስታግራም", facebook: "ፌስቡክ", tiktok: "ቲክቶክ", youtube: "ዩቲውብ",
    about: "ስለ ትምህርት ቤቱ", aboutHint: "አጭር መግለጫ ስለ ትምህርት ቤቱ",
    adminAccount: "አድሚን (ባለቤት)", adminHint: "አድሚኑ የትምህርት ቤቱ ባለቤት ይሆናል",
    adminFullName: "የአድሚን ሙሉ ስም", adminEmail: "የአድሚን ኢሜይል", adminPhone: "የአድሚን ስልክ",
    adminNationalId: "የአድሚን ናሽናል አይዲ", adminPhoto: "የአድሚን ፎቶ",
    adminNationalIdPhoto: "የአድሚን ናሽናል አይዲ ፎቶ", adminNationalIdPhotoHint: "በደህንነት ተቆልፎ ይቀመጣል (ለህዝብ አይገለጥም)",
    adminPassword: "የአድሚን የይለፍ ቃል", adminPasswordHint: "ቢያንስ 12 ቁምፊ፣ ትልቅና ትንሽ ፊደል፣ ቁጥር እና ልዩ ምልክት ያካትቱ",
    activate: "ትምህርት ቤቱን አግብር", activating: "በማግበር ላይ...",
    activationFailed: "ማግበር አልተሳካም", activationFailedCheck: "ማግበር አልተሳካም። መስኮቹን አረጋግጠው እንደገና ይሞክሩ።",
    missing: "አስፈላጊ መስኮች ጎድለዋል", missingHint: "የትምህርት ቤት ስም፣ ሎጎ፣ የአድሚን ስም፣ ኢሜይል፣ ናሽናል አይዲ፣ የአይዲ ፎቶ እና ጠንካራ የይለፍ ቃል ያስፈልጋሉ",
    schoolActivated: "ትምህርት ቤቱ ተግብቷል", goToLogin: "ወደ መግቢያ", back: "ተመለስ", copied: "ተቀድቷል",
    schoolId: "የትምህርት ቤት መለያ", adminEmailLabel: "የአድሚን ኢሜይል", adminEmployeeId: "የአድሚን ሰራተኛ መለያ",
    brandingNote: "የትምህርት ቤቱ ስምና ሎጎ አሁን በመግቢያ ገጹና በመተግበሪያው ላይ ZENOVAን ይተካሉ።",
  },
}

function ActivateMainContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [lang] = useLang()
  const t = pick(COPY, lang) as typeof COPY.en

  const preValidatedKey = searchParams.get("key") || ""
  const preSchoolId = searchParams.get("schoolId") || ""

  const [step, setStep] = useState<"license" | "school" | "result">(preValidatedKey ? "school" : "license")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const [key, setKey] = useState(preValidatedKey)
  const [schoolName, setSchoolName] = useState("")
  const [schoolCode, setSchoolCode] = useState(preSchoolId)
  const [logoUrl, setLogoUrl] = useState("")
  const [logoMode, setLogoMode] = useState<"upload" | "url">("upload")
  const [website, setWebsite] = useState("")
  const [telegram, setTelegram] = useState("")
  const [instagram, setInstagram] = useState("")
  const [facebook, setFacebook] = useState("")
  const [tiktok, setTiktok] = useState("")
  const [youtube, setYoutube] = useState("")
  const [description, setDescription] = useState("")
  const [adminName, setAdminName] = useState("")
  const [adminEmail, setAdminEmail] = useState("")
  const [adminPhone, setAdminPhone] = useState("")
  const [adminNationalId, setAdminNationalId] = useState("")
  const [adminPhotoUrl, setAdminPhotoUrl] = useState("")
  const [adminIdPhotoUrl, setAdminIdPhotoUrl] = useState("")
  const [adminPassword, setAdminPassword] = useState("")

  const [result, setResult] = useState<{
    school_id?: string; admin_id?: string; admin_email?: string; admin_employee_id?: string;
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
      const res = await setupService.validateLicenseType(key.trim())
      const vld = res.data as any
      if (vld.valid && vld.is_main) {
        setStep("school")
      } else {
        setError(vld.message || t.invalidKey)
      }
    } catch (err: any) {
      setError(err?.response?.data?.detail || t.validationFailed)
    } finally { setLoading(false) }
  }

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    if (!schoolName.trim() || !schoolCode.trim() || !logoUrl || !adminName.trim() || !adminEmail.trim()
      || !adminNationalId.trim() || !adminIdPhotoUrl || !adminPassword) {
      setError(t.missingHint)
      return
    }
    setLoading(true)
    try {
      const res = await setupService.initializeMain({
        key: key.trim(), school_name: schoolName.trim(), school_code: schoolCode.trim(),
        logo_url: logoUrl,
        website: website.trim() || undefined,
        description: description.trim() || undefined,
        telegram_url: telegram.trim() || undefined,
        instagram_url: instagram.trim() || undefined,
        facebook_url: facebook.trim() || undefined,
        tiktok_url: tiktok.trim() || undefined,
        youtube_url: youtube.trim() || undefined,
        admin_full_name: adminName.trim(), admin_email: adminEmail.trim(),
        admin_phone: adminPhone.trim() || undefined,
        admin_national_id: adminNationalId.trim(),
        admin_photo_url: adminPhotoUrl || undefined,
        admin_national_id_photo_url: adminIdPhotoUrl,
        admin_password: adminPassword,
      } as any)
      const rd = res.data as any
      if (rd.success) {
        setResult(rd)
        setStep("result")
      } else {
        setError(rd.message || t.activationFailed)
      }
    } catch (err: any) {
      setError(err?.response?.data?.detail || t.activationFailedCheck)
    } finally { setLoading(false) }
  }

  const field = (label: string, id: string, value: string, set: (v: string) => void, opts?: { type?: string; required?: boolean; placeholder?: string }) => (
    <div className="space-y-1.5">
      <label className="text-sm font-medium" htmlFor={id}>
        {label} {opts?.required && <span className="text-red-500">*</span>}
      </label>
      <Input
        id={id}
        type={opts?.type || "text"}
        value={value}
        onChange={(e) => set(e.target.value)}
        placeholder={opts?.placeholder}
        required={opts?.required}
      />
    </div>
  )

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-background via-background to-primary/5 p-4">
      <div className="mb-8 flex items-center gap-2">
        {[
          { n: 1, label: t.stepLicense },
          { n: 2, label: t.stepSchool },
          { n: 3, label: t.stepCredentials },
        ].map((s, i) => (
          <div key={s.n} className="flex items-center gap-2">
            {i > 0 && <div className="h-px w-8 bg-border" />}
            <div className="flex h-8 w-8 items-center justify-center rounded-full text-sm font-medium bg-primary text-primary-foreground">{s.n}</div>
            <span className="text-sm font-semibold">{s.label}</span>
          </div>
        ))}
      </div>

      <Card className="w-full max-w-2xl">
        <CardContent className="p-6">
          {step === "license" ? (
            <>
              <div className="text-center mb-6">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-primary/10">
                  <Key className="h-7 w-7 text-primary" />
                </div>
                <h2 className="text-xl font-semibold">{t.mainActivation}</h2>
                <p className="text-sm text-muted-foreground mt-1">{t.licenseHint}</p>
              </div>
              <form onSubmit={handleValidateLicense} className="space-y-4">
                <div>
                  <label className="text-sm font-medium" htmlFor="activate-main-license-key">{t.licenseKey}</label>
                  <Input
                    id="activate-main-license-key"
                    placeholder="ZNV-XXXX-XXXX-XXXX-XXXX"
                    value={key}
                    onChange={e => setKey(e.target.value.toUpperCase())}
                    required
                    className="text-center font-mono tracking-widest mt-1.5"
                  />
                </div>
                <Button type="submit" className="w-full gap-2" size="lg" disabled={loading}>
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : t.validate}
                </Button>
                {error && <p className="text-sm text-red-500 text-center">{error}</p>}
              </form>
            </>
          ) : step === "school" ? (
            <form onSubmit={handleActivate} className="space-y-6">
              {/* School & branding */}
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-primary" />
                  <div>
                    <h2 className="text-lg font-semibold">{t.schoolInfo}</h2>
                    <p className="text-xs text-muted-foreground">{t.schoolInfoHint}</p>
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {field(t.schoolName, "activate-main-school-name", schoolName, setSchoolName, { required: true, placeholder: "Omega Academy" })}
                  {field(t.schoolCode, "activate-main-school-code", schoolCode, setSchoolCode, { required: true, placeholder: "OMEGA001" })}
                </div>

                <div className="space-y-2">
                  <p className="text-sm font-medium">{t.logo} <span className="text-red-500">*</span></p>
                  <div className="flex gap-2">
                    <Button type="button" size="sm" variant={logoMode === "upload" ? "default" : "outline"} onClick={() => setLogoMode("upload")}>
                      {t.logoUpload}
                    </Button>
                    <Button type="button" size="sm" variant={logoMode === "url" ? "default" : "outline"} onClick={() => setLogoMode("url")}>
                      {t.logoUrlTab}
                    </Button>
                  </div>
                  {logoMode === "upload" ? (
                    <ImageUpload
                      id="activate-main-logo"
                      variant="logo"
                      value={logoUrl}
                      onChange={setLogoUrl}
                      hint={t.logoRequired}
                      required
                    />
                  ) : (
                    <div className="space-y-2">
                      <Input
                        id="activate-main-logo-url"
                        aria-label={t.logoUrl}
                        placeholder="https://omega.edu.et/logo.png"
                        value={logoUrl}
                        onChange={e => setLogoUrl(e.target.value)}
                      />
                      {logoUrl && (
                        <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-xl border bg-white">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={logoUrl} alt="Logo preview" className="h-full w-full object-contain" />
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {field(t.website, "activate-main-website", website, setWebsite, { placeholder: "https://omega.edu.et" })}

                <div className="space-y-2">
                  <p className="text-sm font-medium flex items-center gap-1.5"><Share2 className="h-3.5 w-3.5" /> {t.social}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input aria-label={t.telegram} placeholder={t.telegram} value={telegram} onChange={e => setTelegram(e.target.value)} aria-label={t.telegram} />
                    <Input aria-label={t.instagram} placeholder={t.instagram} value={instagram} onChange={e => setInstagram(e.target.value)} aria-label={t.instagram} />
                    <Input aria-label={t.facebook} placeholder={t.facebook} value={facebook} onChange={e => setFacebook(e.target.value)} aria-label={t.facebook} />
                    <Input aria-label={t.tiktok} placeholder={t.tiktok} value={tiktok} onChange={e => setTiktok(e.target.value)} aria-label={t.tiktok} />
                    <Input aria-label={t.youtube} placeholder={t.youtube} value={youtube} onChange={e => setYoutube(e.target.value)} aria-label={t.youtube} className="sm:col-span-2" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium" htmlFor="activate-main-description">{t.about}</label>
                  <textarea
                    id="activate-main-description"
                    rows={3}
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                    placeholder={t.aboutHint}
                    className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none"
                  />
                </div>
              </div>

              {/* Admin / owner */}
              <div className="space-y-4 border-t pt-5">
                <div className="flex items-center gap-2">
                  <User className="h-5 w-5 text-primary" />
                  <div>
                    <h2 className="text-lg font-semibold">{t.adminAccount}</h2>
                    <p className="text-xs text-muted-foreground">{t.adminHint}</p>
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {field(t.adminFullName, "activate-admin-name", adminName, setAdminName, { required: true })}
                  {field(t.adminEmail, "activate-admin-email", adminEmail, setAdminEmail, { type: "email", required: true })}
                  {field(t.adminPhone, "activate-admin-phone", adminPhone, setAdminPhone, { placeholder: "+251..." })}
                  {field(t.adminNationalId, "activate-admin-national-id", adminNationalId, setAdminNationalId, { required: true })}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <ImageUpload
                    id="activate-admin-photo"
                    label={t.adminPhoto}
                    value={adminPhotoUrl}
                    onChange={setAdminPhotoUrl}
                  />
                  <ImageUpload
                    id="activate-admin-id-photo"
                    label={t.adminNationalIdPhoto}
                    hint={t.adminNationalIdPhotoHint}
                    required
                    variant="id"
                    value={adminIdPhotoUrl}
                    onChange={setAdminIdPhotoUrl}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium" htmlFor="activate-main-password">{t.adminPassword} <span className="text-red-500">*</span></label>
                  <Input
                    id="activate-main-password"
                    type="password"
                    value={adminPassword}
                    onChange={e => setAdminPassword(e.target.value)}
                    required
                    minLength={12}
                  />
                  <p className="text-xs text-muted-foreground">{t.adminPasswordHint}</p>
                </div>
              </div>

              <Button type="submit" className="w-full gap-2" size="lg" disabled={loading}>
                {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> {t.activating}</> : t.activate}
              </Button>
              {error && <p className="text-sm text-red-500 text-center whitespace-pre-line">{error}</p>}
            </form>
          ) : (
            <>
              <div className="text-center mb-6">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-green-100">
                  <CheckCircle2 className="h-8 w-8 text-green-600" />
                </div>
                <h2 className="text-xl font-semibold">{t.schoolActivated}</h2>
                <p className="text-sm text-muted-foreground mt-1">{t.brandingNote}</p>
              </div>
              <div className="space-y-3 mb-6">
                {[
                  { label: t.schoolId, value: result?.school_id },
                  { label: t.adminEmailLabel, value: result?.admin_email },
                  { label: t.adminEmployeeId, value: result?.admin_employee_id },
                ].map((item) => (
                  <div key={item.label} className="rounded-lg border p-3">
                    <div className="text-xs text-muted-foreground mb-1">{item.label}</div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm break-all">{item.value}</span>
                      {item.value && (
                        <button onClick={() => handleCopy(item.value!, item.label)} className="p-1 hover:bg-muted rounded" aria-label={`Copy ${item.label}`}>
                          <Copy className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    {copied === item.label && <span className="text-xs text-green-500 mt-1">{t.copied}</span>}
                  </div>
                ))}
              </div>
              <Button className="w-full" size="lg" onClick={() => router.push("/login")}>{t.goToLogin}</Button>
            </>
          )}

          {step !== "result" && (
            <button
              onClick={() => {
                if (step === "school") { setStep(preValidatedKey ? "school" : "license") }
                else router.push("/activate")
              }}
              className="mt-4 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> {t.back}
            </button>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

export default function ActivateMainPage() {
  return (
    <Suspense fallback={null}>
      <ActivateMainContent />
    </Suspense>
  )
}
