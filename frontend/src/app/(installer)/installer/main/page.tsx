"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { 
  CheckCircle2, AlertCircle, Loader2, ArrowLeft, Copy, Key, Check, X, Shield, ArrowRight 
} from "lucide-react"
import { setupService } from "@/services/api"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    verifyTitle: "Verify License Key",
    verifySubtitle: "Enter your license key to begin setup",
    schoolId: "School ID",
    licenseKey: "License Key",
    verifyLicense: "Verify License",
    licenseVerified: "License Verified Successfully",
    readyProceed: "Ready to proceed with setup",
    validUntil: "Valid until: {date}",
    notApplicable: "N/A",
    typeLabel: "Type: {type}",
    schoolLabel: "School: {name}",
    seatsLabel: "Seats: {count}",
    continueSetup: "Continue to Setup",
    activateTitle: "Activate Main School Server",
    activateSubtitle: "Enter admin details to complete setup",
    adminEmail: "Admin Email",
    password: "Password",
    passwordPlaceholder: "Min 6 characters",
    confirmPassword: "Confirm Password",
    repeatPassword: "Repeat password",
    activateServer: "Activate School Server",
    activatedTitle: "School Server Activated!",
    activatedSubtitle: "Main school server is ready",
    serverId: "Server ID",
    schoolIdLabel: "School ID",
    adminEmailLabel: "Admin Email",
    goToLogin: "Go to Login",
    back: "Back",
    invalidLicense: "Invalid license key",
    verifyFailed: "License verification failed. Check license key and school ID.",
    passwordMismatch: "Passwords do not match",
    activationFailed: "Activation failed",
    activationFailedDetail: "Activation failed. Check school ID and license.",
  },
  am: {
    verifyTitle: "የፈቃድ ቁልፍ ያረጋግጡ",
    verifySubtitle: "ማዋቀሩን ለመጀመር የፈቃድ ቁልፍዎን ያስገቡ",
    schoolId: "የትምህርት ቤት መለያ",
    licenseKey: "የፈቃድ ቁልፍ",
    verifyLicense: "ፈቃድ አረጋግጥ",
    licenseVerified: "ፈቃዱ በተሳካ ሁኔታ ተረጋግጧል",
    readyProceed: "ማዋቀሩን ለመቀጠል ዝግጁ ነው",
    validUntil: "የሚያገለግለው እስከ፡ {date}",
    notApplicable: "የለም",
    typeLabel: "ዓይነት፡ {type}",
    schoolLabel: "ትምህርት ቤት፡ {name}",
    seatsLabel: "ወንበሮች፡ {count}",
    continueSetup: "ወደ ማዋቀር ይቀጥሉ",
    activateTitle: "ዋና የትምህርት ቤት ሰርቨር አንቃ",
    activateSubtitle: "ማዋቀሩን ለማጠናቀቅ የአስተዳዳሪ መረጃ ያስገቡ",
    adminEmail: "የአስተዳዳሪ ኢሜይል",
    password: "የይለፍ ቃል",
    passwordPlaceholder: "ቢያንስ 6 ቁምፊዎች",
    confirmPassword: "የይለፍ ቃል ያረጋግጡ",
    repeatPassword: "የይለፍ ቃል ይድገሙ",
    activateServer: "የትምህርት ቤት ሰርቨር አንቃ",
    activatedTitle: "የትምህርት ቤት ሰርቨር ተነስቷል!",
    activatedSubtitle: "ዋናው የትምህርት ቤት ሰርቨር ዝግጁ ነው",
    serverId: "የሰርቨር መለያ",
    schoolIdLabel: "የትምህርት ቤት መለያ",
    adminEmailLabel: "የአስተዳዳሪ ኢሜይል",
    goToLogin: "ወደ መግቢያ ይሂዱ",
    back: "ተመለስ",
    invalidLicense: "የፈቃድ ቁልፍ ልክ አይደለም",
    verifyFailed: "የፈቃድ ማረጋገጫ አልተሳካም። የፈቃድ ቁልፉንና የትምህርት ቤቱን መለያ ያረጋግጡ።",
    passwordMismatch: "የይለፍ ቃላቱ አይመሳሰሉም",
    activationFailed: "ማንቃት አልተሳካም",
    activationFailedDetail: "ማንቃት አልተሳካም። የትምህርት ቤቱን መለያና ፈቃድ ያረጋግጡ።",
  },
  om: {
    verifyTitle: "Fayyama Eeyyamaa Mirkaneessi",
    verifySubtitle: "Qindaa'ina jalquuf eeyyama keessan galchaa",
    schoolId: "Eenyummaa Mana Barumsaa",
    licenseKey: "Fayyama Eeyyamaa",
    verifyLicense: "Eeyyama Mirkaneessi",
    licenseVerified: "Eeyyamni Milkaa'inaan Mirkanaa'eera",
    readyProceed: "Qindaa'ina itti fufuuf qophii jira",
    validUntil: "Hanga: {date}",
    notApplicable: "Hin jiru",
    typeLabel: "Gosa: {type}",
    schoolLabel: "Mana barumsaa: {name}",
    seatsLabel: "Teessuma: {count}",
    continueSetup: "Gara Qindaa'inaatti Itti Fufi",
    activateTitle: "Sarveera Mana Barumsaa Opphaa Sochoosi",
    activateSubtitle: "Qindaa'ina xumuruuf odeeffannoo bulchaa galchaa",
    adminEmail: "Imeeylii Bulchaa",
    password: "Jecha Darbii",
    passwordPlaceholder: "Yoo xiqqaate arfii 6",
    confirmPassword: "Jecha Darbii Mirkaneessi",
    repeatPassword: "Jecha darbii irra deebi'i",
    activateServer: "Sarveera Mana Barumsaa Sochoosi",
    activatedTitle: "Sarveerri Mana Barumsaa Socho'ee Jira!",
    activatedSubtitle: "Sarveerri mana barumsaa olaanaa qophii jira",
    serverId: "Eenyummaa Sarveeraa",
    schoolIdLabel: "Eenyummaa Mana Barumsaa",
    adminEmailLabel: "Imeeylii Bulchaa",
    goToLogin: "Gara Seenaatti Darbi",
    back: "Deebi'i",
    invalidLicense: "Fayyamni eeyyamaa sirrii miti",
    verifyFailed: "Mirkaneessaan eeyyamaa hin milkoofne. Fayyama eeyyamaa fi eenyummaa mana barumsaa ilaalaa.",
    passwordMismatch: "Jechoonni darbii wal hin fakkaatan",
    activationFailed: "Sochoosuun hin milkoofne",
    activationFailedDetail: "Sochoosuun hin milkoofne. Eenyummaa mana barumsaa fi eeyyama ilaalaa.",
  },
  ti: {
    verifyTitle: "ቅልፍታ ፍቓድ ኣረጋግጽ",
    verifySubtitle: "ምድላው ንምጅማር ቅልፍታ ፍቓድኩም ኣእትዉ",
    schoolId: "መለለዪ ቤት ትምህርቲ",
    licenseKey: "ቅልፍታ ፍቓድ",
    verifyLicense: "ፍቓድ ኣረጋግጽ",
    licenseVerified: "ፍቓድ ብዓወት ተረጋጊጹ",
    readyProceed: "ምድላው ንምቕጻል ድሉው እዩ",
    validUntil: "ዝግበረሉ ክሳብ: {date}",
    notApplicable: "የለን",
    typeLabel: "ዓይነት: {type}",
    schoolLabel: "ቤት ትምህርቲ: {name}",
    seatsLabel: "መንበራት: {count}",
    continueSetup: "ናብ ምድላው ቀጽል",
    activateTitle: "ዋና ናይ ቤት ትምህርቲ ሰርቨር ኣንቀሊ",
    activateSubtitle: "ምድላው ንምዝዛም ዝንታዊት ኣማሓዳሪ ኣእትዉ",
    adminEmail: "ኢመይል ኣማሓዳሪ",
    password: "ቃል ምስጢር",
    passwordPlaceholder: "ብዝበዝኅ 6 ፊደላት",
    confirmPassword: "ቃል ምስጢር ኣረጋግጽ",
    repeatPassword: "ቃል ምስጢር ደግም",
    activateServer: "ናይ ቤት ትምህርቲ ሰርቨር ኣንቀሊ",
    activatedTitle: "ናይ ቤት ትምህርቲ ሰርቨር ተንቀሊቑ!",
    activatedSubtitle: "ዋና ናይ ቤት ትምህርቲ ሰርቨር ድሉው እዩ",
    serverId: "መለለዪ ሰርቨር",
    schoolIdLabel: "መለለዪ ቤት ትምህርቲ",
    adminEmailLabel: "ኢመይል ኣማሓዳሪ",
    goToLogin: "ናብ መእተዊ ኺድ",
    back: "ተመለስ",
    invalidLicense: "ቅልፍታ ፍቓድ ግቡእ ኣይኮነን",
    verifyFailed: "ምርግጋጽ ፍቓድ ኣይተዓወተን። ቅልፍታ ፍቓድን መለለዪ ቤት ትምህርትን ኣረጋግጹ።",
    passwordMismatch: "ቃላት ምስጢር ኣይሰማማዕን",
    activationFailed: "ምንቅላል ኣይተዓወተን",
    activationFailedDetail: "ምንቅላል ኣይተዓወተን። መለለዪ ቤት ትምህርትን ፍቓድን ኣረጋግጹ።",
  },
}

