"use client"

import { FormEvent, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import Link from "next/link"
import { LanguageSwitch } from "@/app/components/LanguageSwitch"
import { pick, useLang } from "@/lib/i18n"
import { useAuth } from "@/app/hooks/useAuth"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001/api/v1"

const TEAM_TITLES: Record<string, Record<string, string>> = {
  finance: { en: "Finance", am: "ፋይናንስ", om: "Faayinaansii", ti: "ፋይናንስ" },
  printing: { en: "Printing", am: "ህትመት", om: "Maxxansaa", ti: "ሕትመት" },
  support: { en: "Support", am: "ድጋፍ", om: "Deeggarsa", ti: "ደገፍ" },
  operations: { en: "Operations", am: "ክንውን", om: "Hojii", ti: "ስራሕ" },
  sales: { en: "Sales", am: "ሽያጭ", om: "Gurgurtaa", ti: "ሽያጥ" },
  developer: { en: "Developer", am: "ገንቢ", om: "Ijaaraa", ti: "ኣማራጺ" },
  director: { en: "Director", am: "ዳይሬክተር", om: "Daayirektara", ti: "ዳይሬክተር" },
  manager: { en: "Manager", am: "ማናጀር", om: "Bulchaa", ti: "ማናጀር" },
}

const COPY = {
  en: {
    unknownTeam: "Unknown team", unknownTeamBody: "That team page does not exist.",
    goConsole: "Go to the console", portal: "ZENOVA Control Center — {team} portal",
    teamTitle: "{team} team", email: "Email", password: "Password",
    totp: "Authenticator code (6 digits)", totpFirst: " — leave empty on first login",
    invalid: "Invalid credentials", totpRequired: "Enter the 6-digit code from your authenticator app.",
    unreachable: "Cannot reach the Control Center server. Check your connection.",
    signingIn: "Signing in...", signIn: "Sign in to {team}",
    ownerHint: "Owner or admin?", useConsole: "Use the main console",
    newPasswordTitle: "Set your password", newPasswordSub: "Your one-time password must be changed before you start work.",
    newPassword: "New password", confirmPassword: "Confirm new password",
    newPasswordHint: "At least 12 characters. Use three of: lowercase, uppercase, digits, symbols.",
    savePassword: "Save password & continue", saving: "Saving…",
    mismatch: "The two new passwords do not match.",
    mfaTitle: "Set up your authenticator app", mfaSub: "Two-factor sign-in is required for Control Center staff.",
    mfaScan: "Scan this QR code with your authenticator app, or add the key manually.",
    mfaKey: "Setup key", enrollCode: "6-digit code from your app",
    enableMfa: "Verify and enable MFA",
    codesTitle: "Save your recovery codes", codesSub: "These codes are shown only once. Each code signs you in one time if you lose your phone.",
    codesSaved: "I have saved these recovery codes somewhere safe.", continue: "Continue to my dashboard",
    verifyTitle: "Two-factor verification", verifySub: "Enter the code from your authenticator app to finish signing in.",
    verify: "Verify & sign in", verifying: "Verifying…",
    useRecovery: "Use a recovery code instead", useAuthenticator: "Use authenticator code instead",
    recovery: "Recovery code", errRecovery: "Enter one of your recovery codes.",
    errTotp: "Enter the 6-digit code from your authenticator app.",
    errCodesSaved: "Confirm that you saved the recovery codes to continue.",
    errSetup: "Could not start authenticator setup.",
    errPassword: "Could not change the password.", errEnableMfa: "Could not enable MFA.", errVerify: "Verification failed.",
  },
  am: {
    unknownTeam: "ያልታወቀ ቡድን", unknownTeamBody: "ይህ የቡድን ገጽ የለም።",
    goConsole: "ወደ ማዕከሉ ይሂዱ", portal: "ZENOVA የቁጥጥር ማዕከል — የ{team} ፖርታል",
    teamTitle: "የ{team} ቡድን", email: "ኢሜይል", password: "የይለፍ ቃል",
    totp: "የአረጋጋጭ ኮድ (6 አሃዝ)", totpFirst: " — በመጀመሪያ መግቢያ ባዶ ይተውት",
    invalid: "የተሳሳተ መረጃ", totpRequired: "ከአረጋጋጭ መተግበሪያዎ የተገኘውን ባለ 6 አሃዝ ኮድ ያስገቡ።",
    unreachable: "የቁጥጥር ማዕከል አገልጋዩ ላይደረስበት አይቻልም። ግንኙነትዎን ያረጋግጡ።",
    signingIn: "በመግባት ላይ...", signIn: "ወደ {team} ይግቡ",
    ownerHint: "ባለቤት ወይም አስተዳዳሪ?", useConsole: "ዋናውን ማዕከል ይጠቀሙ",
    newPasswordTitle: "የይለፍ ቃልዎን ያስገቡ", newPasswordSub: "ሥራ ከመጀመርዎ በፊት የአንድ ጊዜ የይለፍ ቃልዎን መቀየር አለብዎት።",
    newPassword: "አዲስ የይለፍ ቃል", confirmPassword: "አዲሱን የይለፍ ቃል ያረጋግጡ",
    newPasswordHint: "ቢያንስ 12 ቁምፊዎች። ከእነዚህ ሦስቱን ይጠቀሙ፦ ትንንሽ ፊደላት፣ ትልልቅ ፊደላት፣ ቁጥሮች፣ ምልክቶች።",
    savePassword: "የይለፍ ቃል አስቀምጥና ቀጥል", saving: "በማስቀመጥ ላይ…",
    mismatch: "ሁለቱም አዲስ የይለፍ ቃላት አይመሳሰሉም።",
    mfaTitle: "የአረጋጋጭ መተግበሪያዎን ያዋቅሩ", mfaSub: "ለማዕከሉ ሰራተኞች ባለሁለት ደረጃ መግቢያ ያስፈልጋል።",
    mfaScan: "ይህን QR ኮድ በአረጋጋጭ መተግበሪያዎ ይቃኙ፣ ወይም ቁልፉን በእጅ ያስገቡ።",
    mfaKey: "የማዋቀሪያ ቁልፍ", enrollCode: "ከመተግበሪያዎ የመጣ ባለ 6 አሃዝ ኮድ",
    enableMfa: "አረጋግጥና MFA አንቃ",
    codesTitle: "የድጋፍ ኮዶችዎን ያስቀምጡ", codesSub: "እነዚህ ኮዶች አንድ ጊዜ ብቻ ይታያሉ። ስልክዎን ካጡ እያንዳንዱ ኮድ አንድ ጊዜ ያስገባዎታል።",
    codesSaved: "እነዚህን የድጋፍ ኮዶች በአስተማማኝ ቦታ አስቀምጫለሁ።", continue: "ወደ ዳሽቦርድ ይቀጥሉ",
    verifyTitle: "ባለሁለት ደረጃ ማረጋገጫ", verifySub: "መግባቱን ለመጨረስ ከአረጋጋጭ መተግበሪያዎ የተገኘውን ኮድ ያስገቡ።",
    verify: "አረጋግጥና ግባ", verifying: "በማረጋገጥ ላይ…",
    useRecovery: "በድጋፍ ኮድ ይግቡ", useAuthenticator: "በአረጋጋጭ ኮድ ይግቡ",
    recovery: "የድጋፍ ኮድ", errRecovery: "ከድጋፍ ኮዶችዎ አንዱን ያስገቡ።",
    errTotp: "ከአረጋጋጭ መተግበሪያዎ የተገኘውን ባለ 6 አሃዝ ኮድ ያስገቡ።",
    errCodesSaved: "ለመቀጠል የድጋፍ ኮዶቹን ማስቀመጥዎን ያረጋግጡ።",
    errSetup: "የአረጋጋጭ ማዋቀር አልተጀመረም።",
    errPassword: "የይለፍ ቃሉን መቀየር አልተሳካም።", errEnableMfa: "MFA ማንቃት አልተሳካም።", errVerify: "ማረጋገጫ አልተሳካም።",
  },
  om: {
    unknownTeam: "Gareen hin beekamu", unknownTeamBody: "Fuulli garee sanaa hin jiru.",
    goConsole: "Gara giddu-galaatti deemi", portal: "ZENOVA Giddu-gala To'annoo — portaalii {team}",
    teamTitle: "Garee {team}", email: "Imeelii", password: "Jecha Darbii",
    totp: "Koodii mirkaneessaa (lakkoofsa 6)", totpFirst: " — yeroo jalqabaaf duwwaa dhiisi",
    invalid: "Odeeffannoon dogoggoraa", totpRequired: "Koodii lakkoofsa 6 app mirkaneessaa keessan irraa galchaa.",
    unreachable: "Seervara giddu-gala to'annoo hin dhaqqabamu. Walitti hidhamiinsa keessan ilaalaa.",
    signingIn: "Seenaa jira...", signIn: "Gara {team} seeni",
    ownerHint: "Abbaa yookaan bulchaa?", useConsole: "Giddu-gala murameessa fayyadami",
    newPasswordTitle: "Jecha darbii keessan galchaa", newPasswordSub: "Hojii jalqabuu keessan dura jecha darbii yeroo tokkoo jijjiiramuu qaba.",
    newPassword: "Jecha darbii haaraa", confirmPassword: "Jecha darbii haaraa mirkaneessi",
    newPasswordHint: "Yoo xiqqaate arfaa 12. Sadii kanneen irraa fayyadami: qubee xiqqaa, qubee guddaa, lakkoofsa, mallattoo.",
    savePassword: "Jecha darbii olkaa'i itti fufi", saving: "Olkaa'aa jira…",
    mismatch: "Jechoonni darbii haaraa lamaan hin wal fakkaatanu.",
    mfaTitle: "App mirkaneessaa keessan qindeessaa", mfaSub: "Hojjettoota giddu-galaaf mirkaneessiinsa sadarkaa lamaa barbaachisa.",
    mfaScan: "Koodii QR kana app mirkaneessaa keessaniin iskaani, yookaan furtuu harkaan galchaa.",
    mfaKey: "Furtuu qindaa'inaa", enrollCode: "Koodii lakkoofsa 6 app keessan irraa",
    enableMfa: "Mirkaneessiitii MFA bansi",
    codesTitle: "Koodiiwwan deeggarsaa keessan olkaa'aa", codesSub: "Koodiiwwan kunniin yeroo tokko qofa mul'atu. Bilbila keessan yoo dhabdan koodiin tokko yeroo tokko isin seenchisa.",
    codesSaved: "Koodiiwwan deeggarsaa kanaa iddoo amansiisaa ta'eetti olkaa'eera.", continue: "Gara daashboordii kootti itti fufi",
    verifyTitle: "Mirkaneessiinsa sadarkaa lamaa", verifySub: "Seensa xumuruuf koodii app mirkaneessaa keessan irraa galchaa.",
    verify: "Mirkaneessiitii seeni", verifying: "Mirkaneessaa jira…",
    useRecovery: "Koodii deeggarsaatiin seeni", useAuthenticator: "Koodii mirkaneessaatiin seeni",
    recovery: "Koodii deeggarsaa", errRecovery: "Koodiiwwan deeggarsaa keessan keessaa tokko galchaa.",
    errTotp: "Koodii lakkoofsa 6 app mirkaneessaa keessan irraa galchaa.",
    errCodesSaved: "Itti fufuuf koodiiwwan deeggarsaa olkaa'uun keessan mirkaneessaa.",
    errSetup: "Qindaa'ina mirkaneessaa hin jalqabne.",
    errPassword: "Jecha darbii jijjiiruu hin dandeenye.", errEnableMfa: "MFA bunsuu hin dandeenye.", errVerify: "Mirkaneessuun hin milkoofne.",
  },
  ti: {
    unknownTeam: "ዘይተፈልጠ ጋንታ", unknownTeamBody: "እቲ ገጽ ናይቲ ጋንታ ኣይፈልጥን እዩ።",
    goConsole: "ናብ ማእከል ኪድ", portal: "ZENOVA ማእከል ቁጽጽር — ፖርታል {team}",
    teamTitle: "ጋንታ {team}", email: "ኢመይል", password: "ቃል መእተዊ",
    totp: "ኮድ መረጋገጺ (6 ኣሃዝ)", totpFirst: " — ኣብ ቀዳማይ ኣተዓባብያ ባዶ ግበሮ",
    invalid: "ዘይቅኑዕ መረዳእታ", totpRequired: "ካብ ኣፕሊከሽን መረጋገጺኻ ናይ 6 ኣሃዝ ኮድ ኣእቱ።",
    unreachable: "ናብ ሰርቨር ማእከል ቁጽጽር ምብጻሕ ኣይተኻእለን። ትስሕርትካ ኣረጋግጽ።",
    signingIn: "ኣብ ምእታው ኣሎ...", signIn: "ናብ {team} ኣእቱ",
    ownerHint: "ባለቤት ወይ ኣዳማይስትራተር?", useConsole: "ቀንዲ ማእከል ተጠቐም",
    newPasswordTitle: "ቃል መእተዊኻ ኣስፍር", newPasswordSub: "ስራሕ ቅድሚ ምጅማርካ ናይ ሓደ ግዜ ቃል መእተዊኻ ክቕየር ኣለዎ።",
    newPassword: "ሓድሽ ቃል መእተዊ", confirmPassword: "ሓድሽ ቃል መእተዊ ኣረጋግጽ",
    newPasswordHint: "ውሑድ ናይ 12 ፊደላት። ካብዞም ሰለስተ ተጠቐም፦ ንኡሳን ፊደላት፣ ዓበይቲ ፊደላት፣ ቁጽርታት፣ ምልክታት።",
    savePassword: "ቃል መእተዊ ኣቐምጥን ቀጽልን", saving: "ኣብ ምቕማጥ ኣሎ…",
    mismatch: "እቶም ክልተ ሓደሽቲ ቃላት መእተዊ ኣይመሳሰሉን።",
    mfaTitle: "ኣፕሊከሽን መረጋገጺኻ ኣዳሉ", mfaSub: "ንሰራሕተኛታት ማእከል ቁጽጽር ክልተ ደረጃ መእተዊ የድሊ።",
    mfaScan: "እዚ QR ኮድ ብኣፕሊከሽን መረጋገጺኻ ስካን ግበሮ፣ ወይ ቁልፊ ብኢድ ኣእቱ።",
    mfaKey: "ቁልፊ ምድላው", enrollCode: "ካብ ኣፕሊከሽንካ ናይ 6 ኣሃዝ ኮድ",
    enableMfa: "ኣረጋግጽን MFA ኣንቅሕን",
    codesTitle: "ኮድታት ደገፍካ ኣቐምጥ", codesSub: "እዞም ኮድታት ሓንሳብ ጥራይ ይረኣዩ። ስልክኻ እንተ ጠፊኡ ነፍሲ ወከፍ ኮድ ሓንሳብ ከስእለካ ይኽእል።",
    codesSaved: "እዞም ኮድታት ደገፍ ኣብ ውሑስ ቦታ ኣቐሚጠ ኣለኹ።", continue: "ናብ ዳሽቦርድ ቀጽል",
    verifyTitle: "ክልተ ደረጃ መረጋገጺ", verifySub: "መእተዊ ንምውዳእ ካብ ኣፕሊከሽን መረጋገጺኻ ዝመጸ ኮድ ኣእቱ።",
    verify: "ኣረጋግጽን እቶን", verifying: "ኣብ ምረጋገጽ ኣሎ…",
    useRecovery: "ብኮድ ደገፍ እቶ", useAuthenticator: "ብኮድ መረጋገጺ እቶ",
    recovery: "ኮድ ደገፍ", errRecovery: "ካብ ኮድታት ደገፍካ ሓደ ኣእቱ።",
    errTotp: "ካብ ኣፕሊከሽን መረጋገጺኻ ናይ 6 ኣሃዝ ኮድ ኣእቱ።",
    errCodesSaved: "ንምቕጻል ኮድታት ደገፍ ከም ዝቐመጥካ ኣረጋግጽ።",
    errSetup: "ምድላው መረጋገጺ ኣይተጀመረን።",
    errPassword: "ቃል መእተዊ ምቕያር ኣይተኻእለን።", errEnableMfa: "MFA ምንቅሓት ኣይተኻእለን።", errVerify: "ምርጋገጽ ኣይተኻእለን።",
  },
}

type Step = "login" | "change_password" | "mfa_setup" | "recovery_codes" | "mfa_verify"

interface MfaSetupData {
  secret: string
  otpauth_uri: string
  qr_svg?: string
}

/**
 * Team login entry. Same hardened flow as the main console (password, then
 * MFA), but the request carries the team so an account of another team is
 * refused with the same message as a wrong password. A newly hired employee
 * completes the whole first-login flow here and lands on their team dashboard.
 */
export default function TeamLoginPage() {
  const params = useParams<{ team: string }>()
  const router = useRouter()
  const team = String(params?.team || "").toLowerCase()
  const title = TEAM_TITLES[team]
  const { changePassword, mfaSetup, mfaConfirm, mfaVerify, completeLogin } = useAuth()

  const [step, setStep] = useState<Step>("login")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [totp, setTotp] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [needsTotp, setNeedsTotp] = useState(false)
  const [setupToken, setSetupToken] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [mfa, setMfa] = useState<MfaSetupData | null>(null)
  const [enrollCode, setEnrollCode] = useState("")
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([])
  const [codesSaved, setCodesSaved] = useState(false)
  const [verifyCode, setVerifyCode] = useState("")
  const [useRecovery, setUseRecovery] = useState(false)
  const [recoveryInput, setRecoveryInput] = useState("")
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const teamName = title ? (TEAM_TITLES[team]?.[lang] ?? title) : ""

  if (!title) {
    return (
      <main className="mx-auto max-w-md p-8">
        <h1 className="text-xl font-semibold">{t.unknownTeam}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t.unknownTeamBody} <Link className="underline" href="/">{t.goConsole}</Link>
        </p>
      </main>
    )
  }

  const finish = (token: string) => {
    completeLogin(token)
    router.push(`/team/${team}`)
  }

  const startMfaEnrollment = async (token: string) => {
    const res = await mfaSetup(token)
    if (!res.ok || !res.data) {
      setError(res.error || t.errSetup)
      return
    }
    setMfa({
      secret: res.data.secret,
      otpauth_uri: res.data.otpauth_uri,
      qr_svg: res.data.qr_svg || "",
    })
    setEnrollCode("")
    setStep("mfa_setup")
  }

  const submitLogin = async (e: FormEvent) => {
    e.preventDefault()
    setError("")
    setBusy(true)
    try {
      const res = await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          team,
          totp_code: totp || undefined,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const detail = typeof data?.detail === "string" ? data.detail : t.invalid
        if (/authenticator code required/i.test(detail)) {
          setNeedsTotp(true)
          setError(t.totpRequired)
        } else {
          setError(detail)
        }
        return
      }
      const next = data?.next_step || "done"
      if (next === "done") {
        if (data?.access_token) finish(data.access_token)
        return
      }
      const token = data?.access_token || ""
      setSetupToken(token)
      if (next === "change_password") {
        setStep("change_password")
      } else if (next === "mfa_setup") {
        await startMfaEnrollment(token)
      } else if (next === "mfa_verify") {
        setStep("mfa_verify")
      }
    } catch {
      setError(t.unreachable)
    } finally {
      setBusy(false)
    }
  }

  const submitChangePassword = async (e: FormEvent) => {
    e.preventDefault()
    setError("")
    if (newPassword !== confirmPassword) {
      setError(t.mismatch)
      return
    }
    setBusy(true)
    const res = await changePassword(setupToken, password, newPassword)
    setBusy(false)
    if (!res.ok) {
      setError(res.error || t.errPassword)
      return
    }
    const token = res.token || setupToken
    setSetupToken(token)
    if (res.nextStep === "done") {
      finish(token)
      return
    }
    if (res.nextStep === "mfa_verify") {
      setStep("mfa_verify")
      return
    }
    await startMfaEnrollment(token)
  }

  const submitMfaConfirm = async (e: FormEvent) => {
    e.preventDefault()
    setError("")
    if (!/^\d{6}$/.test(enrollCode.trim())) {
      setError(t.errTotp)
      return
    }
    setBusy(true)
    const res = await mfaConfirm(setupToken, enrollCode.trim())
    setBusy(false)
    if (!res.ok) {
      setError(res.error || t.errEnableMfa)
      return
    }
    setRecoveryCodes(res.data?.recovery_codes || [])
    setSetupToken(res.token || setupToken)
    setCodesSaved(false)
    setStep("recovery_codes")
  }

  const submitRecoveryDone = () => {
    if (!codesSaved) {
      setError(t.errCodesSaved)
      return
    }
    setError("")
    finish(setupToken)
  }

  const submitMfaVerify = async (e: FormEvent) => {
    e.preventDefault()
    setError("")
    setBusy(true)
    const res = await mfaVerify(
      setupToken,
      useRecovery ? undefined : verifyCode.trim(),
      useRecovery ? recoveryInput : undefined,
    )
    setBusy(false)
    if (!res.ok) {
      setError(res.error || t.errVerify)
      return
    }
    finish(res.token || setupToken)
  }

  const errorLine = error && (
    <p role="alert" className="text-sm text-red-600">{error}</p>
  )

  const qrSrc = mfa?.qr_svg ? `data:image/svg+xml;utf8,${encodeURIComponent(mfa.qr_svg)}` : ""

  return (
    <main className="mx-auto max-w-md p-8">
      <div className="mb-4 flex justify-end"><LanguageSwitch /></div>
      <h1 className="text-2xl font-semibold">{t.teamTitle.replace("{team}", teamName)}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t.portal.replace("{team}", teamName)}</p>

      {step === "login" && (
        <form onSubmit={submitLogin} className="mt-6 space-y-4">
          <label className="block text-sm font-medium" htmlFor="team-email">
            {t.email}
            <input
              id="team-email"
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
            />
          </label>

          <label className="block text-sm font-medium" htmlFor="team-password">
            {t.password}
            <input
              id="team-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
            />
          </label>

          <label className="block text-sm font-medium" htmlFor="team-totp">
            {t.totp}{needsTotp ? "" : t.totpFirst}
            <input
              id="team-totp"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={totp}
              onChange={(e) => setTotp(e.target.value)}
              className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
            />
          </label>

          {errorLine}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {busy ? t.signingIn : t.signIn.replace("{team}", teamName)}
          </button>
        </form>
      )}

      {step === "change_password" && (
        <form onSubmit={submitChangePassword} className="mt-6 space-y-4">
          <div>
            <h2 className="text-lg font-semibold">{t.newPasswordTitle}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t.newPasswordSub}</p>
          </div>
          <label className="block text-sm font-medium" htmlFor="team-new-password">
            {t.newPassword}
            <input
              id="team-new-password"
              type="password"
              required
              autoComplete="new-password"
              placeholder={t.newPasswordHint}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm font-medium" htmlFor="team-confirm-password">
            {t.confirmPassword}
            <input
              id="team-confirm-password"
              type="password"
              required
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
            />
          </label>
          {errorLine}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {busy ? t.saving : t.savePassword}
          </button>
        </form>
      )}

      {step === "mfa_setup" && mfa && (
        <form onSubmit={submitMfaConfirm} className="mt-6 space-y-4">
          <div>
            <h2 className="text-lg font-semibold">{t.mfaTitle}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t.mfaSub}</p>
            <p className="mt-2 text-sm text-muted-foreground">{t.mfaScan}</p>
          </div>
          {qrSrc && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qrSrc} alt={t.mfaTitle} className="mx-auto h-44 w-44" />
          )}
          <p className="break-all rounded-md border bg-slate-50 p-2 font-mono text-xs dark:bg-slate-800">
            <span className="mr-2 font-sans text-muted-foreground">{t.mfaKey}:</span>
            {mfa.secret}
          </p>
          <label className="block text-sm font-medium" htmlFor="team-enroll-code">
            {t.enrollCode}
            <input
              id="team-enroll-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={enrollCode}
              onChange={(e) => setEnrollCode(e.target.value.replace(/\D/g, ""))}
              className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
            />
          </label>
          {errorLine}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {t.enableMfa}
          </button>
        </form>
      )}

      {step === "recovery_codes" && (
        <div className="mt-6 space-y-4">
          <div>
            <h2 className="text-lg font-semibold">{t.codesTitle}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t.codesSub}</p>
          </div>
          <ul className="grid grid-cols-2 gap-1 rounded-md border bg-slate-50 p-3 font-mono text-sm dark:bg-slate-800">
            {recoveryCodes.map((code) => (
              <li key={code}>{code}</li>
            ))}
          </ul>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={codesSaved}
              onChange={(e) => setCodesSaved(e.target.checked)}
              className="mt-0.5"
            />
            <span>{t.codesSaved}</span>
          </label>
          {errorLine}
          <button
            type="button"
            onClick={submitRecoveryDone}
            className="w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            {t.continue}
          </button>
        </div>
      )}

      {step === "mfa_verify" && (
        <form onSubmit={submitMfaVerify} className="mt-6 space-y-4">
          <div>
            <h2 className="text-lg font-semibold">{t.verifyTitle}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t.verifySub}</p>
          </div>
          {useRecovery ? (
            <label className="block text-sm font-medium" htmlFor="team-verify-recovery">
              {t.recovery}
              <input
                id="team-verify-recovery"
                autoComplete="off"
                value={recoveryInput}
                onChange={(e) => setRecoveryInput(e.target.value.toUpperCase())}
                className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
              />
            </label>
          ) : (
            <label className="block text-sm font-medium" htmlFor="team-verify-code">
              {t.totp}
              <input
                id="team-verify-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, ""))}
                className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
              />
            </label>
          )}
          <button
            type="button"
            className="text-xs underline text-muted-foreground"
            onClick={() => { setUseRecovery((v) => !v); setError("") }}
          >
            {useRecovery ? t.useAuthenticator : t.useRecovery}
          </button>
          {errorLine}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {busy ? t.verifying : t.verify}
          </button>
        </form>
      )}

      {step === "login" && (
        <p className="mt-4 text-xs text-muted-foreground">
          {t.ownerHint} <Link className="underline" href="/">{t.useConsole}</Link>.
        </p>
      )}
    </main>
  )
}
