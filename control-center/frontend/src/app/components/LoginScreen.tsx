"use client"

import { FormEvent, useState } from "react"
import { Eye, EyeOff, KeyRound, Smartphone, ShieldCheck, Copy, Check } from "lucide-react"
import { useAuth } from "@/app/hooks/useAuth"
import { useToast } from "./Toast"
import { LanguageSwitch } from "./LanguageSwitch"
import { BuildStamp } from "./BuildStamp"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "ZENOVA Control Center",
    tagline: "Central administration for schools, licenses, and monitoring",
    email: "Email",
    password: "Password",
    totp: "Authenticator code (6 digits)",
    recovery: "Recovery code",
    useRecovery: "Use a recovery code instead",
    useAuthenticator: "Use authenticator code instead",
    signIn: "Sign In",
    signingIn: "Signing in…",
    signedIn: "Signed in",
    signedInBody: "Welcome to the ZENOVA Control Center.",
    newPasswordTitle: "Set a new password",
    newPasswordSub: "Your one-time password must be changed before you can use the Control Center.",
    newPassword: "New password",
    confirmPassword: "Confirm new password",
    newPasswordHint: "At least 12 characters",
    savePassword: "Save password & continue",
    saving: "Saving…",
    mfaTitle: "Set up your authenticator app",
    mfaSub: "Two-factor sign-in is required for Control Center staff.",
    mfaStep1: "Install an authenticator app on your phone (Google Authenticator, Microsoft Authenticator, Authy or similar).",
    mfaStep2: "Scan this QR code with the app.",
    mfaStep3: "If you cannot scan it, add the setup key manually.",
    mfaStep4: "Enter the 6-digit code the app shows below.",
    enrollCode: "6-digit code from your app",
    enableMfa: "Verify and enable MFA",
    codesTitle: "Save your recovery codes",
    codesSub: "These codes are shown only once. Each code signs you in one time if you lose your phone.",
    codesSaved: "I have saved these recovery codes somewhere safe (password manager or printed paper).",
    verifyTitle: "Two-factor verification",
    verifySub: "Enter the code from your authenticator app to finish signing in.",
    verify: "Verify & sign in",
    verifying: "Verifying…",
    errMfaSetup: "Could not start authenticator setup.",
    errRequired: "Email and password are required.",
    errRecovery: "Enter one of your recovery codes.",
    errLogin: "Login failed.",
    errMismatch: "The two new passwords do not match.",
    errChangePassword: "Could not change the password.",
    errTotp: "Enter the 6-digit code from your authenticator app.",
    errEnableMfa: "Could not enable MFA.",
    errCodesSaved: "Confirm that you saved the recovery codes to continue.",
    errVerify: "Verification failed.",
    totpHint: "Required after you enroll an authenticator app. Leave empty at first login.",
    footer: "Authorized administrators only. All actions are audited.",
    showPassword: "Show password",
    hidePassword: "Hide password",
    signedInAs: "Signed in as",
    passwordRule: "At least 12 characters. Use three of: lowercase letters, uppercase letters, digits, symbols.",
    qrAlt: "QR code for authenticator setup",
    manualKey: "Manual setup key",
    accountInfo: "Account: {email} · Time-based · 6 digits · 30 seconds",
    copied: "Copied",
    copyAllCodes: "Copy all codes",
    continueDashboard: "Continue to dashboard",
  },
  am: {
    title: "ZENOVA የቁጥጥር ማዕከል",
    tagline: "የትምህርት ቤቶች፣ የፍቃዶች እና የክትትል ማዕከላዊ አስተዳደር",
    email: "ኢሜይል",
    password: "የይለፍ ቃል",
    totp: "የአረጋጋጭ መተግበሪያ ኮድ (6 አሃዝ)",
    recovery: "የድጋፍ ኮድ",
    useRecovery: "በድጋፍ ኮድ ይግቡ",
    useAuthenticator: "በአረጋጋጭ ኮድ ይግቡ",
    signIn: "ይግቡ",
    signingIn: "በመግባት ላይ…",
    signedIn: "ገብተዋል",
    signedInBody: "ወደ ZENOVA የቁጥጥር ማዕከል እንኳን በደህና መጡ።",
    newPasswordTitle: "አዲስ የይለፍ ቃል ያስገቡ",
    newPasswordSub: "ማዕከሉን ከመጠቀምዎ በፊት የአንድ ጊዜ የይለፍ ቃልዎን መቀየር አለብዎት።",
    newPassword: "አዲስ የይለፍ ቃል",
    confirmPassword: "አዲሱን የይለፍ ቃል ያረጋግጡ",
    newPasswordHint: "ቢያንስ 12 ቁምፊዎች",
    savePassword: "የይለፍ ቃል አስቀምጥና ቀጥል",
    saving: "በማስቀመጥ ላይ…",
    mfaTitle: "የአረጋጋጭ መተግበሪያዎን ያዋቅሩ",
    mfaSub: "ለማዕከሉ ሰራተኞች ባለሁለት ደረጃ መግቢያ ያስፈልጋል።",
    mfaStep1: "በስልክዎ ላይ የአረጋጋጭ መተግበሪያ ይጫኑ (Google Authenticator፣ Microsoft Authenticator፣ Authy ወይም ተመሳሳይ)።",
    mfaStep2: "ይህን QR ኮድ በመተግበሪያው ይቃኙ።",
    mfaStep3: "ባይችሉት የማዋቀሪያ ቁልፉን በእጅ ያስገቡ።",
    mfaStep4: "መተግበሪያው ከታች የሚያሳየውን ባለ 6 አሃዝ ኮድ ያስገቡ።",
    enrollCode: "ከመተግበሪያዎ የመጣ ባለ 6 አሃዝ ኮድ",
    enableMfa: "አረጋግጥና MFA አንቃ",
    codesTitle: "የድጋፍ ኮዶችዎን ያስቀምጡ",
    codesSub: "እነዚህ ኮዶች አንድ ጊዜ ብቻ ይታያሉ። ስልክዎን ካጡ እያንዳንዱ ኮድ አንድ ጊዜ ያስገባዎታል።",
    codesSaved: "እነዚህን የድጋፍ ኮዶች በአስተማማኝ ቦታ አስቀምጫለሁ (የይለፍ ቃል አስተዳዳሪ ወይም የታተመ ወረቀት)።",
    verifyTitle: "ባለሁለት ደረጃ ማረጋገጫ",
    verifySub: "መግባቱን ለመጨረስ ከአረጋጋጭ መተግበሪያዎ የተገኘውን ኮድ ያስገቡ።",
    verify: "አረጋግጥና ግባ",
    verifying: "በማረጋገጥ ላይ…",
    errMfaSetup: "የአረጋጋጭ ማዋቀር አልተጀመረም።",
    errRequired: "ኢሜይልና የይለፍ ቃል ያስፈልጋሉ።",
    errRecovery: "ከድጋፍ ኮዶችዎ አንዱን ያስገቡ።",
    errLogin: "መግባት አልተሳካም።",
    errMismatch: "ሁለቱም አዲስ የይለፍ ቃላት አይመሳሰሉም።",
    errChangePassword: "የይለፍ ቃሉን መቀየር አልተሳካም።",
    errTotp: "ከአረጋጋጭ መተግበሪያዎ የተገኘውን ባለ 6 አሃዝ ኮድ ያስገቡ።",
    errEnableMfa: "MFA ማንቃት አልተሳካም።",
    errCodesSaved: "ለመቀጠል የድጋፍ ኮዶቹን ማስቀመጥዎን ያረጋግጡ።",
    errVerify: "ማረጋገጫ አልተሳካም።",
    totpHint: "የአረጋጋጭ መተግበሪያ ካዋቀሩ በኋላ ያስፈልጋል። ለመጀመሪያ ጊዜ ሲገቡ ባዶ ይተዉት።",
    footer: "የተፈቀደላቸው አስተዳዳሪዎች ብቻ። ሁሉም እርምጃ በኦዲት ይመዘገባል።",
    showPassword: "የይለፍ ቃል አሳይ",
    hidePassword: "የይለፍ ቃል ደብቅ",
    signedInAs: "የገቡበት መለያ፦",
    passwordRule: "ቢያንስ 12 ቁምፊዎች። ከእነዚህ ሦስቱን ይጠቀሙ፦ ትንንሽ ፊደላት፣ ትልልቅ ፊደላት፣ ቁጥሮች፣ ምልክቶች።",
    qrAlt: "ለአረጋጋጭ ማዋቀር QR ኮድ",
    manualKey: "የእጅ ማዋቀሪያ ቁልፍ",
    accountInfo: "መዝገብ፦ {email} · በጊዜ ላይ የተመሠረተ · 6 አሃዝ · 30 ሰከንድ",
    copied: "ተቀድቷል",
    copyAllCodes: "ሁሉንም ኮዶች ቅዳ",
    continueDashboard: "ወደ ዳሽቦርድ ይቀጥሉ",
  },
  om: {
    title: "ZENOVA Giddu-gala To'annoo",
    tagline: "Bulchiinsa giddu-galeessaa manneen barnootaa, eeyyamaa fi hordoffii",
    email: "Imeelii",
    password: "Jecha Darbii",
    totp: "Koodii mirkaneessaa (6 lakkoofsa)",
    recovery: "Koodii deebii",
    useRecovery: "Koodii deebii fayyadami",
    useAuthenticator: "Koodii mirkaneessaa fayyadami",
    signIn: "Seenaa",
    signingIn: "Seenaa jira…",
    signedIn: "Seentanii jirtu",
    signedInBody: "Baga gara giddu-gala to'annoo ZENOVA dhuftan.",
    newPasswordTitle: "Jecha darbii haaraa galchaa",
    newPasswordSub: "Giddu-gala fayyadamuu keessan dura jecha darbii yeroo tokkoo keessan jijjiiruu qabdu.",
    newPassword: "Jecha darbii haaraa",
    confirmPassword: "Jecha darbii haaraa mirkaneessi",
    newPasswordHint: "Yoo xiqqaate 12 qubee",
    savePassword: "Jecha darbii olkaa'iitii itti fufi",
    saving: "Olkaa'aa jira…",
    mfaTitle: "App mirkaneessaa keessan qindeessaa",
    mfaSub: "Hojjettoota giddu-galaf seenaan sadarkaa lamaan barbaachisa.",
    mfaStep1: "Bilbilaa keessan irratti app mirkaneessaa kaa'aa (Google Authenticator, Microsoft Authenticator, Authy yookaan kan biraa).",
    mfaStep2: "Koodii QR kana appiin isaa iskaanii godhaa.",
    mfaStep3: "Yoo iskaanii gochuu hin dandeenye furtuu qindaa'inaa harkaan galchaa.",
    mfaStep4: "Koodii lakkoofsa 6 appiin tuquu gadii irratti argisiisu galchaa.",
    enrollCode: "Koodii lakkoofsa 6 app keessan irraa",
    enableMfa: "Mirkaneessii MFA bansi",
    codesTitle: "Koodota deebii keessan olkaa'aa",
    codesSub: "Koodoonni kun yeroo tokko qofa agarsiifamu. Bilbila keessan yoo badde koodiin tokkoon tokkoon yeroo tokko isin seenaa.",
    codesSaved: "Koodota deebii kana bakka amanamaa olkaa'ee jira (jecha darbii bulchaa yookaan waraqaa maxxame).",
    verifyTitle: "Mirkaneessa sadarkaa lamaa",
    verifySub: "Segaa keessan xumuruuf koodii app mirkaneessaa keessan irraa galchaa.",
    verify: "Mirkaneessii seenaa",
    verifying: "Mirkaneessaa jira…",
    errMfaSetup: "Qindaa'inni mirkaneessaa hin jalqabne.",
    errRequired: "Imeelii fi jecha darbii barbaachisu.",
    errRecovery: "Koodota deebii keessan keessaa tokko galchaa.",
    errLogin: "Seenuun hin milkoofne.",
    errMismatch: "Jechoonni darbii haaraa lamaan wal hin fakkaatan.",
    errChangePassword: "Jecha darbii jijjiiruu hin dandeenye.",
    errTotp: "Koodii lakkoofsa 6 app mirkaneessaa keessan irraa galchaa.",
    errEnableMfa: "MFA bansi uun hin dandeenye.",
    errCodesSaved: "Itti fufuuf koodota deebii olkaa'uu keessan mirkaneessaa.",
    errVerify: "Mirkaneessuun hin milkoofne.",
    totpHint: "App mirkaneessaa erga qindeessitanii booda barbaachisa. Yeroo jalqabaaf yoo seenan duwwaa dhiisaa.",
    footer: "Bulchitoota eeyyamaniif qofa. Gochawwan hundi ni galmeeffamu.",
    showPassword: "Jecha darbii agarsiisi",
    hidePassword: "Jecha darbii dhoksi",
    signedInAs: "Akka seenani jirtu:",
    passwordRule: "Yoo xiqqaate 12 qubee. Kana keessaa sadii fayyadami: qubee xixiqqaa, qubee gurguddaa, lakkoofsota, mallattoowwan.",
    qrAlt: "Koodii QR qindaa'ina mirkaneessaa",
    manualKey: "Furtuu qindaa'inaa harkaa",
    accountInfo: "Herrega: {email} · Yeroo irratti hundaa'e · Lakkoofsa 6 · Sekondii 30",
    copied: "Koppiifame",
    copyAllCodes: "Koodota hunda koppii godhi",
    continueDashboard: "Daashboordii itti fufi",
  },
  ti: {
    title: "ZENOVA ማእከል ቁጽጽር",
    tagline: "ንትምህርት ቤታት፣ ንፍቓዳትን ንክትትልን ማእከላዊ ኣስተዳደር",
    email: "ኢመይል",
    password: "ቃል ምስጢር",
    totp: "ኮድ መተግበሪያ ምርግጋጽ (6 ኣሃዝ)",
    recovery: "ኮድ ምልላስ",
    useRecovery: "ኣብ ክንድኡ ኮድ ምልላስ ተጠቐም",
    useAuthenticator: "ኣብ ክንድኡ ኮድ ኣረጋጋጺ ተጠቐም",
    signIn: "እተው",
    signingIn: "ይኣቱ ኣሎ…",
    signedIn: "ኣትዩ ኣሎ",
    signedInBody: "እንቋዕ ናብ ZENOVA ማእከል ቁጽጽር ብደሓን መጻእካ።",
    newPasswordTitle: "ሓድሽ ቃል ምስጢር ኣቕምጥ",
    newPasswordSub: "ማእከል ቁጽጽር ቅድሚ ምጥቃምካ እቲ ናይ ሓደ ግዜ ቃል ምስጢርካ ክቕየር ኣለዎ።",
    newPassword: "ሓድሽ ቃል ምስጢር",
    confirmPassword: "ሓድሽ ቃል ምስጢር ኣረጋግጽ",
    newPasswordHint: "እንገደ ብዙሕ 12 ፊደላት",
    savePassword: "ቃል ምስጢር ኣቐምጥን ቀጽልን",
    saving: "ይቕምጥ ኣሎ…",
    mfaTitle: "መተግበሪያ ኣረጋጋጺኻ ኣዳልው",
    mfaSub: "ንሰራሕተኛታት ማእከል ቁጽጽር ክልተ-ደረጃ እተወ እዩ ዘድልይ።",
    mfaStep1: "ኣብ ስልክኻ መተግበሪያ ኣረጋጋጺ ጽዓን (Google Authenticator፣ Microsoft Authenticator፣ Authy ወይ ካልእ ተመሳሳሊ)።",
    mfaStep2: "ነዚ ኮድ QR ብመተግበሪያ ስካን ግበሮ።",
    mfaStep3: "ክትስካን እንተዘይከኣለካ እቲ ቁልፊ ኣዋቃሪ ብኢድ ኣእቱ።",
    mfaStep4: "እቲ መተግበሪያ ኣብ ታሕቲ ዝሕብሮ 6 ኣሃዝ ኮድ ኣእቱ።",
    enrollCode: "6 ኣሃዝ ኮድ ካብ መተግበሪያኻ",
    enableMfa: "ኣረጋግጽን MFA ኣኽፍትን",
    codesTitle: "ኮዳት ምልላስካ ኣቐምጥ",
    codesSub: "እዞም ኮዳት ሓንሳብ ጥራይ ይራእዩ። ስልክኻ እንተጠፊኡ ነፍሲ ወከፍ ኮድ ሓንሳብ ከስእለካ ይኽእል።",
    codesSaved: "ነዞም ኮዳት ምልላስ ኣብ ውሑስ ቦታ ኣቕሚጠ ኣለኹ (ኣስተዳዳሪ ቃል ምስጢር ወይ ዝተሓተመ ወረቐት)።",
    verifyTitle: "ክልተ-ደረጃ ምርግጋጽ",
    verifySub: "እተወ ንምዝዛም ካብ መተግበሪያ ኣረጋጋጺኻ ዝመጸ ኮድ ኣእቱ።",
    verify: "ኣረጋግጽን እተውን",
    verifying: "የረጋግጽ ኣሎ…",
    errMfaSetup: "ምድላው ኣረጋጋጺ ክጅምር ኣይከኣለን።",
    errRequired: "ኢመይልን ቃል ምስጢርን የድልዩ።",
    errRecovery: "ካብ ኮዳት ምልላስካ ሓደ ኣእቱ።",
    errLogin: "ምእታው ኣይተዓወተን።",
    errMismatch: "እቶም ክልተ ሓደሽቲ ቃላት ምስጢር ኣይመሳሰሉን።",
    errChangePassword: "ቃል ምስጢር ምቕያር ኣይከኣለን።",
    errTotp: "ካብ መተግበሪያ ኣረጋጋጺኻ እቲ 6 ኣሃዝ ኮድ ኣእቱ።",
    errEnableMfa: "MFA ምኽፋት ኣይከኣለን።",
    errCodesSaved: "ንምቕጻል እቶም ኮዳት ምልላስ ከም ዘቐምጥካ ኣረጋግጽ።",
    errVerify: "ምርግጋጽ ኣይተዓወተን።",
    totpHint: "መተግበሪያ ኣረጋጋጺ ድሕሪ ምድላውካ የድሊ። ኣብ ቀዳመይቲ እተወ ጥራው ግደፎ።",
    footer: "ተፈቀድቲ ኣመሓደርቲ ጥራይ። ኩሉ ተግባር ይመዝገብ።",
    showPassword: "ቃል ምስጢር ኣርኢ",
    hidePassword: "ቃል ምስጢር ሕበእ",
    signedInAs: "ከምዚ ኣትዩ ኣሎ፦",
    passwordRule: "እንገደ ብዙሕ 12 ፊደላት። ካብዚ ሰለስተ ተጠቐም፦ ንኣሽቱ ፊደላት፣ ዓበይቲ ፊደላት፣ ቁጽርታት፣ ምልክታት።",
    qrAlt: "ኮድ QR ንምድላው ኣረጋጋጺ",
    manualKey: "ብኢድ ቁልፊ ኣዋቃሪ",
    accountInfo: "ሕሳብ፦ {email} · ብግዜ ዝተመስረተ · 6 ኣሃዞት · 30 ካልኢት",
    copied: "ተቐዲሑ",
    copyAllCodes: "ኩሎም ኮዳት ቅዳሕ",
    continueDashboard: "ናብ ዳሽቦርድ ቀጽል",
  },
}

