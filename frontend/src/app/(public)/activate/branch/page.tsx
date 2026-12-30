"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { setupService } from "@/services/api"
import { Loader2, ArrowLeft, Building2, CheckCircle2, Copy, Eye, EyeOff } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    branchActivation: "Branch Activation",
    activationHint: "Enter your branch license key to activate",
    branchLicenseKey: "Branch License Key",
    schoolId: "School ID",
    schoolIdHint: "Enter school ID from admin",
    activateBranch: "Activate Branch",
    activationFailed: "Branch activation failed",
    activationFailedHint: "Branch activation failed. Check license key and school ID.",
    branchActivated: "Branch Activated!",
    shareCredentials: "Share these credentials with the Branch Director",
    branchCode: "Branch Code",
    directorEmployeeId: "Director Employee ID",
    directorPassword: "Director Password",
    copied: "Copied!",
    directorLoginHint: "Director can log in at /login using their Employee ID",
    goToLogin: "Go to Login",
    backToHome: "Back to Home",
  },
  am: {
    branchActivation: "የቅርንጫፍ ማግበር",
    activationHint: "ለማግበር የቅርንጫፍ ፈቃድ ቁልፍዎን ያስገቡ",
    branchLicenseKey: "የቅርንጫፍ ፈቃድ ቁልፍ",
    schoolId: "የትምህርት ቤት መለያ",
    schoolIdHint: "ከአስተዳዳሪው የትምህርት ቤት መለያ ያስገቡ",
    activateBranch: "ቅርንጫፍ አግብር",
    activationFailed: "የቅርንጫፍ ማግበር አልተሳካም",
    activationFailedHint: "የቅርንጫፍ ማግበር አልተሳካም። የፈቃድ ቁልፍና የትምህርት ቤት መለያ ያረጋግጡ።",
    branchActivated: "ቅርንጫፍ ተግብቷል!",
    shareCredentials: "እነዚህን የመግቢያ መረጃዎች ከቅርንጫፍ ዳይሬክተር ጋር ያጋሩ",
    branchCode: "የቅርንጫፍ ኮድ",
    directorEmployeeId: "የዳይሬክተር ሰራተኛ መለያ",
    directorPassword: "የዳይሬክተር የይለፍ ቃል",
    copied: "ተቀድቷል!",
    directorLoginHint: "ዳይሬክተሩ በሰራተኛ መለያቸው በ /login መግባት ይችላሉ",
    goToLogin: "ወደ መግቢያ ሂድ",
    backToHome: "ወደ መነሻ ተመለስ",
  },
  om: {
    branchActivation: "Dandeessisuu Damee",
    activationHint: "Dandeessisuuf furtuu eeyyama damee kee galchi",
    branchLicenseKey: "Furtuu Eeyyama Damee",
    schoolId: "Eenyummaa Mana Barumsaa",
    schoolIdHint: "Eenyummaa mana barumsaa admin irraa galchi",
    activateBranch: "Damee Dandeessisi",
    activationFailed: "Dandeessisuu damee hin milkoofne",
    activationFailedHint: "Dandeessisuu damee hin milkoofne. Furtuu eeyyamaa fi eenyummaa mana barumsaa ilaali.",
    branchActivated: "Dameen dandeessifameera!",
    shareCredentials: "Ragaa seenaa kana Daayrektara Damee waliin qoodi",
    branchCode: "Koodii Damee",
    directorEmployeeId: "Eenyummaa Hojjetaa Daayrektaraa",
    directorPassword: "Jecha Darbii Daayrektaraa",
    copied: "Garafeera!",
    directorLoginHint: "Daayrektarri eenyummaa hojjetaa isaatiin /login irratti seenuu danda'a",
    goToLogin: "Gara Seenaa Darbi",
    backToHome: "Gara Manaatti Deebi'i",
  },
  ti: {
    branchActivation: "ምንቅስቓስ ጨንፈር",
    activationHint: "ንምንቅስቓስ ቁልፊ ፈቓድ ጨንፈርካ ኣእቱ",
    branchLicenseKey: "ቁልፊ ፈቓድ ጨንፈር",
    schoolId: "መለለዪ ቤት ትምህርቲ",
    schoolIdHint: "ካብ ኣስተዳዳሪ መለለዪ ቤት ትምህርቲ ኣእቱ",
    activateBranch: "ጨንፈር ኣንቕስቕ",
    activationFailed: "ምንቅስቓስ ጨንፈር ኣይተዓወተን",
    activationFailedHint: "ምንቅስቓስ ጨንፈር ኣይተዓወተን። ቁልፊ ፈቓድን መለለዪ ቤት ትምህርትን ኣረጋግጽ።",
    branchActivated: "ጨንፈር ተንቀሳቒሱ!",
    shareCredentials: "እዞም ምልክታት መእተዊ ምስ ዳይሬክተር ጨንፈር ኣካፍል",
    branchCode: "ኮድ ጨንፈር",
    directorEmployeeId: "መለለዪ ሰራሕተኛ ዳይሬክተር",
    directorPassword: "ቃል መሕለፊ ዳይሬክተር",
    copied: "ተቐዲሑ!",
    directorLoginHint: "ዳይሬክተር ብመለለዪ ሰራሕተኛኡ ኣብ /login ክኣቱ ይኽእል",
    goToLogin: "ናብ መእተዊ ኺድ",
    backToHome: "ናብ መንበሪ ተመለስ",
  },
}

