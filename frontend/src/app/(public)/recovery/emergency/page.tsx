"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toast } from "@/hooks/use-toast"
import { recoveryService } from "@/services/api"
import { Loader2, CheckCircle2, AlertCircle, Terminal } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "Emergency Recovery",
    subheading: "Enter the emergency token and a new password to regain access.",
    tokenLabel: "Emergency Token",
    tokenPlaceholder: "Paste the emergency token from your server administrator",
    newPassword: "New Password",
    newPasswordPlaceholder: "At least 8 characters",
    confirmPassword: "Confirm Password",
    confirmPasswordPlaceholder: "Re-enter new password",
    apply: "Apply Emergency Recovery",
    applying: "Applying...",
    completeTitle: "Emergency Recovery Complete",
    completeBody: "Your password has been reset. Please log in with your new password.",
    goToLogin: "Go to Login",
    passwordMismatch: "Passwords do not match",
    passwordMin: "Password must be at least 8 characters",
    tokenRequired: "Emergency token is required",
    resetSuccess: "Emergency password reset successful",
    recoveryFailed: "Emergency recovery failed. Check the token.",
  },
  am: {
    heading: "የአደጋ ጊዜ መመለስ",
    subheading: "እንደገና መዳረሻ ለማግኘት የአደጋ ጊዜ ቶከንና አዲስ የይለፍ ቃል ያስገቡ።",
    tokenLabel: "የአደጋ ጊዜ ቶከን",
    tokenPlaceholder: "ከአገልጋዩ አስተዳዳሪ የተሰጠውን የአደጋ ጊዜ ቶከን እዚህ ይለጥፉ",
    newPassword: "አዲስ የይለፍ ቃል",
    newPasswordPlaceholder: "ቢያንስ 8 ቁምፊዎች",
    confirmPassword: "የይለፍ ቃል አረጋግጥ",
    confirmPasswordPlaceholder: "አዲሱን የይለፍ ቃል እንደገና ያስገቡ",
    apply: "የአደጋ ጊዜ መመለስ ተግብር",
    applying: "በመተግበር ላይ...",
    completeTitle: "የአደጋ ጊዜ መመለስ ተጠናቅቋል",
    completeBody: "የይለፍ ቃልዎ ተቀይሯል። እባክዎ በአዲሱ የይለፍ ቃልዎ ይግቡ።",
    goToLogin: "ወደ መግቢያ ሂድ",
    passwordMismatch: "የይለፍ ቃላቱ አይመሳሰሉም",
    passwordMin: "የይለፍ ቃል ቢያንስ 8 ቁምፊዎች መሆን አለበት",
    tokenRequired: "የአደጋ ጊዜ ቶከን ያስፈልጋል",
    resetSuccess: "የአደጋ ጊዜ የይለፍ ቃል በተሳካ ሁኔታ ተቀይሯል",
    recoveryFailed: "የአደጋ ጊዜ መመለስ አልተሳካም። ቶከኑን ያረጋግጡ።",
  },
  om: {
    heading: "Deebisuu Balaa",
    subheading: "Akkamatti deebi'uuf token balaa fi jecha darbii haaraa galchi.",
    tokenLabel: "Token Balaa",
    tokenPlaceholder: "Token balaa bulchaa sarvaraa keetiin argame maxxansi",
    newPassword: "Jecha Darbii Haaraa",
    newPasswordPlaceholder: "Yoo xiqqaate arfaa 8",
    confirmPassword: "Jecha Darbii Mirkaneessi",
    confirmPasswordPlaceholder: "Jecha darbii haaraa irra deebi'ii galchi",
    apply: "Deebisuu Balaa Hojiirra Oolchi",
    applying: "Hojiirra oolchaa jira...",
    completeTitle: "Deebisuun Balaa Xumurameera",
    completeBody: "Jechi darbii kee jijjiirameera. Maaloo jecha darbii haaraa keetiin seeni.",
    goToLogin: "Gara Seenaa Darbi",
    passwordMismatch: "Jechi darbii wal hin fakkaatu",
    passwordMin: "Jechi darbii yoo xiqqaate arfaa 8 ta'uu qaba",
    tokenRequired: "Token balaa barbaachisa",
    resetSuccess: "Jecha darbii balaa milkaa'inaan jijjiirameera",
    recoveryFailed: "Deebisuun balaa hin milkoofne. Token ilaali.",
  },
  ti: {
    heading: "ናይ ህጹጽ ኩነታት ምምላስ",
    subheading: "መእተዊ እንደገና ንምርካብ ናይ ህጹጽ ኩነታት ቶከንን ሓድሽ ፓስዎርድን ኣእትዉ።",
    tokenLabel: "ቶከን ህጹጽ ኩነታት",
    tokenPlaceholder: "ካብ ኣስተዳዳሪ ሰርቨርካ ዝተረኽበ ቶከን ህጹጽ ኩነታት ኣለጥፉ",
    newPassword: "ሓድሽ ፓስዎርድ",
    newPasswordPlaceholder: "እንተወሓደ 8 ፊደላት",
    confirmPassword: "ፓስዎርድ ኣረጋግጽ",
    confirmPasswordPlaceholder: "ሓድሽ ፓስዎርድ እንደገና ኣእቱ",
    apply: "ናይ ህጹጽ ኩነታት ምምላስ ተግብር",
    applying: "ኣብ ምትግባር...",
    completeTitle: "ምምላስ ህጹጽ ኩነታት ተወዲኡ",
    completeBody: "ፓስዎርድካ ተቐይሩ። በጃኻ ብሓድሽ ፓስዎርድካ እቶ።",
    goToLogin: "ናብ መእተዊ ኪድ",
    passwordMismatch: "ፓስዎርዳት ኣይሰማማዕን እዮም",
    passwordMin: "ፓስዎርድ እንተወሓደ 8 ፊደላት ክኸውን ኣለዎ",
    tokenRequired: "ቶከን ህጹጽ ኩነታት የድሊ",
    resetSuccess: "ፓስዎርድ ህጹጽ ኩነታት ብዓወት ተቐይሩ",
    recoveryFailed: "ምምላስ ህጹጽ ኩነታት ኣይተኻእለን። ቶከን ኣረጋግጽ።",
  },
}

