"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Key, CheckCircle2, AlertCircle, Loader2, ArrowRight, Building2, Store } from "lucide-react"
import { Logo } from "@/components/branding"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { setupService } from "@/services/api"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    welcome: "Welcome to ZENOVA",
    tagline: "Smart School • Limitless Possibilities",
    activateInstitution: "Activate your institution",
    activateSystem: "License Activation",
    enterKey: "Enter your license key, then choose Main school or Branch.",
    licenseKey: "License Key",
    formatHint: "Format: ZNV-XXXXXXXX-XXXXXXXX-XXXXXXXX",
    chooseType: "Are you Main or Branch?",
    main: "Main School",
    mainHint: "The main school (owner / admin)",
    branch: "Branch",
    branchHint: "A branch of an existing school (director)",
    next: "Continue",
    verifying: "Verifying...",
    validationError: "License validation failed",
    validationFailed: "License validation failed. Check the key and try again.",
    notMain: "This key is a BRANCH key. Choose Branch to continue.",
    notBranch: "This key is a MAIN key. Choose Main School to continue.",
    validated: "License validated",
    redirecting: "Opening the activation form...",
    needKey: "Enter the license key first",
  },
  am: {
    welcome: "ወደ ZENOVA እንኳን ደህና መጡ",
    tagline: "ብልህ ትምህርት ቤት • ያልተገደቡ አማራጮች",
    activateInstitution: "ተቋምዎን ያግብሩ",
    activateSystem: "የፈቃድ ማግበር",
    enterKey: "የፈቃድ ቁልፍዎን ያስገቡ፣ ከዚያ ዋና ትምህርት ቤት ወይም ቅርንጫፍ ይምረጡ።",
    licenseKey: "የፈቃድ ቁልፍ",
    formatHint: "ቅርጸት፦ ZNV-XXXXXXXX-XXXXXXXX-XXXXXXXX",
    chooseType: "ዋና (Main) ነዎት ወይስ ቅርንጫፍ (Branch)?",
    main: "ዋና ትምህርት ቤት",
    mainHint: "ዋናው ትምህርት ቤት (ባለቤት / አድሚን)",
    branch: "ቅርንጫፍ",
    branchHint: "የነባር ትምህርት ቤት ቅርንጫፍ (ዳይሬክተር)",
    next: "ቀጥል",
    verifying: "በማረጋገጥ ላይ...",
    validationError: "የፈቃድ ማረጋገጫ አልተሳካም",
    validationFailed: "የፈቃድ ማረጋገጫ አልተሳካም። ቁልፉን አረጋግጠው እንደገና ይሞክሩ።",
    notMain: "ይህ የቅርንጫፍ ቁልፍ ነው። ለመቀጠል ቅርንጫፍን ይምረጡ።",
    notBranch: "ይህ የዋና ትምህርት ቤት ቁልፍ ነው። ለመቀጠል ዋና ትምህርት ቤትን ይምረጡ።",
    validated: "ፈቃዱ ተረጋግጧል",
    redirecting: "የማግበሪያ ቅጹ በመከፈት ላይ...",
    needKey: "መጀመሪያ የፈቃድ ቁልፍ ያስገቡ",
  },
}