export default function ActivateBranchPage() {
  const router = useRouter()
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [step, setStep] = useState<"license" | "result">("license")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const [key, setKey] = useState("")
  const [schoolId, setSchoolId] = useState("")

  const [result, setResult] = useState<{
    branch_id?: string; branch_code?: string
    director_employee_id?: string; director_password?: string
  } | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [copied, setCopied] = useState("")

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text)
    setCopied(label)
    setTimeout(() => setCopied(""), 2000)
  }

  const handleActivateBranch = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")
    try {
      const res = await setupService.initializeBranch({ license_key: key, school_id: schoolId } as any)
      const rd = res.data as any
      if (rd.success) {
        setResult(rd)
        setStep("result")
      } else {
        setError(rd.message || t.activationFailed)
      }
    } catch {
      setError(t.activationFailedHint)
    } finally { setLoading(false) }
  }

  const credentials = [
    { key: "branchCode", label: t.branchCode, value: result?.branch_code },
    { key: "directorEmployeeId", label: t.directorEmployeeId, value: result?.director_employee_id },
    { key: "directorPassword", label: t.directorPassword, value: result?.director_password },
  ]

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-background via-background to-primary/5 p-4">
      <Card className="w-full max-w-lg">
        <CardContent className="p-6">
          {step === "license" ? (
            <>
              <div className="text-center mb-6">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-primary/10">
                  <Building2 className="h-7 w-7 text-primary" />
                </div>
                <h2 className="text-xl font-semibold">{t.branchActivation}</h2>
                <p className="text-sm text-muted-foreground mt-1">{t.activationHint}</p>
              </div>
              <form onSubmit={handleActivateBranch} className="space-y-4">
                <div>
                  <label className="text-sm font-medium">{t.branchLicenseKey}</label>
                  <Input
                    placeholder="ZNV-XXXX-XXXX-XXXX-XXXX"
                    value={key}
                    onChange={e => setKey(e.target.value.toUpperCase())}
                    required
                    className="text-center font-mono tracking-widest mt-1.5"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">{t.schoolId}</label>
                  <Input
                    placeholder={t.schoolIdHint}
                    value={schoolId}
                    onChange={e => setSchoolId(e.target.value)}
                    required
                    className="mt-1.5"
                  />
                </div>
                <Button type="submit" className="w-full gap-2" size="lg" disabled={loading}>
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : t.activateBranch}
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
                <h2 className="text-xl font-semibold">{t.branchActivated}</h2>
                <p className="text-sm text-muted-foreground mt-1">{t.shareCredentials}</p>
              </div>

              <div className="space-y-3">
                {credentials.map(item => item.value ? (
                  <div key={item.key} className="rounded-lg border p-3">
                    <div className="text-xs text-muted-foreground mb-1">{item.label}</div>
                    <div className="flex items-center justify-between">
                      <code className="text-sm font-mono font-medium">
                        {item.key === "directorPassword" && !showPassword
                          ? "•".repeat(item.value.length)
                          : item.value}
                      </code>
                      <div className="flex gap-1">
                        {item.key === "directorPassword" && (
                          <button onClick={() => setShowPassword(!showPassword)} className="p-1 hover:bg-muted rounded">
                            {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          </button>
                        )}
                        <button onClick={() => handleCopy(item.value!, item.key)} className="p-1 hover:bg-muted rounded">
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    {copied === item.key && <span className="text-xs text-green-500 mt-1">{t.copied}</span>}
                  </div>
                ) : null)}

                <p className="text-xs text-muted-foreground text-center mt-4">
                  {t.directorLoginHint}
                </p>

                <Button className="w-full mt-2" onClick={() => router.push("/login")}>
                  {t.goToLogin}
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <button onClick={() => router.push("/")} className="mt-4 text-sm text-muted-foreground hover:text-foreground flex items-center gap-1">
        <ArrowLeft className="h-3.5 w-3.5" /> {t.backToHome}
      </button>
    </div>
  )
}
