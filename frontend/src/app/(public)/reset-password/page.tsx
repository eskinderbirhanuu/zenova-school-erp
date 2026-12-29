"use client"

import { useState, Suspense } from "react"
import { useSearchParams } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { authService } from "@/services/api"
import { toast } from "@/hooks/use-toast"
import Link from "next/link"
import { Loader2, CheckCircle2, AlertCircle } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    noToken: "No reset token or request ID provided.",
    mismatch: "Passwords do not match",
    tooShort: "Password must be at least 8 characters",
    resetSuccess: "Password reset successfully",
    resetFailed: "Reset failed. The link may have expired.",
    successTitle: "Password Reset Successful",
    successBody: "You can now log in with your new password.",
    goLogin: "Go to Login",
    title: "Reset Password",
    subtitle: "Enter your new password below",
    newPassword: "New Password",
    newPlaceholder: "At least 8 characters",
    confirmPassword: "Confirm Password",
    confirmPlaceholder: "Re-enter new password",
    resetting: "Resetting...",
    resetButton: "Reset Password",
    backToLogin: "Back to Login",
  },
  am: {
    noToken: "የማስተካከያ ቶከን ወይም የጥያቄ መታወቂያ አልተሰጠም።",
    mismatch: "የይለፍ ቃላቱ አይመሳሰሉም",
    tooShort: "የይለፍ ቃል ቢያንስ 8 ቁምፊዎች መሆን አለበት",
    resetSuccess: "የይለፍ ቃል በተሳካ ሁኔታ ተቀይሯል",
    resetFailed: "ማስተካከያው አልተሳካም። አገናኙ ጊዜው ያለፈበት ሊሆን ይችላል።",
    successTitle: "የይለፍ ቃል ማስተካከያ ተሳክቷል",
    successBody: "አሁን በአዲሱ የይለፍ ቃልዎ መግባት ይችላሉ።",
    goLogin: "ወደ መግቢያ ሂድ",
    title: "የይለፍ ቃል አስተካክል",
    subtitle: "አዲሱን የይለፍ ቃልዎን ከታች ያስገቡ",
    newPassword: "አዲስ የይለፍ ቃል",
    newPlaceholder: "ቢያንስ 8 ቁምፊዎች",
    confirmPassword: "የይለፍ ቃል አረጋግጥ",
    confirmPlaceholder: "አዲሱን የይለፍ ቃል በድጋሚ ያስገቡ",
    resetting: "በማስተካከል ላይ...",
    resetButton: "የይለፍ ቃል አስተካክል",
    backToLogin: "ወደ መግቢያ ተመለስ",
  },
  om: {
    noToken: "Token yaada sirreessaa yookaan ID dhaabbii hin kennamne.",
    mismatch: "Jechoonni darbii wal hin fakkaatanu",
    tooShort: "Jechi darbii yoo xiqqaate arfii 8 quutu qabaachuu qaba",
    resetSuccess: "Jechi darbii milkaa'inaan sirraa'eera",
    resetFailed: "Sirreessuun hin milkoofne. Linksi yeroon isaa darbe ta'uu danda'a.",
    successTitle: "Sirreessa Jecha Darbii Milkaa'eera",
    successBody: "Amma jecha darbii haaraa keessaniin seenuu dandeessu.",
    goLogin: "Gara Seensaa Deemi",
    title: "Jecha Darbii Sirreessi",
    subtitle: "Jecha darbii haaraa keessan gadii galchaa",
    newPassword: "Jecha Darbii Haaraa",
    newPlaceholder: "Yoo xiqqaate arfii 8",
    confirmPassword: "Jecha Darbii Mirkaneessi",
    confirmPlaceholder: "Jecha darbii haaraa irra deebi'ii galchaa",
    resetting: "Sirreessaa jira...",
    resetButton: "Jecha Darbii Sirreessi",
    backToLogin: "Gara Seensaa Deebi'i",
  },
  ti: {
    noToken: "ናይ ምሕዳስ ቶከን ወይ መለለዪ ሕቶ ኣይተዋህበን።",
    mismatch: "ፓስዎርዳት ኣይሰማማዕን እዮም",
    tooShort: "ፓስዎርድ እንተወሓደ 8 ፊደላት ክኸውን ኣለዎ",
    resetSuccess: "ፓስዎርድ ብዓወት ተሓዲሱ",
    resetFailed: "ምሕዳስ ኣይተኻእለን። ሊንኩ ግዜኡ ተወዲኡ ክኸውን ይኽእል።",
    successTitle: "ምሕዳስ ፓስዎርድ ተዓዊቱ",
    successBody: "ሕጂ ብሓድሽ ፓስዎርድካ ክትኣቱ ትኽእል ኢኻ።",
    goLogin: "ናብ መእተዊ ኪድ",
    title: "ፓስዎርድ ኣሕድስ",
    subtitle: "ሓድሽ ፓስዎርድካ ኣብ ታሕቲ ኣእቱ",
    newPassword: "ሓድሽ ፓስዎርድ",
    newPlaceholder: "እንተወሓደ 8 ፊደላት",
    confirmPassword: "ፓስዎርድ ኣረጋግጽ",
    confirmPlaceholder: "ሓድሽ ፓስዎርድ ብድግግሞሽ ኣእቱ",
    resetting: "ኣብ ምሕዳስ...",
    resetButton: "ፓስዎርድ ኣሕድስ",
    backToLogin: "ናብ መእተዊ ተመለስ",
  },
}

function ResetPasswordForm() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const searchParams = useSearchParams()
  const token = searchParams.get("token") || ""
  const requestId = searchParams.get("request_id") || ""

  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState(
    !token && !requestId ? t.noToken : ""
  )

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")

    if (password !== confirmPassword) {
      setError(t.mismatch)
      return
    }
    if (password.length < 8) {
      setError(t.tooShort)
      return
    }

    setLoading(true)
    try {
      if (requestId) {
        await authService.resetPassword(token || "recovery", password)
      } else {
        await authService.resetPassword(token, password)
      }
      setSuccess(true)
      toast({ title: t.resetSuccess })
    } catch (err: any) {
      setError(err?.response?.data?.detail || t.resetFailed)
    } finally {
      setLoading(false)
    }
  }

  if (success) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/30">
        <Card className="w-full max-w-md text-center">
          <CardContent className="pt-8 pb-8">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-green-500/10">
              <CheckCircle2 className="h-7 w-7 text-green-500" />
            </div>
            <h2 className="text-xl font-semibold">{t.successTitle}</h2>
            <p className="text-sm text-muted-foreground mt-2 mb-6">
              {t.successBody}
            </p>
            <Link href="/login"><Button className="w-full">{t.goLogin}</Button></Link>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">{t.title}</CardTitle>
          <p className="text-sm text-muted-foreground mt-1">{t.subtitle}</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium">{t.newPassword}</label>
              <Input type="password" placeholder={t.newPlaceholder} value={password} onChange={e => setPassword(e.target.value)} required minLength={8} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium">{t.confirmPassword}</label>
              <Input type="password" placeholder={t.confirmPlaceholder} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required minLength={8} />
            </div>
            {error && (
              <div className="flex items-center gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0" /> {error}
              </div>
            )}
            <Button type="submit" className="w-full gap-2" disabled={loading || (!token && !requestId)}>
              {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> {t.resetting}</> : t.resetButton}
            </Button>
            <p className="text-center text-sm"><Link href="/login" className="text-primary hover:underline">{t.backToLogin}</Link></p>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={
      <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin" /></div>
    }>
      <ResetPasswordForm />
    </Suspense>
  )
}