type Step = "login" | "change_password" | "mfa_setup" | "recovery_codes" | "mfa_verify"

interface MfaSetupData {
  secret: string
  otpauth_uri: string
  qr_svg: string
}

export function LoginScreen() {
  const { login, changePassword, mfaSetup, mfaConfirm, mfaVerify, completeLogin } = useAuth()
  const { showToast } = useToast()
  const [lang] = useLang()
  const t = pick(COPY, lang)

  const [step, setStep] = useState<Step>("login")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [totpCode, setTotpCode] = useState("")
  const [useRecovery, setUseRecovery] = useState(false)
  const [recoveryInput, setRecoveryInput] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")

  // First-login flow state. The setup token is a limited token and is never
  // stored as the session token until the flow completes.
  const [setupToken, setSetupToken] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [mfa, setMfa] = useState<MfaSetupData | null>(null)
  const [enrollCode, setEnrollCode] = useState("")
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([])
  const [codesSaved, setCodesSaved] = useState(false)
  const [copied, setCopied] = useState(false)
  const [verifyCode, setVerifyCode] = useState("")
  const [verifyRecovery, setVerifyRecovery] = useState(false)
  const [verifyRecoveryInput, setVerifyRecoveryInput] = useState("")

  const signedIn = () => {
    showToast({ type: "success", title: t.signedIn, message: t.signedInBody })
  }

  const startMfaEnrollment = async (token: string) => {
    const res = await mfaSetup(token)
    if (!res.ok || !res.data) {
      setError(res.error || t.errMfaSetup)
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

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault()
    setError("")
    if (!email.trim() || !password) {
      setError(t.errRequired)
      return
    }
    if (useRecovery && !recoveryInput.trim()) {
      setError(t.errRecovery)
      return
    }
    setSubmitting(true)
    const result = await login(
      email.trim(),
      password,
      useRecovery ? undefined : totpCode,
      useRecovery ? recoveryInput : undefined,
    )
    setSubmitting(false)
    if (!result.ok) {
      setError(result.error || t.errLogin)
      return
    }
    if (result.nextStep === "done" || !result.nextStep) {
      signedIn()
      return
    }
    const token = result.setupToken || ""
    setSetupToken(token)
    if (result.nextStep === "change_password") {
      setNewPassword("")
      setConfirmPassword("")
      setStep("change_password")
    } else if (result.nextStep === "mfa_setup") {
      await startMfaEnrollment(token)
    } else if (result.nextStep === "mfa_verify") {
      setVerifyCode("")
      setVerifyRecovery(false)
      setVerifyRecoveryInput("")
      setStep("mfa_verify")
    }
  }

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault()
    setError("")
    if (newPassword !== confirmPassword) {
      setError(t.errMismatch)
      return
    }
    setSubmitting(true)
    const res = await changePassword(setupToken, password, newPassword)
    setSubmitting(false)
    if (!res.ok) {
      setError(res.error || t.errChangePassword)
      return
    }
    const token = res.token || setupToken
    setSetupToken(token)
    if (res.nextStep === "done") {
      signedIn()
      return
    }
    if (res.nextStep === "mfa_verify") {
      setVerifyCode("")
      setVerifyRecovery(false)
      setVerifyRecoveryInput("")
      setStep("mfa_verify")
      return
    }
    // Remember the new password as the current one for any later step.
    setPassword(newPassword)
    await startMfaEnrollment(token)
  }

  const handleConfirmMfa = async (e: FormEvent) => {
    e.preventDefault()
    setError("")
    if (!/^\d{6}$/.test(enrollCode.trim())) {
      setError(t.errTotp)
      return
    }
    setSubmitting(true)
    const res = await mfaConfirm(setupToken, enrollCode.trim())
    setSubmitting(false)
    if (!res.ok) {
      setError(res.error || t.errEnableMfa)
      return
    }
    setRecoveryCodes(res.data?.recovery_codes || [])
    setSetupToken(res.token || setupToken)
    setCodesSaved(false)
    setStep("recovery_codes")
  }

  const handleFinishRecovery = () => {
    if (!codesSaved) {
      setError(t.errCodesSaved)
      return
    }
    setError("")
    completeLogin(setupToken)
    signedIn()
  }

  const handleMfaVerify = async (e: FormEvent) => {
    e.preventDefault()
    setError("")
    setSubmitting(true)
    const res = await mfaVerify(
      setupToken,
      verifyRecovery ? undefined : verifyCode.trim(),
      verifyRecovery ? verifyRecoveryInput : undefined,
    )
    setSubmitting(false)
    if (!res.ok) {
      setError(res.error || t.errVerify)
      return
    }
    completeLogin(res.token || setupToken)
    signedIn()
  }

  const copyCodes = async () => {
    try {
      await navigator.clipboard.writeText(recoveryCodes.join("\n"))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* clipboard may be unavailable on HTTP origins; codes stay visible */
    }
  }

  const header = (title: string, subtitle: string, icon: React.ReactNode) => (
    <div className="mb-8 flex flex-col items-center text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0B1F4D] shadow-sm">
        {icon}
      </div>
      <h1 className="mt-4 text-h3 text-slate-900 dark:text-white">{title}</h1>
      <p className="mt-1 text-body-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
    </div>
  )

  const errorLine = error && (
    <p className="form-error" role="alert">{error}</p>
  )

  const submitButton = (label: string, busyLabel: string) => (
    <button type="submit" className="btn btn-primary w-full" disabled={submitting}>
      {submitting ? (
        <>
          <svg className="h-4 w-4 animate-spin mr-2" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          {busyLabel}
        </>
      ) : label}
    </button>
  )

  // ── Step: login ────────────────────────────────────────────────────────
  if (step === "login") {
    return (
      <div className="login-shell flex min-h-screen items-center justify-center bg-slate-50 p-4 dark:bg-slate-900">
        <div className="fixed right-4 top-4 z-50"><LanguageSwitch /></div>
        <div className="w-full max-w-md">
          {header(t.title, t.tagline,
            <img src="/assets/branding/zenova-mark-dark.png" alt="ZENOVA" className="h-8 w-8 object-contain" />)}

          <div className="card p-8">
            <form onSubmit={handleLogin} noValidate>
              <div className="space-y-4">
                <div>
                  <label htmlFor="login-email" className="form-label">
                    {t.email} <span className="text-error-500" aria-hidden="true">*</span>
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="username"
                    className="form-input"
                    placeholder="admin@zenova.app"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="login-password" className="form-label">
                    {t.password} <span className="text-error-500" aria-hidden="true">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      className="form-input pr-10"
                      placeholder="••••••••••••"
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(s => !s)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                      aria-label={showPassword ? t.hidePassword : t.showPassword}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {!useRecovery ? (
                  <div>
                    <label htmlFor="login-totp" className="form-label">
                      {t.totp}
                    </label>
                    <input
                      id="login-totp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      className="form-input"
                      placeholder="123456"
                      maxLength={6}
                      value={totpCode}
                      onChange={e => setTotpCode(e.target.value.replace(/\D/g, ""))}
                    />
                    <p className="mt-1 text-caption text-slate-500 dark:text-slate-400">
                      {t.totpHint}
                    </p>
                  </div>
                ) : (
                  <div>
                    <label htmlFor="login-recovery" className="form-label">
                      {t.recovery}
                    </label>
                    <input
                      id="login-recovery"
                      type="text"
                      autoComplete="off"
                      className="form-input font-mono"
                      placeholder="ABCDE-12345"
                      value={recoveryInput}
                      onChange={e => setRecoveryInput(e.target.value.toUpperCase())}
                    />
                  </div>
                )}

                <button
                  type="button"
                  className="text-caption text-brand-600 hover:text-brand-700 dark:text-brand-400"
                  onClick={() => { setUseRecovery(v => !v); setError("") }}
                >
                  {useRecovery ? t.useAuthenticator : t.useRecovery}
                </button>

                {errorLine}
                {submitButton(t.signIn, t.signingIn)}
              </div>
            </form>
          </div>

          <p className="mt-6 text-center text-caption text-slate-400 dark:text-slate-400">
            {t.footer}
          </p>
          <BuildStamp className="mt-2 block text-center text-slate-400 dark:text-slate-500" />
        </div>
      </div>
    )
  }

  // ── Step: forced password change ───────────────────────────────────────
  if (step === "change_password") {
    return (
      <div className="login-shell flex min-h-screen items-center justify-center bg-slate-50 p-4 dark:bg-slate-900">
        <div className="fixed right-4 top-4 z-50"><LanguageSwitch /></div>
        <div className="w-full max-w-md">
          {header(t.newPasswordTitle, t.newPasswordSub,
            <KeyRound className="h-6 w-6 text-white" />)}
          <div className="card p-8">
            <form onSubmit={handleChangePassword} noValidate>
              <div className="space-y-4">
                <p className="text-body-sm text-slate-600 dark:text-slate-300">
                  {t.signedInAs} <span className="font-medium text-slate-900 dark:text-white">{email}</span>
                </p>
                <div>
                  <label htmlFor="new-password" className="form-label">
                    {t.newPassword} <span className="text-error-500" aria-hidden="true">*</span>
                  </label>
                  <input
                    id="new-password"
                    type="password"
                    autoComplete="new-password"
                    className="form-input"
                    placeholder={t.newPasswordHint}
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    required
                  />
                  <p className="mt-1 text-caption text-slate-500 dark:text-slate-400">
                    {t.passwordRule}
                  </p>
                </div>
                <div>
                  <label htmlFor="confirm-password" className="form-label">
                    {t.confirmPassword} <span className="text-error-500" aria-hidden="true">*</span>
                  </label>
                  <input
                    id="confirm-password"
                    type="password"
                    autoComplete="new-password"
                    className="form-input"
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    required
                  />
                </div>
                {errorLine}
                {submitButton(t.savePassword, t.saving)}
              </div>
            </form>
          </div>
        </div>
      </div>
    )
  }

  // ── Step: MFA enrollment ───────────────────────────────────────────────
  if (step === "mfa_setup") {
    const qrSrc = mfa?.qr_svg
      ? `data:image/svg+xml;utf8,${encodeURIComponent(mfa.qr_svg)}`
      : ""
    return (
      <div className="login-shell flex min-h-screen items-center justify-center bg-slate-50 p-4 dark:bg-slate-900">
        <div className="fixed right-4 top-4 z-50"><LanguageSwitch /></div>
        <div className="w-full max-w-lg">
          {header(t.mfaTitle, t.mfaSub,
            <Smartphone className="h-6 w-6 text-white" />)}
          <div className="card p-8">
            <ol className="mb-4 list-decimal space-y-1 pl-5 text-body-sm text-slate-600 dark:text-slate-300">
              <li>{t.mfaStep1}</li>
              <li>{t.mfaStep2}</li>
              <li>{t.mfaStep3}</li>
              <li>{t.mfaStep4}</li>
            </ol>

            {qrSrc && (
              <div className="mb-4 flex justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrSrc}
                  alt={t.qrAlt}
                  width={220}
                  height={220}
                  className="rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-700"
                />
              </div>
            )}

            {mfa && (
              <div className="mb-4 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                <p className="text-caption font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {t.manualKey}
                </p>
                <p id="mfa-setup-key" className="mt-1 break-all font-mono text-body-sm text-slate-900 dark:text-white">
                  {mfa.secret}
                </p>
                <p className="mt-1 text-caption text-slate-500 dark:text-slate-400">
                  {t.accountInfo.replace("{email}", email)}
                </p>
              </div>
            )}

            <form onSubmit={handleConfirmMfa} noValidate>
              <div className="space-y-4">
                <div>
                  <label htmlFor="enroll-code" className="form-label">
                    {t.enrollCode}
                  </label>
                  <input
                    id="enroll-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    className="form-input font-mono tracking-widest"
                    placeholder="123456"
                    maxLength={6}
                    value={enrollCode}
                    onChange={e => setEnrollCode(e.target.value.replace(/\D/g, ""))}
                    required
                  />
                </div>
                {errorLine}
                {submitButton(t.enableMfa, t.verifying)}
              </div>
            </form>
          </div>
        </div>
      </div>
    )
  }

  // ── Step: recovery codes (shown once) ──────────────────────────────────
  if (step === "recovery_codes") {
    return (
      <div className="login-shell flex min-h-screen items-center justify-center bg-slate-50 p-4 dark:bg-slate-900">
        <div className="fixed right-4 top-4 z-50"><LanguageSwitch /></div>
        <div className="w-full max-w-lg">
          {header(t.codesTitle, t.codesSub,
            <ShieldCheck className="h-6 w-6 text-white" />)}
          <div className="card p-8">
            <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-4 font-mono text-body-sm text-slate-900 dark:bg-slate-800/60 dark:text-white">
              {recoveryCodes.map(code => (
                <span key={code} data-testid="recovery-code" className="select-all">{code}</span>
              ))}
            </div>
            <button
              type="button"
              onClick={copyCodes}
              className="btn btn-secondary mb-4 w-full"
            >
              {copied ? <><Check className="mr-2 h-4 w-4" /> {t.copied}</> : <><Copy className="mr-2 h-4 w-4" /> {t.copyAllCodes}</>}
            </button>

            <label className="mb-4 flex items-start gap-2 text-body-sm text-slate-700 dark:text-slate-200">
              <input
                id="codes-saved"
                type="checkbox"
                className="mt-1"
                checked={codesSaved}
                onChange={e => setCodesSaved(e.target.checked)}
              />
              <span>{t.codesSaved}</span>
            </label>

            {errorLine}
            <button
              type="button"
              id="finish-enrollment"
              className="btn btn-primary w-full"
              onClick={handleFinishRecovery}
            >
              {t.continueDashboard}
            </button>
          </div>
        </div>
      </div>
    )
  }

  // ── Step: MFA verification after a password reset ──────────────────────
  return (
    <div className="login-shell flex min-h-screen items-center justify-center bg-slate-50 p-4 dark:bg-slate-900">
        <div className="fixed right-4 top-4 z-50"><LanguageSwitch /></div>
      <div className="w-full max-w-md">
        {header(t.verifyTitle, t.verifySub,
          <ShieldCheck className="h-6 w-6 text-white" />)}
        <div className="card p-8">
          <form onSubmit={handleMfaVerify} noValidate>
            <div className="space-y-4">
              {!verifyRecovery ? (
                <div>
                  <label htmlFor="verify-code" className="form-label">{t.totp}</label>
                  <input
                    id="verify-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    className="form-input font-mono tracking-widest"
                    placeholder="123456"
                    maxLength={6}
                    value={verifyCode}
                    onChange={e => setVerifyCode(e.target.value.replace(/\D/g, ""))}
                    required
                  />
                </div>
              ) : (
                <div>
                  <label htmlFor="verify-recovery" className="form-label">{t.recovery}</label>
                  <input
                    id="verify-recovery"
                    type="text"
                    autoComplete="off"
                    className="form-input font-mono"
                    placeholder="ABCDE-12345"
                    value={verifyRecoveryInput}
                    onChange={e => setVerifyRecoveryInput(e.target.value.toUpperCase())}
                    required
                  />
                </div>
              )}
              <button
                type="button"
                className="text-caption text-brand-600 hover:text-brand-700 dark:text-brand-400"
                onClick={() => { setVerifyRecovery(v => !v); setError("") }}
              >
                {verifyRecovery ? t.useAuthenticator : t.useRecovery}
              </button>
              {errorLine}
              {submitButton(t.verify, t.verifying)}
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
