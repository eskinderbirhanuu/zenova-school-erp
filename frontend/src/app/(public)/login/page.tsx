"use client"

import { Suspense } from "react"
import { useState, useEffect } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Mail, Lock, Eye, EyeOff, User, AlertCircle, Loader2, Building2, Fingerprint, ShieldCheck } from "lucide-react"
import { ThemeToggle } from "@/components/layout/theme-toggle"
import { LanguageSwitch } from "@/components/layout/language-switch"
import { Logo } from "@/components/branding"
import { useAuth, type LoginResult } from "@/services/auth-context"
import { MfaFlow } from "@/components/auth/mfa-flow"
import { Input } from "@/components/ui/input"
import { getApiUrl } from "@/lib/runtime-config"
import { useLang, pick } from "@/lib/i18n"

const BRANDING_API = getApiUrl()

interface SchoolBranding {
  name: string
  logo_url: string | null
  website: string | null
  is_setup_complete: boolean
}

/* Copy in both languages. Labels only: API messages are shown as the server sends them. */
const COPY = {
  en: {
    welcome: "Welcome Back",
    welcomeSub: "Sign in to your ZENOVA account",
    schoolSub: "Sign in to your account",
    email: "Email",
    employeeId: "Employee ID",
    emailAddress: "Email Address",
    password: "Password",
    enterPassword: "Enter your password",
    showPassword: "Show password",
    hidePassword: "Hide password",
    submit: "Sign In",
    signingIn: "Signing in...",
    or: "or",
    passkey: "Sign in with Passkey",
    authenticating: "Authenticating...",
    forgot: "Forgot your password?",
    sessionExpired: "Session expired. Please sign in again.",
    invalid: "Invalid credentials. Please try again.",
    passkeyFail: "Passkey authentication failed",
    footer: "Protected by enterprise-grade security",
    panelTitle: "Every school day, in one calm place.",
    panelBody: "Attendance, fees, grades and parent communication, with the care a school deserves.",
    secured: "Secured by ZENOVA",
    method: "Sign-in method",
  },
  am: {
    welcome: "እንኳን በደህና መጡ",
    welcomeSub: "ወደ ZENOVA መለያዎ ይግቡ",
    schoolSub: "ወደ መለያዎ ይግቡ",
    email: "ኢሜይል",
    employeeId: "የሰራተኛ መለያ",
    emailAddress: "የኢሜይል አድራሻ",
    password: "የይለፍ ቃል",
    enterPassword: "የይለፍ ቃልዎን ያስገቡ",
    showPassword: "ይለፍ ቃል አሳይ",
    hidePassword: "ይለፍ ቃል ደብቅ",
    submit: "ግባ",
    signingIn: "በመግባት ላይ...",
    or: "ወይም",
    passkey: "በPasskey ይግቡ",
    authenticating: "በማረጋገጥ ላይ...",
    forgot: "የይለፍ ቃልዎን ረሱ?",
    sessionExpired: "ክፍለ ጊዜዎ ተጠናቋል። እባክዎ እንደገና ይግቡ።",
    invalid: "መረጃው ትክክል አይደለም። እባክዎ እንደገና ይሞክሩ።",
    passkeyFail: "Passkey ማረጋገጥ አልተሳካም",
    footer: "በድርጅት ደረጃ ደህንነት የተጠበቀ",
    panelTitle: "በየትምህርት ቀን፣ በአንድ የተረጋጋ ቦታ።",
    panelBody: "ክትትል፣ ክፍያ፣ ውጤቶች እና የወላጅ ግንኙነት — ትምህርት ቤት የሚገባውን እንክብካቤ በመያዝ።",
    secured: "በZENOVA ደህንነቱ የተጠበቀ",
    method: "የመግቢያ ዘዴ",
  },
} as const

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  )
}

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { login, passkeyLogin } = useAuth()
  const [lang] = useLang()
  const t = pick(COPY, lang)

  const [passkeyLoading, setPasskeyLoading] = useState(false)

  const [school, setSchool] = useState<SchoolBranding | null>(null)

  const [mode, setMode] = useState<"email" | "employee">("email")
  const [identifier, setIdentifier] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [mfa, setMfa] = useState<LoginResult | null>(null)

  useEffect(() => {
    fetch(`${BRANDING_API}/api/v1/setup/school-branding`, { cache: "no-store" })
      .then((r: any) => (r.ok ? r.json() : null))
      .then((data: any) => {
        if (data && data.name) setSchool(data)
      })
      .catch(() => {})
  }, [])

  const hasSchool = school && school.name && school.is_setup_complete

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setLoading(true)

    try {
      const result = await login(identifier, password, mode === "employee" ? identifier : undefined)
      if (result.mfaRequired) {
        setMfa(result)
        return
      }
      router.push("/")
    } catch (err: any) {
      setError(err.response?.data?.detail || t.invalid)
    } finally {
      setLoading(false)
    }
  }

  const completeLogin = () => {
    router.push("/")
    router.refresh()
  }

  const handlePasskeyLogin = async () => {
    setError("")
    setPasskeyLoading(true)
    try {
      await passkeyLogin()
      router.push("/")
    } catch (err: any) {
      if (err.message === "User cancelled") return
      setError(err.response?.data?.detail || err.message || t.passkeyFail)
    } finally {
      setPasskeyLoading(false)
    }
  }

  const redirectReason = searchParams.get("reason")

  const modeBtn = (active: boolean) =>
    `rounded-[var(--r-sm)] px-4 py-2 text-[length:var(--fs-14)] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-focus ${
      active ? "bg-surface text-ink-900 shadow-sm ring-1 ring-line" : "text-ink-500 hover:text-ink-900"
    }`

  const inputClass =
    "h-11 rounded-[var(--r-sm)] border-line bg-surface text-ink-900 placeholder:text-ink-500 focus:border-focus focus:ring-focus/20"

  return (
    <div className="relative grid min-h-screen bg-canvas text-ink-900 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]">
      {/* Brand panel: tablet and desktop only */}
      <aside className="hidden flex-col justify-between gap-8 bg-brand-700 p-10 text-surface md:flex">
        <div className="flex items-center gap-2 text-[length:var(--fs-16)] font-semibold tracking-tight">
          <span className="grid h-8 w-8 place-items-center rounded-[var(--r-sm)] bg-surface/15" aria-hidden="true">
            <Logo variant="mark" className="h-5 w-5" />
          </span>
          ZENOVA
        </div>
        <div>
          <h2 className="max-w-[18ch] text-[length:var(--fs-32)] font-bold leading-tight">{t.panelTitle}</h2>
          <p className="mt-3 max-w-[40ch] text-[length:var(--fs-14)] text-surface/80">{t.panelBody}</p>
        </div>
        <div className="flex items-center gap-2 text-[length:var(--fs-13)] text-surface/80">
          <Lock className="h-4 w-4" aria-hidden="true" />
          <span>{t.secured}</span>
        </div>
      </aside>

      {/* Form */}
      <main className="relative flex flex-col items-center justify-center px-4 py-10">
        <div className="absolute right-4 top-4 z-20 flex items-center gap-2">
          <LanguageSwitch />
          <ThemeToggle />
        </div>

        <div className="w-full max-w-[400px]">
          <section aria-labelledby="login-title" className="rounded-[var(--r-lg)] border border-line bg-surface p-6 shadow-[var(--shadow-float)] md:p-8">
            {/* Logo & title */}
            <div className="mb-6 text-center">
              {hasSchool ? (
                <>
                  <div className="mx-auto mb-4 inline-flex">
                    {school.logo_url ? (
                      <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-[var(--r-md)] border border-line bg-surface p-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={school.logo_url}
                          alt={school.name}
                          className="h-full w-full object-contain"
                          onError={(e) => {
                            ;(e.target as HTMLImageElement).style.display = "none"
                            const parent = (e.target as HTMLImageElement).parentElement
                            if (parent) {
                              const fallback = document.createElement("div")
                              fallback.className = "w-full h-full flex items-center justify-center"
                              const span = document.createElement("span")
                              span.className = "text-2xl font-bold text-brand-600"
                              span.textContent = school.name.charAt(0)
                              fallback.appendChild(span)
                              parent.appendChild(fallback)
                            }
                          }}
                        />
                      </div>
                    ) : (
                      <div className="flex h-16 w-16 items-center justify-center rounded-[var(--r-md)] bg-brand-600">
                        <Building2 className="h-8 w-8 text-surface" aria-hidden="true" />
                      </div>
                    )}
                  </div>
                  <h1 id="login-title" className="mb-1 text-[length:var(--fs-20)] font-bold tracking-tight">
                    {school.name}
                  </h1>
                  <p className="text-[length:var(--fs-14)] text-ink-500">{t.schoolSub}</p>
                </>
              ) : (
                <>
                  <div className="mx-auto mb-4 inline-flex">
                    <div className="flex h-14 w-14 items-center justify-center rounded-[var(--r-md)] bg-brand-600">
                      <Logo variant="mark" className="h-9 w-9" />
                    </div>
                  </div>
                  <h1 id="login-title" className="mb-1 text-[length:var(--fs-20)] font-bold tracking-tight">
                    {t.welcome}
                  </h1>
                  <p className="text-[length:var(--fs-14)] text-ink-500">{t.welcomeSub}</p>
                </>
              )}
            </div>

            {/* Redirect notice */}
            {redirectReason && (
              <div role="status" className="mb-5 flex items-center gap-2 rounded-[var(--r-sm)] border border-line bg-warning-bg p-3 text-[length:var(--fs-14)] font-medium text-warning">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.sessionExpired}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Mode toggle */}
              <div role="group" aria-label={t.method} className="grid grid-cols-2 gap-1 rounded-[var(--r-sm)] bg-hover p-1">
                <button type="button" onClick={() => setMode("email")} aria-pressed={mode === "email"} className={modeBtn(mode === "email")}>
                  {t.email}
                </button>
                <button type="button" onClick={() => setMode("employee")} aria-pressed={mode === "employee"} className={modeBtn(mode === "employee")}>
                  {t.employeeId}
                </button>
              </div>

              {/* Identifier */}
              <div className="space-y-1.5">
                <label htmlFor="login-identifier" className="text-[length:var(--fs-14)] font-medium text-ink-700">
                  {mode === "email" ? t.emailAddress : t.employeeId}
                </label>
                <div className="relative">
                  {mode === "email" ? (
                    <Mail className="absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-ink-500" aria-hidden="true" />
                  ) : (
                    <User className="absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-ink-500" aria-hidden="true" />
                  )}
                  <Input
                    id="login-identifier"
                    type={mode === "email" ? "email" : "text"}
                    name="email"
                    placeholder={mode === "email" ? "you@school.com" : "ZNV-XXX-XXXX"}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    className={`${inputClass} pl-10`}
                    required
                  />
                </div>
              </div>

              {/* Password */}
              <div className="space-y-1.5">
                <label htmlFor="login-password" className="text-[length:var(--fs-14)] font-medium text-ink-700">
                  {t.password}
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-ink-500" aria-hidden="true" />
                  <Input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    name="password"
                    placeholder={t.enterPassword}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`${inputClass} pl-10 pr-10`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded text-ink-500 hover:text-ink-900 focus-visible:outline-2 focus-visible:outline-focus"
                    aria-label={showPassword ? t.hidePassword : t.showPassword}
                  >
                    {showPassword ? <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" /> : <Eye className="h-[18px] w-[18px]" aria-hidden="true" />}
                  </button>
                </div>
              </div>

              {/* Error */}
              {error && (
                <div role="alert" className="flex items-center gap-2 rounded-[var(--r-sm)] border border-line bg-danger-bg p-3 text-danger">
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="text-[length:var(--fs-14)] font-medium">{error}</span>
                </div>
              )}

              {/* Submit */}
              <button
                type="submit"
                disabled={loading}
                className="h-11 w-full rounded-[var(--r-sm)] bg-brand-600 px-4 font-semibold text-surface shadow-sm transition-colors hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? (
                  <span className="flex items-center justify-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    {t.signingIn}
                  </span>
                ) : (
                  t.submit
                )}
              </button>

              {/* Divider */}
              <div className="relative my-2 flex items-center" aria-hidden="true">
                <span className="w-full border-t border-line" />
                <span className="absolute inset-x-0 mx-auto w-max bg-surface px-2 text-[length:var(--fs-12)] uppercase text-ink-500">{t.or}</span>
              </div>

              {/* Passkey */}
              <button
                type="button"
                onClick={handlePasskeyLogin}
                disabled={passkeyLoading}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-[var(--r-sm)] border border-line bg-surface px-4 font-semibold text-ink-900 transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50"
              >
                {passkeyLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    {t.authenticating}
                  </>
                ) : (
                  <>
                    <Fingerprint className="h-4 w-4" aria-hidden="true" />
                    {t.passkey}
                  </>
                )}
              </button>

              <div className="pt-1 text-center">
                <a href="/forgot-password" className="text-[length:var(--fs-14)] font-medium text-brand-600 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-focus">
                  {t.forgot}
                </a>
              </div>
            </form>
          </section>

          {/* MFA */}
          {mfa?.mfaToken && (
            <div className="mt-5 rounded-[var(--r-lg)] border border-line bg-surface p-6 shadow-[var(--shadow-float)] md:p-8">
              <MfaFlow
                mfaToken={mfa.mfaToken}
                setupRequired={mfa.mfaSetupRequired}
                onComplete={completeLogin}
                onBack={() => setMfa(null)}
                submitLabel="Verify & Sign In"
              />
            </div>
          )}

          <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-[length:var(--fs-12)] text-ink-500">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            {t.footer} • {new Date().getFullYear()} {hasSchool ? school.name : "ZENOVA"}
          </p>
        </div>
      </main>
    </div>
  )
}
