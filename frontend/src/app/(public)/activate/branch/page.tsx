"use client"

import { Suspense, useState } from "react"
import { useSearchParams } from "next/navigation"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ImageUpload } from "@/components/ui/image-upload"
import { setupService } from "@/services/api"
import { Loader2, Building2, CheckCircle2, Copy, Eye, EyeOff, User, ShieldCheck } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    branchActivation: "Branch Activation",
    activationHint: "Enter the branch license key, the school ID and the director details.",
    branchLicenseKey: "Branch License Key", schoolId: "School ID", schoolIdHint: "School ID from the main admin",
    branchName: "Branch Name", branchNameHint: "e.g. Omega 4 Kilo",
    branchLogo: "Branch Logo", branchLogoRequired: "Branch logo is required (even if it matches the school logo)",
    branchAddress: "Branch Address",
    directorTitle: "Branch Director", directorFullName: "Director Full Name", directorPhone: "Director Phone",
    directorEmail: "Director Email (optional)", directorNationalId: "Director National ID",
    directorNationalIdPhoto: "Director National ID Photo", directorPhoto: "Director Photo",
    directorNationalIdPhotoHint: "Stored securely (locked, never public)",
    activateBranch: "Activate Branch", activating: "Activating...",
    activationFailed: "Branch activation failed", activationFailedHint: "Branch activation failed. Check the license key, school ID and fields.",
    missing: "Missing required fields", missingHint: "License key, school ID, branch logo, director name, phone, national ID and national ID photo are required",
    branchActivated: "Branch Activated!",
    branchCode: "Branch Code", directorEmployeeId: "Director Employee ID", directorPassword: "Director Password",
    directorLoginHint: "Director can log in at /login using their Employee ID",
    goToLogin: "Go to Login", copied: "Copied",
    brandingNote: "The branch opens with the school branding — ZENOVA is replaced by the school name and logo.",
  },
  am: {
    branchActivation: "የቅርንጫፍ ማግበር",
    activationHint: "የቅርንጫፍ ፈቃድ ቁልፍ፣ የትምህርት ቤቱ መለያ እና የዳይሬክተሩን መረጃ ያስገቡ።",
    branchLicenseKey: "የቅርንጫፍ ፈቃድ ቁልፍ", schoolId: "የትምህርት ቤት መለያ", schoolIdHint: "ከዋናው አድሚን የተሰጠ የትምህርት ቤት መለያ",
    branchName: "የቅርንጫፍ ስም", branchNameHint: "ለምሳሌ ኦሜጋ 4 ኪሎ",
    branchLogo: "የቅርንጫፍ ሎጎ", branchLogoRequired: "የቅርንጫፉ ሎጎ ግዴታ ነው (እንደ ትምህርት ቤቱ ሎጎ ቢሆንም ያስገቡ)",
    branchAddress: "የቅርንጫፍ አድራሻ",
    directorTitle: "የቅርንጫፍ ዳይሬክተር", directorFullName: "የዳይሬክተሩ ሙሉ ስም", directorPhone: "የዳይሬክተሩ ስልክ",
    directorEmail: "የዳይሬክተሩ ኢሜይል (አማራጭ)", directorNationalId: "የዳይሬክተሩ ናሽናል አይዲ",
    directorNationalIdPhoto: "የዳይሬክተሩ ናሽናል አይዲ ፎቶ", directorPhoto: "የዳይሬክተሩ ፎቶ",
    directorNationalIdPhotoHint: "በደህንነት ተቆልፎ ይቀመጣል (ለህዝብ አይገለጥም)",
    activateBranch: "ቅርንጫፉን አግብር", activating: "በማግበር ላይ...",
    activationFailed: "የቅርንጫፍ ማግበር አልተሳካም", activationFailedHint: "የቅርንጫፍ ማግበር አልተሳካም። ፈቃዱን፣ የትምህርት ቤት መለያውንና መስኮቹን ያረጋግጡ።",
    missing: "አስፈላጊ መስኮች ጎድለዋል", missingHint: "ፈቃድ ቁልፍ፣ የትምህርት ቤት መለያ፣ የቅርንጫፍ ሎጎ፣ የዳይሬክተሩ ስም፣ ስልክ፣ ናሽናል አይዲ እና የአይዲ ፎቶ ያስፈልጋሉ",
    branchActivated: "ቅርንጫፉ ተግብቷል!",
    branchCode: "የቅርንጫፍ ኮድ", directorEmployeeId: "የዳይሬክተር ሰራተኛ መለያ", directorPassword: "የዳይሬክተር የይለፍ ቃል",
    directorLoginHint: "ዳይሬክተሩ በሰራተኛ መለያው በ /login መግባት ይችላል",
    goToLogin: "ወደ መግቢያ", copied: "ተቀድቷል",
    brandingNote: "ቅርንጫፉ የሚከፈተው በትምህርት ቤቱ ብራንዲንግ ነው — ZENOVA በትምህርት ቤቱ ስምና ሎጎ ይተካል።",
  },
}

