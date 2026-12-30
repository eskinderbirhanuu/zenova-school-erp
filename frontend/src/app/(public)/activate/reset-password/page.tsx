"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { setupService } from "@/services/api"
import { Loader2, ArrowLeft, CheckCircle2, AlertCircle, Lock } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    mismatch: "Passwords do not match",
    tooShort: "Password must be at least 8 characters",
    resetFailed: "Password reset failed",
    resetFailedDetail: "Password reset failed. Check your Employee ID and Recovery Code.",
    successTitle: "Password Reset Successful!",
    successBody: "Login with your Employee ID and new password.",
    goToLogin: "Go to Login",
    title: "Reset Password",
    subtitle: "Enter your Employee ID and the Recovery Code from your administrator to set a new password",
    employeeId: "Employee ID",
    employeePlaceholder: "e.g. ADM001",
    recoveryCode: "Recovery Code",
    newPassword: "New Password",
    newPasswordPlaceholder: "At least 8 characters",
    confirmPassword: "Confirm Password",
    confirmPlaceholder: "Re-enter new password",
    resetting: "Resetting...",
    backToHome: "Back to Home",
  },
  am: {
    mismatch: "የይለፍ ቃላት አይመሳሰሉም",
    tooShort: "የይለፍ ቃሉ ቢያንስ 8 ቁምፊዎች መሆን አለበት",
    resetFailed: "የይለፍ ቃል መቀየር አልተሳካም",
    resetFailedDetail: "የይለፍ ቃል መቀየር አልተሳካም። የሰራተኛ መለያዎንና የመልሶ ማግኛ ኮድዎን ያረጋግጡ።",
    successTitle: "የይለፍ ቃል በተሳካ ሁኔታ ተቀይሯል!",
    successBody: "በሰራተኛ መለያዎና በአዲሱ የይለፍ ቃልዎ ይግቡ።",
    goToLogin: "ወደ መግቢያ ይሂዱ",
    title: "የይለፍ ቃል ቀይር",
    subtitle: "አዲስ የይለፍ ቃል ለማዘጋጀት የሰራተኛ መለያዎንና ከአስተዳዳሪዎ የተሰጠውን የመልሶ ማግኛ ኮድ ያስገቡ",
    employeeId: "የሰራተኛ መለያ",
    employeePlaceholder: "ለምሳሌ ADM001",
    recoveryCode: "የመልሶ ማግኛ ኮድ",
    newPassword: "አዲስ የይለፍ ቃል",
    newPasswordPlaceholder: "ቢያንስ 8 ቁምፊዎች",
    confirmPassword: "የይለፍ ቃል አረጋግጥ",
    confirmPlaceholder: "አዲሱን የይለፍ ቃል እንደገና ያስገቡ",
    resetting: "በመቀየር ላይ...",
    backToHome: "ወደ መነሻ ተመለስ",
  },
  om: {
    mismatch: "Jechoonni darbii wal hin fakkaatanu",
    tooShort: "Jechi darbii yoo xiqqaate arfiilee 8 qabaachuu qaba",
    resetFailed: "Jecha darbii jijjiiruu hin milkoofne",
    resetFailedDetail: "Jecha darbii jijjiiruu hin milkoofne. ID Hojjetaa fi Koodii Deebi'aa keessan ilaalaa.",
    successTitle: "Jechi Darbii Milkiidhaan Jijjiirameera!",
    successBody: "ID Hojjetaa fi jecha darbii haaraa keessaniin seenaa.",
    goToLogin: "Gara Seenaatti Darbi",
    title: "Jecha Darbii Jijjiiri",
    subtitle: "Jecha darbii haaraa qopheessuuf ID Hojjetaa keessan fi Koodii Deebi'aa bulchaa keessan irraa argame galchaa",
    employeeId: "ID Hojjetaa",
    employeePlaceholder: "fkn ADM001",
    recoveryCode: "Koodii Deebi'aa",
    newPassword: "Jecha Darbii Haaraa",
    newPasswordPlaceholder: "Yoo xiqqaate arfiilee 8",
    confirmPassword: "Jecha Darbii Mirkaneessi",
    confirmPlaceholder: "Jecha darbii haaraa irra deebi'ii galchi",
    resetting: "Jijjiiraa jira...",
    backToHome: "Gara Fuulduraatti Deebi'i",
  },
  ti: {
    mismatch: "ቃላት ምስጢር ኣይሰማምዑን",
    tooShort: "ቃል ምስጢር እንተወሓደ 8 ቁምፊታት ክህሉ ኣለዎ",
    resetFailed: "ምቅያር ቃል ምስጢር ኣይተዓወተን",
    resetFailedDetail: "ምቅያር ቃል ምስጢር ኣይተዓወተን። መለያ ሰራሕተኛን ኮድ መልሲን ኣረጋግጹ።",
    successTitle: "ምቅያር ቃል ምስጢር ብዓወት ተፈጸመ!",
    successBody: "ብመለያ ሰራሕተኛን ብሓድሽ ቃል ምስጢርን እተው።",
    goToLogin: "ናብ መእተዊ ኪድ",
    title: "ቃል ምስጢር ቀይር",
    subtitle: "ሓድሽ ቃል ምስጢር ንምውሳን መለያ ሰራሕተኛኻን ካብ ኣስተዳዳሪኻ ዝተረኸበ ኮድ መልሲን ኣእትዉ",
    employeeId: "መለያ ሰራሕተኛ",
    employeePlaceholder: "ኣብነት ADM001",
    recoveryCode: "ኮድ መልሲ",
    newPassword: "ሓድሽ ቃል ምስጢር",
    newPasswordPlaceholder: "እንተወሓደ 8 ቁምፊታት",
    confirmPassword: "ቃል ምስጢር ኣረጋግጽ",
    confirmPlaceholder: "ሓድሽ ቃል ምስጢር እንደገና ኣእቱ",
    resetting: "ኣብ ምቅያር...",
    backToHome: "ናብ ቤት ተመለስ",
  },
}

