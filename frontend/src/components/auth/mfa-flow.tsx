"use client"

import { useState, useEffect, useRef } from "react"
import { QRCodeCanvas } from "qrcode.react"
import { useAuth } from "@/services/auth-context"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Copy, Check, ShieldAlert, Smartphone, KeyRound, Loader2 } from "lucide-react"
import { toast } from "@/hooks/use-toast"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    verify: "Verify",
    startFailed: "Could not start MFA setup. Please try again.",
    invalidCode: "Invalid verification code. Please try again.",
    signInFailed: "MFA enabled, but sign-in failed. Please log in again.",
    copySecretFailed: "Could not copy secret",
    tryAgain: "Try again",
    preparing: "Preparing two-factor authentication...",
    backToLogin: "Back to login",
    enabledTitle: "Two-factor authentication is now enabled.",
    codesHint: "Save these backup codes somewhere safe. Each code works only once.",
    backupCodes: "Backup codes",
    continue: "Continue",
    setupTitle: "Set up two-factor authentication",
    setupHint: "Scan the QR code with your authenticator app, or enter the secret manually.",
    copied: "Copied",
    copy: "Copy",
    enterCode: "Enter the 6-digit code",
    authCode: "Authentication code",
  },
  am: {
    verify: "አረጋግጥ",
    startFailed: "የMFA ማዋቀር ማስጀመር አልተቻለም። እባክዎ እንደገና ይሞክሩ።",
    invalidCode: "ልክ ያልሆነ የማረጋገጫ ኮድ። እባክዎ እንደገና ይሞክሩ።",
    signInFailed: "MFA ተነቅቷል፣ ግን መግባት አልተሳካም። እባክዎ እንደገና ይግቡ።",
    copySecretFailed: "ምስጢሩን መቅዳት አልተቻለም",
    tryAgain: "እንደገና ይሞክሩ",
    preparing: "ባለሁለት ደረጃ ማረጋገጫ በመዘጋጀት ላይ...",
    backToLogin: "ወደ መግቢያ ተመለስ",
    enabledTitle: "ባለሁለት ደረጃ ማረጋገጫ አሁን ተነቅቷል።",
    codesHint: "እነዚህን የመጠባበቂያ ኮዶች በደህንነቱ የተጠበቀ ቦታ ያስቀምጡ። እያንዳንዱ ኮድ አንድ ጊዜ ብቻ ይሰራል።",
    backupCodes: "የመጠባበቂያ ኮዶች",
    continue: "ቀጥል",
    setupTitle: "ባለሁለት ደረጃ ማረጋገጫን ያዋቅሩ",
    setupHint: "QR ኮዱን በማረጋገጫ መተግበሪያዎ ይስካኑ፣ ወይም ምስጢሩን በእጅ ያስገቡ።",
    copied: "ተቀድቷል",
    copy: "ቅዳ",
    enterCode: "ባለ 6 አሃዝ ኮዱን ያስገቡ",
    authCode: "የማረጋገጫ ኮድ",
  },
  om: {
    verify: "Mirkaneessi",
    startFailed: "Qindaa'ina MFA jalqabuu hin dandeenye. Maaloo irra deebi'ii yaali.",
    invalidCode: "Koodiin mirkaneessaa sirrii hin taane. Maaloo irra deebi'ii yaali.",
    signInFailed: "MFA banameera, garuu seenuun hin milkoofne. Maaloo irra deebi'ii seeni.",
    copySecretFailed: "Iccitii waraabuu hin dandeenye",
    tryAgain: "Irra deebi'ii yaali",
    preparing: "Mirkaneessaa sadarkaa lamaa qopheessaa jira...",
    backToLogin: "Gara seenuutti deebi'i",
    enabledTitle: "Mirkaneessaan sadarkaa lamaa amma banameera.",
    codesHint: "Koodiiwwan kuusaa dabalataa kana bakka nagaa keessa olkaa'i. Koodiin tokko yeroo tokko qofa hojjeta.",
    backupCodes: "Koodiiwwan kuusaa dabalataa",
    continue: "Itti fufi",
    setupTitle: "Mirkaneessaa sadarkaa lamaa qindeessi",
    setupHint: "Koodii QR isaa appilikeeshinii mirkaneessaa keetiin iskaani, yookaan iccitii harkaan galchi.",
    copied: "Waraabameera",
    copy: "Waraabi",
    enterCode: "Koodii lakkoofsa 6 galchi",
    authCode: "Koodii mirkaneessaa",
  },
  ti: {
    verify: "ኣረጋግጽ",
    startFailed: "ምድላው MFA ክጅምር ኣይተኻእለን። በጃኻ እንደገና ፈትን።",
    invalidCode: "ዘይቅኑዕ ኮድ መረጋገጺ። በጃኻ እንደገና ፈትን።",
    signInFailed: "MFA ተኸፊቱ እዩ፣ ግን ምእታው ኣይተዓወተን። በጃኻ እንደገና ኣእቱ።",
    copySecretFailed: "እቲ ምስጢር ክቕዳሕ ኣይተኻእለን",
    tryAgain: "እንደገና ፈትን",
    preparing: "ክልተ-ደረጃ መረጋገጺ ይዳለወል...",
    backToLogin: "ናብ ምእታው ተመለስ",
    enabledTitle: "ክልተ-ደረጃ መረጋገጺ ሕጂ ተኸፊቱ ኣሎ።",
    codesHint: "እዞም ኮዳት መባእታ ኣብ ውሑስ ቦታ ዓቅቦም። ነፍሲ ወከፍ ኮድ ሓደ ግዜ ጥራይ ይሰርሕ።",
    backupCodes: "ኮዳት መባእታ",
    continue: "ቀጽል",
    setupTitle: "ክልተ-ደረጃ መረጋገጺ ኣዳሉ",
    setupHint: "እቲ ኮድ QR ብኣፕሊከሽን መረጋገጺኻ ስካን ግበሮ፣ ወይ እቲ ምስጢር ብኢድ ኣእቱ።",
    copied: "ተቐዲሑ",
    copy: "ቕዳሕ",
    enterCode: "እቲ ናይ 6 ኣሃዝ ኮድ ኣእቱ",
    authCode: "ኮድ መረጋገጺ",
  },
}