function ActivateBranchContent() {
  const searchParams = useSearchParams()
  const [lang] = useLang()
  const t = pick(COPY, lang) as typeof COPY.en

  const [step, setStep] = useState<"form" | "result">("form")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const [key, setKey] = useState(searchParams.get("key") || "")
  const [schoolId, setSchoolId] = useState("")
  const [branchName, setBranchName] = useState("")
  const [branchLogo, setBranchLogo] = useState("")
  const [branchAddress, setBranchAddress] = useState("")
  const [directorName, setDirectorName] = useState("")
  const [directorPhone, setDirectorPhone] = useState("")
  const [directorEmail, setDirectorEmail] = useState("")
  const [directorNationalId, setDirectorNationalId] = useState("")
  const [directorIdPhoto, setDirectorIdPhoto] = useState("")
  const [directorPhoto, setDirectorPhoto] = useState("")

  const [result, setResult] = useState<{
    branch_id?: string; branch_code?: string; director_employee_id?: string; director_password?: string
  } | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [copied, setCopied] = useState("")

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text)
    setCopied(text)
    setTimeout(() => setCopied(""), 2000)
  }

  const handleActivateBranch = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    if (!key.trim() || !schoolId.trim() || !branchLogo || !directorName.trim() || !directorPhone.trim()
      || !directorNationalId.trim() || !directorIdPhoto) {
      setError(t.missingHint)
      return
    }
    setLoading(true)
    try {
      const res = await setupService.initializeBranch({
        license_key: key.trim(), school_id: schoolId.trim(),
        branch_name: branchName.trim() || undefined,
        branch_logo_url: branchLogo,
        branch_address: branchAddress.trim() || undefined,
        director_full_name: directorName.trim(),
        director_phone: directorPhone.trim(),
        director_email: directorEmail.trim() || undefined,
        director_national_id: directorNationalId.trim(),
        director_national_id_photo_url: directorIdPhoto,
        director_photo_url: directorPhoto || undefined,
      } as any)
      const rd = res.data as any
      if (rd.success) {
        setResult(rd)
        setStep("result")
      } else {
        setError(rd.message || t.activationFailed)
      }
    } catch (err: any) {
      setError(err?.response?.data?.detail || t.activationFailedHint)
    } finally { setLoading(false) }
  }

  const credentials = [
    { key: "branchCode", label: t.branchCode, value: result?.branch_code },
    { key: "directorEmployeeId", label: t.directorEmployeeId, value: result?.director_employee_id },
    { key: "directorPassword", label: t.directorPassword, value: result?.director_password },
  ]

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-background via-background to-primary/5 p-4">
      <Card className="w-full max-w-2xl">
        <CardContent className="p-6">
          {step === "form" ? (
            <>
              <div className="text-center mb-6">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-primary/10">
                  <Building2 className="h-7 w-7 text-primary" />
                </div>
                <h2 className="text-xl font-semibold">{t.branchActivation}</h2>
                <p className="text-sm text-muted-foreground mt-1">{t.activationHint}</p>
              </div>
              <form onSubmit={handleActivateBranch} className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium" htmlFor="branch-license-key">{t.branchLicenseKey} <span className="text-red-500">*</span></label>
                    <Input id="branch-license-key" placeholder="ZNV-XXXX-XXXX-XXXX-XXXX" value={key}
                      onChange={e => setKey(e.target.value.toUpperCase())} required className="font-mono" />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium" htmlFor="branch-school-id">{t.schoolId} <span className="text-red-500">*</span></label>
                    <Input id="branch-school-id" placeholder={t.schoolIdHint} value={schoolId}
                      onChange={e => setSchoolId(e.target.value)} required />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium" htmlFor="branch-name">{t.branchName}</label>
                    <Input id="branch-name" placeholder={t.branchNameHint} value={branchName} onChange={e => setBranchName(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium" htmlFor="branch-address">{t.branchAddress}</label>
                    <Input id="branch-address" value={branchAddress} onChange={e => setBranchAddress(e.target.value)} />
                  </div>
                </div>

                <ImageUpload
                  id="branch-logo"
                  label={t.branchLogo}
                  hint={t.branchLogoRequired}
                  required
                  variant="logo"
                  value={branchLogo}
                  onChange={setBranchLogo}
                />

                <div className="space-y-4 border-t pt-4">
                  <div className="flex items-center gap-2">
                    <User className="h-4 w-4 text-primary" />
                    <h3 className="text-base font-semibold">{t.directorTitle}</h3>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label className="text-sm font-medium" htmlFor="director-full-name">{t.directorFullName} <span className="text-red-500">*</span></label>
                      <Input id="director-full-name" value={directorName} onChange={e => setDirectorName(e.target.value)} required />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-sm font-medium" htmlFor="director-phone">{t.directorPhone} <span className="text-red-500">*</span></label>
                      <Input id="director-phone" type="tel" placeholder="+251..." value={directorPhone} onChange={e => setDirectorPhone(e.target.value)} required />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-sm font-medium" htmlFor="director-email">{t.directorEmail}</label>
                      <Input id="director-email" type="email" value={directorEmail} onChange={e => setDirectorEmail(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-sm font-medium" htmlFor="director-national-id">{t.directorNationalId} <span className="text-red-500">*</span></label>
                      <Input id="director-national-id" value={directorNationalId} onChange={e => setDirectorNationalId(e.target.value)} required />
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <ImageUpload
                      id="director-id-photo"
                      label={t.directorNationalIdPhoto}
                      hint={t.directorNationalIdPhotoHint}
                      required
                      variant="id"
                      value={directorIdPhoto}
                      onChange={setDirectorIdPhoto}
                    />
                    <ImageUpload
                      id="director-photo"
                      label={t.directorPhoto}
                      value={directorPhoto}
                      onChange={setDirectorPhoto}
                    />
                  </div>
                </div>

                <Button type="submit" className="w-full gap-2" size="lg" disabled={loading}>
                  {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> {t.activating}</> : t.activateBranch}
                </Button>
                {error && <p className="text-sm text-red-500 text-center whitespace-pre-line">{error}</p>}
              </form>
            </>
          ) : (
            <>
              <div className="text-center mb-6">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-green-100">
                  <CheckCircle2 className="h-8 w-8 text-green-600" />
                </div>
                <h2 className="text-xl font-semibold">{t.branchActivated}</h2>
                <p className="text-sm text-muted-foreground mt-1">{t.brandingNote}</p>
              </div>
              <div className="space-y-3 mb-6">
                {credentials.map((item) => (
                  <div key={item.key} className="rounded-lg border p-3">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
                      {item.key === "directorPassword" && <ShieldCheck className="h-3.5 w-3.5" />}
                      {item.label}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm break-all">
                        {item.key === "directorPassword" && !showPassword && item.value ? "•".repeat(item.value.length) : item.value}
                      </span>
                      <div className="flex items-center gap-1">
                        {item.key === "directorPassword" && (
                          <button type="button" onClick={() => setShowPassword((s) => !s)} className="p-1 hover:bg-muted rounded" aria-label="Toggle password">
                            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        )}
                        {item.value && (
                          <button type="button" onClick={() => handleCopy(item.value!)} className="p-1 hover:bg-muted rounded" aria-label={`Copy ${item.label}`}>
                            <Copy className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                    {item.value && copied === item.value && <span className="text-xs text-green-500 mt-1">{t.copied}</span>}
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground text-center mb-4">{t.directorLoginHint}</p>
              <Button className="w-full" size="lg" onClick={() => { window.location.href = "/login" }}>{t.goToLogin}</Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

export default function ActivateBranchPage() {
  return (
    <Suspense fallback={null}>
      <ActivateBranchContent />
    </Suspense>
  )
}