export default function ResetPasswordPage() {
  const router = useRouter()
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState("")

  const [employeeId, setEmployeeId] = useState("")
  const [recoveryCode, setRecoveryCode] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")

    if (newPassword !== confirmPassword) {
      setError(t.mismatch)
      return
    }
    if (newPassword.length < 8) {
      setError(t.tooShort)
      return
    }

    setLoading(true)
    try {
      const res = await setupService.resetPassword({
        employee_id: employeeId,
        recovery_code: recoveryCode,
        new_password: newPassword,
      })
      const rd = res.data as any
      if (rd.success) {
        setSuccess(true)
      } else {
        setError(rd.message || t.resetFailed)
      }
    } catch (err: any) {
      setError(err?.response?.data?.detail || t.resetFailedDetail)
    } finally {
      setLoading(false)
    }
  }

  if (success) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-background via-background to-primary/5 p-4">
        <Card className="w-full max-w-md text-center">
          <CardContent className="pt-8 pb-8">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-green-500/10">
              <CheckCircle2 className="h-7 w-7 text-green-500" />
            </div>
            <h2 className="text-xl font-semibold">{t.successTitle}</h2>
            <p className="text-sm text-muted-foreground mt-2 mb-6">
              {t.successBody}
            </p>
            <Button className="w-full" onClick={() => router.push("/login")}>
              {t.goToLogin}
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-background via-background to-primary/5 p-4">
      <Card className="w-full max-w-lg">
        <CardContent className="p-6">
          <div className="text-center mb-6">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-primary/10">
              <Lock className="h-7 w-7 text-primary" />
            </div>
            <h2 className="text-xl font-semibold">{t.title}</h2>
            <p className="text-sm text-muted-foreground mt-1">
              {t.subtitle}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="text-sm font-medium">{t.employeeId}</label>
              <Input
                placeholder={t.employeePlaceholder}
                value={employeeId}
                onChange={e => setEmployeeId(e.target.value.toUpperCase())}
                required
                className="mt-1.5 font-mono"
              />
            </div>

            <div>
              <label className="text-sm font-medium">{t.recoveryCode}</label>
              <Input
                placeholder="RC-XXXXXX"
                value={recoveryCode}
                onChange={e => setRecoveryCode(e.target.value.toUpperCase())}
                required
                className="mt-1.5 font-mono text-center tracking-widest"
              />
            </div>

            <div className="border-t pt-4">
              <label className="text-sm font-medium">{t.newPassword}</label>
              <Input
                type="password"
                placeholder={t.newPasswordPlaceholder}
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                required
                minLength={8}
                className="mt-1.5"
              />
            </div>

            <div>
              <label className="text-sm font-medium">{t.confirmPassword}</label>
              <Input
                type="password"
                placeholder={t.confirmPlaceholder}
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                required
                minLength={8}
                className="mt-1.5"
              />
            </div>

            <Button type="submit" className="w-full gap-2" size="lg" disabled={loading}>
              {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> {t.resetting}</> : t.title}
            </Button>

            {error && (
              <div className="flex items-center gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0" /> {error}
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      <button onClick={() => router.push("/")} className="mt-4 text-sm text-muted-foreground hover:text-foreground flex items-center gap-1">
        <ArrowLeft className="h-3.5 w-3.5" /> {t.backToHome}
      </button>
    </div>
  )
}