interface MfaFlowProps {
  mfaToken: string
  setupRequired: boolean
  onComplete: () => void
  onBack?: () => void
  /** Custom submit label for the code form (e.g. "Sign In") */
  submitLabel?: string
}

/**
 * Handles both MFA paths after a successful password login:
 *  - setupRequired: role demands MFA but it isn't enabled yet — generate a
 *    TOTP secret, render a QR code, verify a 6-digit code, surface backup
 *    codes, then complete the login.
 *  - setupRequired false: MFA already enabled — just verify a 6-digit code.
 */
export function MfaFlow({ mfaToken, setupRequired, onComplete, onBack, submitLabel }: MfaFlowProps) {
  const { mfaBootstrapSetup, mfaBootstrapVerify, mfaLogin } = useAuth()
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [phase, setPhase] = useState<"load" | "setup" | "verify" | "codes">(
    setupRequired ? "load" : "verify",
  )
  const [secret, setSecret] = useState("")
  const [qrUrl, setQrUrl] = useState("")
  const [code, setCode] = useState("")
  const [backupCodes, setBackupCodes] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [copied, setCopied] = useState(false)
  const [setupAttempt, setSetupAttempt] = useState(0)
  // A11Y-4: the backup-codes view is the one-time moment to secure the
  // account, so it must take focus and be announced when it appears. The flow
  // renders inline on the login card (not inside a modal), so a full modal
  // focus trap is intentionally NOT applied — Escape returns to the login.
  const codesRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (phase === "codes") codesRef.current?.focus()
  }, [phase])

  // Escape returns to the login card. Declared above every early return so the
  // hook order stays stable across phases (a hook after a conditional return is
  // a Rules-of-Hooks violation and desynchronises React's hook list).
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && onBack) {
        onBack()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [onBack, phase])

  useEffect(() => {
    if (!setupRequired || phase !== "load") return
    let cancelled = false
    mfaBootstrapSetup(mfaToken)
      .then((res) => {
        if (cancelled) return
        setSecret(res.secret)
        setQrUrl(res.qr_code_url)
        setPhase("setup")
      })
      .catch(() => {
        if (!cancelled) setError(t.startFailed)
      })
    return () => {
      cancelled = true
    }
  }, [setupRequired, mfaToken, phase, mfaBootstrapSetup, setupAttempt])

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault()
    if (code.length !== 6) return
    setError("")
    setLoading(true)
    try {
      if (setupRequired) {
        const codes = await mfaBootstrapVerify(mfaToken, code)
        setBackupCodes(codes)
        setPhase("codes")
      } else {
        await mfaLogin(mfaToken, code)
        onComplete()
      }
    } catch (err: any) {
      setError(err.response?.data?.detail || t.invalidCode)
    } finally {
      setLoading(false)
    }
  }

  const finish = async () => {
    setLoading(true)
    setError("")
    try {
      // MFA is now enabled; complete the two-step login.
      await mfaLogin(mfaToken, code)
      onComplete()
    } catch {
      setError(t.signInFailed)
    } finally {
      setLoading(false)
    }
  }

  const copySecret = async () => {
    try {
      await navigator.clipboard.writeText(secret)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast({ title: t.copySecretFailed, variant: "destructive" })
    }
  }

  if (phase === "load") {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-8">
        {error ? (
          <>
            <p role="alert" className="text-sm text-destructive">{error}</p>
            <Button type="button" onClick={() => { setError(""); setSetupAttempt((attempt) => attempt + 1) }}>
              {t.tryAgain}
            </Button>
          </>
        ) : (
          <>
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">{t.preparing}</p>
          </>
        )}
        {onBack && <Button type="button" variant="ghost" onClick={onBack}>{t.backToLogin}</Button>}
      </div>
    )
  }

  if (phase === "codes") {
    return (
      <div
        ref={codesRef}
        tabIndex={-1}
        aria-live="polite"
        className="space-y-4 outline-none focus-visible:outline-2 focus-visible:outline-primary"
      >
        <div className="flex items-start gap-3 rounded-lg border border-green-200 bg-green-50 p-4 dark:border-green-900 dark:bg-green-950/30">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-green-600" />
          <div className="text-sm text-green-800 dark:text-green-200">
            <p className="font-semibold">{t.enabledTitle}</p>
            <p className="mt-1">{t.codesHint}</p>
          </div>
        </div>
        <ul className="grid grid-cols-2 gap-2" aria-label={t.backupCodes}>
          {backupCodes.map((c) => (
            <li
              key={c}
              className="rounded-md bg-muted px-2 py-1.5 text-center text-xs font-mono tracking-wider"
            >
              {c}
            </li>
          ))}
        </ul>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button className="w-full" onClick={finish} disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : t.continue}
        </Button>
        {error && onBack && (
          <Button type="button" variant="ghost" className="w-full" onClick={onBack} disabled={loading}>
            {t.backToLogin}
          </Button>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {setupRequired && phase === "setup" && (
        <>
          <div className="flex items-start gap-3 rounded-lg border border-indigo-200 bg-indigo-50 p-4 dark:border-indigo-900 dark:bg-indigo-950/30">
            <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
            <div className="text-sm text-indigo-800 dark:text-indigo-200">
              <p className="font-semibold">{t.setupTitle}</p>
              <p className="mt-1">
                {t.setupHint}
              </p>
            </div>
          </div>
          <div className="flex justify-center py-2">
            <div className="rounded-xl border bg-white p-3">
              <QRCodeCanvas value={qrUrl || "otpauth://placeholder"} size={176} level="M" />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/50 px-3 py-2">
            <code className="font-mono text-sm tracking-widest">{secret}</code>
            <Button type="button" variant="ghost" size="sm" onClick={copySecret}>
              {copied ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
              <span className="ml-1 text-xs">{copied ? t.copied : t.copy}</span>
            </Button>
          </div>
        </>
      )}

      <form onSubmit={handleVerify} className="space-y-3">
        <div>
          <label className="text-sm font-medium text-foreground">
            {setupRequired ? t.enterCode : t.authCode}
          </label>
          <Input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            className="mt-1.5 text-center font-mono text-lg tracking-[0.5em]"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            disabled={loading}
            required
          />
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full" disabled={loading || code.length !== 6}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : submitLabel ?? t.verify}
        </Button>
        {onBack && (
          <Button type="button" variant="ghost" className="w-full" onClick={onBack} disabled={loading}>
            <KeyRound className="mr-2 h-4 w-4" />
            {t.backToLogin}
          </Button>
        )}
      </form>
    </div>
  )
}
