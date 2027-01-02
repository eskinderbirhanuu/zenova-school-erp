"use client"

import { useEffect, useState, type FormEvent } from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, Eye, EyeOff, KeyRound, Lock, Mail, ShieldCheck, Smartphone } from "lucide-react"
import { api } from "@/lib/api"
import { useT } from "@/lib/i18n"
import { signIn } from "@/lib/session"
import { teamByKey } from "@/lib/team-registry"
import { LanguageSwitch } from "./LanguageSwitch"
import { Banner, Button, Checkbox, CopyButton, Field, Input, cx } from "./ui"

type Step = "credentials" | "totp" | "change_password" | "mfa_setup" | "codes" | "mfa_verify"

interface TokenPayload {
  access_token: string
  next_step?: string
  recovery_codes?: string[] | null
  must_change_password?: boolean
  mfa_setup_required?: boolean
}

interface MfaSetupData {
  secret: string
  otpauth_uri: string
  qr_svg: string
}

export function LoginScreen({ team, onDone, offline }: { team?: string; onDone?: () => void; offline?: boolean }) {
  const t = useT()
  const router = useRouter()
  const teamDef = team ? teamByKey(team) : undefined
  const [step, setStep] = useState<Step>("credentials")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [code, setCode] = useState("")
  const [recoveryMode, setRecoveryMode] = useState(false)
  const [recovery, setRecovery] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [setupToken, setSetupToken] = useState("")
  const [mfa, setMfa] = useState<MfaSetupData | null>(null)
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([])
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [offlineNow, setOfflineNow] = useState(false)

  useEffect(() => {
    if (offline) setOfflineNow(true)
  }, [offline])

  const stepTitle = {
    credentials: teamDef ? t("login.teamTitle", { team: t(teamDef.nameKey) }) : t("login.signIn"),
    totp: t("login.verifyTitle"),
    change_password: t("login.newPasswordTitle"),
    mfa_setup: t("login.mfaSetupTitle"),
    codes: t("login.codesTitle"),
    mfa_verify: t("login.verifyTitle"),
  }[step]

  const stepSub = {
    credentials: teamDef ? t("login.teamSub", { team: t(teamDef.nameKey) }) : t("app.tagline"),
    totp: t("login.verifySub"),
    change_password: t("login.newPasswordSub"),
    mfa_setup: t("login.mfaSetupSub"),
    codes: t("login.codesSub"),
    mfa_verify: t("login.verifySub"),
  }[step]

  function fail(detail: string, status: number): void {
    if (status === 0) {
      setOfflineNow(true)
      setError(t("login.unreachable"))
    } else if (status === 429) {
      setError(detail)
    } else if (status === 401) {
      const lower = detail.toLowerCase()
      if (step === "credentials" && lower.includes("authenticator code required")) {
        setStep("totp")
        setError("")
        return
      }
      setError(t("login.invalid"))
    } else {
      setError(detail || t("login.genericError"))
    }
  }

  function finish(token: string): void {
    setOfflineNow(false)
    signIn(token)
    if (onDone) onDone()
    else router.push(team && teamDef ? `/team/${team}` : "/")
  }

  function routePayload(data: TokenPayload): void {
    const next = (data.next_step || "done") as Step | "done"
    if (next === "done") return finish(data.access_token)
    setSetupToken(data.access_token)
    setStep(next)
    setCode("")
    setError("")
  }

  async function submitCredentials(e?: FormEvent): Promise<void> {
    e?.preventDefault()
    setError("")
    if (!email.trim() || !password) {
      setError(t("login.invalid"))
      return
    }
    if (step === "totp") {
      if (!recoveryMode && !/^\d{6}$/.test(code.trim())) {
        setError(t("login.totpRequired"))
        return
      }
      if (recoveryMode && !recovery.trim()) {
        setError(t("login.invalid"))
        return
      }
    }
    setBusy(true)
    const res = await api<TokenPayload>("/auth/login", {
      method: "POST",
      auth: false,
      json: {
        email: email.trim(),
        password,
        team: team || undefined,
        totp_code: step === "totp" && !recoveryMode ? code.trim() : undefined,
        recovery_code: step === "totp" && recoveryMode ? recovery.trim() : undefined,
      },
    })
    setBusy(false)
    if (res.ok && res.data) {
      routePayload(res.data)
      return
    }
    if (res.status === 401) {
      const lower = res.detail.toLowerCase()
      if (lower.includes("authenticator code required")) {
        setStep("totp")
        setError("")
        return
      }
      if (lower.includes("authenticator code") || lower.includes("recovery code")) {
        setStep("totp")
        setError(lower.includes("required") ? t("login.totpRequired") : t("login.invalid"))
        return
      }
    }
    fail(res.detail, res.status)
  }

  async function submitChangePassword(e: FormEvent): Promise<void> {
    e.preventDefault()
    setError("")
    if (newPassword.length < 12) {
      setError(t("login.newPasswordHint"))
      return
    }
    if (newPassword !== confirmPassword) {
      setError(t("login.mismatch"))
      return
    }
    setBusy(true)
    const res = await api<TokenPayload>("/auth/change-password", {
      method: "POST",
      json: { current_password: password, new_password: newPassword },
      headers: { Authorization: `Bearer ${setupToken}` },
    })
    setBusy(false)
    if (res.ok && res.data) {
      setPassword(newPassword)
      routePayload(res.data)
    } else {
      fail(res.detail, res.status)
    }
  }

  // MFA setup: request the QR + secret when the step starts.
  useEffect(() => {
    if (step !== "mfa_setup" || mfa || !setupToken) return
    let alive = true
    setBusy(true)
    api<MfaSetupData>("/auth/mfa/setup", {
      method: "POST",
      headers: { Authorization: `Bearer ${setupToken}` },
    }).then((res) => {
      if (!alive) return
      setBusy(false)
      if (res.ok && res.data) setMfa(res.data)
      else fail(res.detail, res.status)
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, setupToken, mfa])

  async function submitEnroll(e: FormEvent): Promise<void> {
    e.preventDefault()
    setError("")
    if (!/^\d{6}$/.test(code.trim())) {
      setError(t("login.totpRequired"))
      return
    }
    setBusy(true)
    const res = await api<TokenPayload>("/auth/mfa/confirm", {
      method: "POST",
      json: { code: code.trim() },
      headers: { Authorization: `Bearer ${setupToken}` },
    })
    setBusy(false)
    if (res.ok && res.data) {
      setSetupToken(res.data.access_token)
      setRecoveryCodes(res.data.recovery_codes || [])
      setStep("codes")
      setSaved(false)
      setCode("")
    } else {
      fail(res.detail, res.status)
    }
  }

  async function submitVerify(e: FormEvent): Promise<void> {
    e.preventDefault()
    setError("")
    if (!recoveryMode && !/^\d{6}$/.test(code.trim())) {
      setError(t("login.totpRequired"))
      return
    }
    if (recoveryMode && !recovery.trim()) {
      setError(t("login.invalid"))
      return
    }
    setBusy(true)
    const res = await api<TokenPayload>("/auth/mfa/verify", {
      method: "POST",
      json: recoveryMode ? { recovery_code: recovery.trim() } : { totp_code: code.trim() },
      headers: { Authorization: `Bearer ${setupToken}` },
    })
    setBusy(false)
    if (res.ok && res.data) routePayload(res.data)
    else fail(res.detail, res.status)
  }

  function continueFromCodes(): void {
    if (!saved) {
      setError(t("login.codesSavedError"))
      return
    }
    finish(setupToken)
  }

  function restart(): void {
    setStep("credentials")
    setError("")
    setCode("")
    setRecovery("")
    setMfa(null)
    setSetupToken("")
    setNewPassword("")
    setConfirmPassword("")
    setRecoveryMode(false)
  }

  const logo = (
    <div className="flex items-center gap-2.5">
      <Image src="/assets/branding/zenova-logo.png" alt="ZENOVA" width={148} height={36} className="h-9 w-auto dark:hidden" priority />
      <Image src="/assets/branding/zenova-logo-dark.png" alt="ZENOVA" width={148} height={36} className="hidden h-9 w-auto dark:block" priority />
    </div>
  )

  return (
    <div className="relative flex min-h-screen bg-canvas">
      {/* Brand panel */}
      <div className="relative hidden w-[44%] flex-col justify-between overflow-hidden bg-brand-900 p-10 text-white lg:flex">
        <div className="pointer-events-none absolute inset-0 opacity-30" style={{ background: "radial-gradient(600px 400px at 20% 10%, rgba(232,163,23,0.55), transparent 60%), radial-gradient(500px 400px at 90% 90%, rgba(95,127,206,0.8), transparent 65%)" }} aria-hidden />
        <div className="relative">
          <div className="inline-flex rounded-card bg-white/95 px-4 py-2.5">
            <Image src="/assets/branding/zenova-logo.png" alt="ZENOVA" width={148} height={36} className="h-9 w-auto" priority />
          </div>
          <h2 className="mt-10 max-w-sm text-3xl font-semibold leading-tight tracking-tight">{t("app.name")}</h2>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-brand-100">{t("app.tagline")}</p>
          <ul className="mt-8 space-y-3 text-sm text-brand-100">
            <li className="flex items-center gap-2.5"><ShieldCheck className="h-4 w-4 text-gold-400" aria-hidden /> {t("cap.owner")}</li>
            <li className="flex items-center gap-2.5"><Lock className="h-4 w-4 text-gold-400" aria-hidden /> {t("login.footer")}</li>
          </ul>
        </div>
        <p className="tabular relative text-xs text-brand-200">ZENOVA · Control Center 2026</p>
      </div>

      {/* Form panel */}
      <div className="flex flex-1 flex-col">
        <div className="flex items-center justify-between px-5 py-4 sm:px-8">
          <div className="lg:hidden">{logo}</div>
          <div className="ml-auto">
            <LanguageSwitch compact />
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center px-5 pb-10 sm:px-8">
          <div className="w-full max-w-md">
            <div className="mb-6">
              <h1 className="text-2xl font-semibold tracking-tight text-ink">{stepTitle}</h1>
              <p className="mt-1.5 text-sm text-muted">{stepSub}</p>
            </div>

            {!teamDef && team ? (
              <div className="card p-6">
                <h2 className="text-lg font-semibold text-ink">{t("login.unknownTeam")}</h2>
                <p className="mt-1 text-sm text-muted">{t("login.unknownTeamBody")}</p>
                <Link href="/" className="mt-4 inline-flex text-sm font-medium text-brand-700 hover:underline">
                  {t("login.goConsole")}
                </Link>
              </div>
            ) : (
              <div className="card p-6">
                {offlineNow || error ? (
                  <Banner tone="danger" className="mb-4">
                    {error || t("login.unreachable")}
                  </Banner>
                ) : null}

                {step === "credentials" ? (
                  <form className="space-y-4" onSubmit={submitCredentials} noValidate>
                    <Field label={t("login.email")} htmlFor="login-email">
                      <div className="relative">
                        <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" aria-hidden />
                        <Input id="login-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className="pl-9" autoFocus required />
                      </div>
                    </Field>
                    <Field label={t("login.password")} htmlFor="login-password" hint={!teamDef ? t("login.totpHint") : undefined}>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" aria-hidden />
                        <Input
                          id="login-password"
                          type={showPassword ? "text" : "password"}
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="pl-9 pr-10"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? t("common.hidePassword") : t("common.showPassword")}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-subtle hover:text-ink"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
                        </button>
                      </div>
                    </Field>
                    <Button type="submit" loading={busy} className="w-full justify-center">
                      {busy ? t("login.signingIn") : t("login.signIn")}
                    </Button>
                    {!team ? (
                      <div className="flex items-center justify-between border-t border-line pt-3 text-xs text-muted">
                        <span>{t("login.ownerHint")}</span>
                        <Link href="/teams" className="font-medium text-brand-700 hover:underline">
                          {t("nav.teamsHub")}
                        </Link>
                      </div>
                    ) : (
                      <div className="border-t border-line pt-3 text-center text-xs">
                        <Link href="/" className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline">
                          <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> {t("login.useConsole")}
                        </Link>
                      </div>
                    )}
                  </form>
                ) : null}

                {step === "totp" ? (
                  <form className="space-y-4" onSubmit={submitCredentials} noValidate>
                    {recoveryMode ? (
                      <Field label={t("login.recovery")} htmlFor="login-recovery">
                        <Input id="login-recovery" value={recovery} onChange={(e) => setRecovery(e.target.value)} autoComplete="one-time-code" autoFocus />
                      </Field>
                    ) : (
                      <Field label={t("login.totp")} htmlFor="login-totp">
                        <div className="relative">
                          <Smartphone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" aria-hidden />
                          <Input
                            id="login-totp"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            maxLength={6}
                            value={code}
                            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                            className="pl-9 tracking-[0.35em]"
                            autoComplete="one-time-code"
                            autoFocus
                          />
                        </div>
                      </Field>
                    )}
                    <Button type="submit" loading={busy} className="w-full justify-center">
                      {t("login.verify")}
                    </Button>
                    <div className="flex items-center justify-between text-xs">
                      <button type="button" className="font-medium text-brand-700 hover:underline" onClick={() => { setRecoveryMode((v) => !v); setError("") }}>
                        {recoveryMode ? t("login.useAuthenticator") : t("login.useRecovery")}
                      </button>
                      <button type="button" className="inline-flex items-center gap-1 text-muted hover:text-ink" onClick={restart}>
                        <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> {t("login.backToSignIn")}
                      </button>
                    </div>
                  </form>
                ) : null}

                {step === "change_password" ? (
                  <form className="space-y-4" onSubmit={submitChangePassword} noValidate>
                    <Field label={t("login.newPassword")} htmlFor="login-new" hint={t("login.newPasswordHint")}>
                      <Input id="login-new" type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoFocus required />
                    </Field>
                    <Field label={t("login.confirmPassword")} htmlFor="login-confirm">
                      <Input id="login-confirm" type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
                    </Field>
                    <Button type="submit" loading={busy} className="w-full justify-center">
                      {t("login.savePassword")}
                    </Button>
                  </form>
                ) : null}

                {step === "mfa_setup" ? (
                  <form className="space-y-4" onSubmit={submitEnroll} noValidate>
                    <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
                      <li>{t("login.mfaStep1")}</li>
                      <li>{t("login.mfaStep2")}</li>
                      <li>{t("login.mfaStep3")}</li>
                      <li>{t("login.mfaStep4")}</li>
                    </ol>
                    {mfa ? (
                      <div className="space-y-3">
                        <div className="flex justify-center rounded-card border border-line bg-white p-3">
                          {/* The server returns a self-contained QR SVG. */}
                          <div className="h-44 w-44 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: mfa.qr_svg }} />
                        </div>
                        <div className="rounded-control border border-line bg-panel2 p-2.5">
                          <p className="text-[11px] font-medium uppercase tracking-wide text-subtle">{t("login.manualKey")}</p>
                          <div className="mt-1 flex items-center gap-2">
                            <code className="min-w-0 flex-1 break-all font-mono text-xs text-ink">{mfa.secret}</code>
                            <CopyButton value={mfa.secret} />
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="skeleton h-44 w-full" />
                    )}
                    <Field label={t("login.enrollCode")} htmlFor="login-enroll">
                      <Input
                        id="login-enroll"
                        inputMode="numeric"
                        maxLength={6}
                        value={code}
                        onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        className="tracking-[0.35em]"
                        autoComplete="one-time-code"
                        disabled={!mfa}
                      />
                    </Field>
                    <Button type="submit" loading={busy} disabled={!mfa} className="w-full justify-center">
                      {t("login.enableMfa")}
                    </Button>
                  </form>
                ) : null}

                {step === "codes" ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-2 rounded-card border border-line bg-panel2 p-3">
                      {recoveryCodes.map((c) => (
                        <code key={c} className="rounded bg-panel px-2 py-1.5 text-center font-mono text-sm text-ink">
                          {c}
                        </code>
                      ))}
                    </div>
                    <CopyButton value={recoveryCodes.join("\n")} label={t("login.copyAllCodes")} className="w-full justify-center" />
                    <Checkbox label={t("login.codesSaved")} checked={saved} onChange={setSaved} />
                    <Button onClick={continueFromCodes} className="w-full justify-center" disabled={!saved}>
                      {t("login.continue")}
                    </Button>
                  </div>
                ) : null}

                {step === "mfa_verify" ? (
                  <form className="space-y-4" onSubmit={submitVerify} noValidate>
                    {recoveryMode ? (
                      <Field label={t("login.recovery")} htmlFor="verify-recovery">
                        <Input id="verify-recovery" value={recovery} onChange={(e) => setRecovery(e.target.value)} autoFocus />
                      </Field>
                    ) : (
                      <Field label={t("login.totp")} htmlFor="verify-totp">
                        <Input
                          id="verify-totp"
                          inputMode="numeric"
                          maxLength={6}
                          value={code}
                          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                          className="tracking-[0.35em]"
                          autoComplete="one-time-code"
                          autoFocus
                        />
                      </Field>
                    )}
                    <Button type="submit" loading={busy} className="w-full justify-center">
                      {busy ? t("login.verifying") : t("login.verify")}
                    </Button>
                    <div className="text-center text-xs">
                      <button type="button" className="font-medium text-brand-700 hover:underline" onClick={() => { setRecoveryMode((v) => !v); setError("") }}>
                        {recoveryMode ? t("login.useAuthenticator") : t("login.useRecovery")}
                      </button>
                    </div>
                  </form>
                ) : null}
              </div>
            )}

            <div className="mt-5 flex items-start gap-2 text-xs text-subtle">
              <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              <p>{t("login.footer")}</p>
            </div>
            {team ? (
              <p className="mt-4 text-center text-xs text-subtle">
                <Link href={`/team/${team}`} className={cx("hover:text-ink hover:underline")}>
                  {t("ws.backToTeam")}
                </Link>
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}