export default function ActivatePage() {
  const router = useRouter()
  const [lang] = useLang()
  const t = pick(COPY, lang) as typeof COPY.en

  const [key, setKey] = useState("")
  const [mode, setMode] = useState<"main" | "branch">("main")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [valid, setValid] = useState(false)

  const handleValidate = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setValid(false)
    if (!key.trim()) {
      setError(t.needKey)
      return
    }
    setLoading(true)
    try {
      const res = await setupService.validateLicenseType(key.trim())
      const v = res.data as any
      if (!v?.valid) {
        setError(v?.message || t.validationFailed)
        return
      }
      if (mode === "main" && !v.is_main) {
        setError(t.notMain)
        return
      }
      if (mode === "branch" && !v.is_branch) {
        setError(t.notBranch)
        return
      }
      setValid(true)
      setTimeout(() => {
        router.push(`/activate/${mode}?key=${encodeURIComponent(key.trim())}`)
      }, 600)
    } catch (err: any) {
      setError(err?.response?.data?.detail || t.validationFailed)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center overflow-hidden bg-background">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,#e8eef7_0%,transparent_60%),radial-gradient(ellipse_at_bottom,#eef1f8_0%,transparent_50%)] dark:bg-[radial-gradient(ellipse_at_top,#101b31_0%,transparent_60%),radial-gradient(ellipse_at_bottom,#0d1526_0%,transparent_50%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808008_1px,transparent_1px),linear-gradient(to_bottom,#80808008_1px,transparent_1px)] bg-[size:32px_32px]" />

      <div className="relative z-10 w-full max-w-2xl px-6 py-12">
        <div className="text-center mb-10">
          <div className="inline-flex mb-5">
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-[#0B1F4D] shadow-sm">
              <Logo variant="mark" dark className="w-9 h-9" />
            </div>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground mb-2">{t.welcome}</h1>
          <p className="text-muted-foreground mb-1">{t.tagline}</p>
          <p className="text-sm text-muted-foreground">{t.activateInstitution}</p>
        </div>

        <Card className="relative border border-border bg-card shadow-lg">
          <div className="absolute top-0 left-0 right-0 h-[3px] bg-primary rounded-t-xl" />
          <CardContent className="p-8">
            <div className="text-center mb-8">
              <div className="inline-flex mb-4 p-2.5 rounded-lg bg-primary/10">
                <Key className="h-6 w-6 text-primary" />
              </div>
              <h2 className="text-xl font-bold tracking-tight text-foreground mb-1.5">{t.activateSystem}</h2>
              <p className="text-sm text-muted-foreground">{t.enterKey}</p>
            </div>

            <form onSubmit={handleValidate} className="space-y-5">
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-foreground/80" htmlFor="activate-license-key">
                  {t.licenseKey}
                </label>
                <Input
                  id="activate-license-key"
                  type="text"
                  placeholder="ZNV-XXXX-XXXX-XXXX-XXXX"
                  value={key}
                  onChange={e => setKey(e.target.value.toUpperCase())}
                  required
                  className="h-12 rounded-lg text-center font-mono text-base tracking-wider"
                />
                <p className="text-xs text-muted-foreground">{t.formatHint}</p>
              </div>

              <div className="space-y-2">
                <p className="text-sm font-semibold text-foreground/80">{t.chooseType}</p>
                <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t.chooseType}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={mode === "main"}
                    onClick={() => setMode("main")}
                    className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-colors ${
                      mode === "main" ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border hover:bg-muted/50"
                    }`}
                  >
                    <Building2 className="h-5 w-5 text-primary mt-0.5 shrink-0" />
                    <span>
                      <span className="block text-sm font-semibold">{t.main}</span>
                      <span className="block text-xs text-muted-foreground mt-0.5">{t.mainHint}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={mode === "branch"}
                    onClick={() => setMode("branch")}
                    className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-colors ${
                      mode === "branch" ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border hover:bg-muted/50"
                    }`}
                  >
                    <Store className="h-5 w-5 text-primary mt-0.5 shrink-0" />
                    <span>
                      <span className="block text-sm font-semibold">{t.branch}</span>
                      <span className="block text-xs text-muted-foreground mt-0.5">{t.branchHint}</span>
                    </span>
                  </button>
                </div>
              </div>

              {error && (
                <div className="p-3.5 rounded-lg bg-destructive-subtle border border-destructive/30">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium text-destructive">{t.validationError}</p>
                      <p className="text-sm text-destructive mt-0.5">{error}</p>
                    </div>
                  </div>
                </div>
              )}

              {valid && (
                <div className="p-3.5 rounded-lg bg-success-subtle border border-success/30">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-success shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-success">{t.validated}</p>
                      <p className="text-sm text-success mt-0.5">{t.redirecting}</p>
                    </div>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || valid}
                className="w-full py-2.5 px-6 bg-primary text-primary-foreground rounded-lg font-semibold shadow-sm hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <span className="flex items-center justify-center gap-2.5">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t.verifying}</span>
                  </span>
                ) : (
                  <span className="flex items-center justify-center gap-2">
                    <span>{t.next}</span>
                    <ArrowRight className="w-4 h-4" />
                  </span>
                )}
              </button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