export default function EmergencyRecoveryPage() {
  const router = useRouter()
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [token, setToken] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState("")

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")

    if (newPassword !== confirmPassword) {
      setError(t.passwordMismatch)
      return
    }
    if (newPassword.length < 8) {
      setError(t.passwordMin)
      return
    }
    if (!token) {
      setError(t.tokenRequired)
      return
    }

    setLoading(true)
    try {
      const res = await recoveryService.emergencyApply({ token, new_password: newPassword, confirm_password: confirmPassword })
      if ((res.data as any).success) {
        setSuccess(true)
        toast({ title: t.resetSuccess })
      }
    } catch (err: any) {
      setError(err?.response?.data?.detail || t.recoveryFailed)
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
            <h2 className="text-xl font-semibold">{t.completeTitle}</h2>
            <p className="text-sm text-muted-foreground mt-2 mb-6">
              {t.completeBody}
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
    <div className="flex min-h-screen items-center justify-center bg-muted/30">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-orange-500/10">
            <Terminal className="h-6 w-6 text-orange-500" />
          </div>
          <CardTitle className="text-xl">{t.heading}</CardTitle>
          <p className="text-sm text-muted-foreground mt-1">
            {t.subheading}
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium">{t.tokenLabel}</label>
              <Input
                placeholder={t.tokenPlaceholder}
                value={token}
                onChange={e => setToken(e.target.value)}
                required
                className="font-mono text-xs"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium">{t.newPassword}</label>
              <Input type="password" placeholder={t.newPasswordPlaceholder} value={newPassword} onChange={e => setNewPassword(e.target.value)} required minLength={8} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium">{t.confirmPassword}</label>
              <Input type="password" placeholder={t.confirmPasswordPlaceholder} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required minLength={8} />
            </div>
            {error && (
              <div className="flex items-center gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0" /> {error}
              </div>
            )}
            <Button type="submit" className="w-full gap-2" disabled={loading}>
              {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> {t.applying}</> : t.apply}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