export default function MainSchoolInstallerPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const router = useRouter()
  const [step, setStep] = useState<"verify" | "form" | "result">("verify")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  // License verification step
  const [licenseKey, setLicenseKey] = useState("")
  const [schoolId, setSchoolId] = useState("")

  // Form step
  const [adminEmail, setAdminEmail] = useState("")
  const [adminPassword, setAdminPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")

  // Result step
  const [result, setResult] = useState<{ server_id?: string; school_id?: string; admin_email?: string } | null>(null)

  const [verifyResult, setVerifyResult] = useState<{ 
    valid: boolean; 
    school_name?: string; 
    school_code?: string; 
    valid_until?: string; 
    license_type?: string;
    max_users?: number;
    message?: string;
  } | null>(null)

  const [copiedLabel, setCopied] = useState("")

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text)
    setCopied(label)
    setTimeout(() => setCopied(""), 2000)
  }

  const handleVerifyLicense = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")
    try {
      const res = await setupService.installerVerifyLicense({
        license_key: licenseKey,
        school_id: schoolId,
      } as any)
      const rd = res.data as any
      if (rd.valid) {
        setVerifyResult(rd)
        setStep("form")
      } else {
        setError(rd.message || t.invalidLicense)
      }
    } catch (err: any) {
      setError(err.response?.data?.detail || t.verifyFailed)
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")
    try {
      if (adminPassword !== confirmPassword) {
        setError(t.passwordMismatch)
        setLoading(false)
        return
      }
      const fingerprint = "installer-" + Date.now()
      const res = await setupService.installerInitMain({
        fingerprint,
        school_id: schoolId,
        main_license: licenseKey,
        admin_email: adminEmail,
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
      setError(err.response?.data?.detail || t.activationFailedDetail)
    } finally {
      setLoading(false)
    }
  }

  const renderVerifyStep = () => (
    <div>
      <div className="text-center mb-6">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-purple-500/10">
          <Key className="w-7 h-7 text-purple-400" />
        </div>
        <h2 className="text-xl font-bold text-white">{t.verifyTitle}</h2>
        <p className="text-sm text-gray-400 mt-1">{t.verifySubtitle}</p>
      </div>

      <form onSubmit={handleVerifyLicense} className="space-y-4">
        <div>
          <label className="text-sm font-medium text-gray-300">{t.schoolId}</label>
          <input
            type="text"
            value={schoolId}
            onChange={e => setSchoolId(e.target.value.toUpperCase())}
            required
            className="w-full mt-1.5 px-4 py-3 rounded-xl bg-gray-800/60 border border-gray-700 text-white placeholder-gray-500 focus:border-purple-500/50 focus:outline-none font-mono"
            placeholder="SCH-0001"
          />
        </div>
        <div>
          <label className="text-sm font-medium text-gray-300">{t.licenseKey}</label>
          <input
            type="text"
            value={licenseKey}
            onChange={e => setLicenseKey(e.target.value.trim())}
            required
            className="w-full mt-1.5 px-4 py-3 rounded-xl bg-gray-800/60 border border-gray-700 text-white placeholder-gray-500 focus:border-purple-500/50 focus:outline-none font-mono tracking-wider"
            placeholder="ZNV-ABC-123-XYZ"
          />
        </div>

        {error && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
            <AlertCircle className="w-4 h-4 shrink-0" /> {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3 bg-gradient-to-r from-purple-600 to-purple-700 hover:from-purple-500 hover:to-purple-600 text-white rounded-xl font-semibold transition-all disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : t.verifyLicense}
        </button>
      </form>

      {verifyResult?.valid && (
        <div className="mt-6 p-4 rounded-xl border border-green-500/30 bg-green-500/5">
          <div className="flex items-center gap-3 mb-3">
            <Shield className="w-6 h-6 text-green-400 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-green-300">{t.licenseVerified}</p>
              <p className="text-xs text-green-400">{t.readyProceed}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-green-400" />
              <span className="text-green-300">{t.validUntil.replace("{date}", verifyResult.valid_until ? new Date(verifyResult.valid_until).toLocaleDateString() : t.notApplicable)}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-green-400" />
              <span className="text-green-300">{t.typeLabel.replace("{type}", verifyResult.license_type || "MAIN")}</span>
            </div>
            {verifyResult.school_name && (
              <div className="flex items-center gap-1.5 col-span-2">
                <Check className="w-3.5 h-3.5 text-green-400" />
                <span className="text-green-300">{t.schoolLabel.replace("{name}", verifyResult.school_name)}</span>
              </div>
            )}
            {verifyResult.max_users && (
              <div className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-green-400" />
                <span className="text-green-300">{t.seatsLabel.replace("{count}", String(verifyResult.max_users))}</span>
              </div>
            )}
          </div>
          <button
            onClick={() => setStep("form")}
            className="w-full mt-4 py-3 bg-gradient-to-r from-green-600 to-green-700 hover:from-green-500 hover:to-green-600 text-white rounded-xl font-semibold transition-all"
          >
            {t.continueSetup}
          </button>
        </div>
      )}
    </div>
  )

  const renderFormStep = () => (
    <div>
      <div className="text-center mb-6">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-green-500/10">
          <svg className="w-7 h-7 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h14M12 5l7 7-7 7" />
          </svg>
        </div>
        <h2 className="text-xl font-bold text-white">{t.activateTitle}</h2>
        <p className="text-sm text-gray-400 mt-1">{t.activateSubtitle}</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="text-sm font-medium text-gray-300">{t.adminEmail}</label>
          <input
            type="email"
            value={adminEmail}
            onChange={e => setAdminEmail(e.target.value)}
            required
            className="w-full mt-1.5 px-4 py-3 rounded-xl bg-gray-800/60 border border-gray-700 text-white placeholder-gray-500 focus:border-green-500/50 focus:outline-none"
            placeholder="admin@school.com"
          />
        </div>
        <div>
          <label className="text-sm font-medium text-gray-300">{t.password}</label>
          <input
            type="password"
            value={adminPassword}
            onChange={e => setAdminPassword(e.target.value)}
            required
            minLength={6}
            className="w-full mt-1.5 px-4 py-3 rounded-xl bg-gray-800/60 border border-gray-700 text-white placeholder-gray-500 focus:border-green-500/50 focus:outline-none"
            placeholder={t.passwordPlaceholder}
          />
        </div>
        <div>
          <label className="text-sm font-medium text-gray-300">{t.confirmPassword}</label>
          <input
            type="password"
            value={confirmPassword}
            onChange={e => setConfirmPassword(e.target.value)}
            required
            minLength={6}
            className="w-full mt-1.5 px-4 py-3 rounded-xl bg-gray-800/60 border border-gray-700 text-white placeholder-gray-500 focus:border-green-500/50 focus:outline-none"
            placeholder={t.repeatPassword}
          />
        </div>

        {error && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
            <AlertCircle className="w-4 h-4 shrink-0" /> {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3 bg-gradient-to-r from-green-600 to-green-700 hover:from-green-500 hover:to-green-600 text-white rounded-xl font-semibold transition-all disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : t.activateServer}
        </button>
      </form>
    </div>
  )

  const renderResultStep = () => (
    <div>
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-green-500/10">
            <CheckCircle2 className="h-8 w-8 text-green-400" />
          </div>
          <h2 className="text-xl font-bold text-white">{t.activatedTitle}</h2>
          <p className="text-sm text-gray-400 mt-1">{t.activatedSubtitle}</p>
        </div>
        <div className="rounded-xl border border-gray-700/50 bg-gray-800/40 p-4 space-y-3">
          <div className="flex items-center justify-between p-2 rounded-lg bg-gray-700/30">
            <div>
              <p className="text-xs text-gray-400">{t.serverId}</p>
              <p className="text-sm font-mono text-white">{result?.server_id}</p>
            </div>
            <button onClick={() => handleCopy(result?.server_id || "", "Server")} className="p-1 hover:bg-gray-600 rounded">
              <Copy className="h-4 w-4 text-gray-400" />
            </button>
          </div>
          <div className="flex items-center justify-between p-2 rounded-lg bg-gray-700/30">
            <div>
              <p className="text-xs text-gray-400">{t.schoolIdLabel}</p>
              <p className="text-sm font-mono text-white">{result?.school_id}</p>
            </div>
            <button onClick={() => handleCopy(result?.school_id || "", "School")} className="p-1 hover:bg-gray-600 rounded">
              <Copy className="h-4 w-4 text-gray-400" />
            </button>
          </div>
          <div className="flex items-center justify-between p-2 rounded-lg bg-gray-700/30">
            <div>
              <p className="text-xs text-gray-400">{t.adminEmailLabel}</p>
              <p className="text-sm font-mono text-white">{result?.admin_email}</p>
            </div>
            <button onClick={() => handleCopy(result?.admin_email || "", "Email")} className="p-1 hover:bg-gray-600 rounded">
              <Copy className="h-4 w-4 text-gray-400" />
            </button>
          </div>
        </div>
        <button onClick={() => router.push("/login")} className="w-full mt-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold transition-colors">
          {t.goToLogin}
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-installer flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {step !== "result" && (
          <button onClick={() => router.push("/installer/school")} className="flex items-center gap-2 text-sm text-gray-400 hover:text-white mb-6 transition-colors">
            <ArrowLeft className="w-4 h-4" /> {t.back}
          </button>
        )}

        {step === "verify" && renderVerifyStep()}

        {step === "form" && renderFormStep()}

        {step === "result" && renderResultStep()}
      </div>
    </div>
  )
}