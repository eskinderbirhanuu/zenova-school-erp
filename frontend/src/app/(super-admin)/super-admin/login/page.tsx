"use client"

import { useState } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useAuth, type LoginResult } from "@/services/auth-context"
import { MfaFlow } from "@/components/auth/mfa-flow"
import { toast } from "@/hooks/use-toast"
import { useRouter } from "next/navigation"
import { Eye, EyeOff, Loader2 } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    controlCenter: "ZENOVA Control Center", twoFactor: "Two-factor authentication",
    enterPlatform: "Enterprise platform access", authorizedOnly: "Authorized personnel only",
    email: "Email", password: "Password", enterPassword: "Enter your password",
    signIn: "Sign In", verifySignIn: "Verify & Sign In",
    loggedNotice: "All login attempts are logged. Unauthorized access is prohibited.",
    rights: "All rights reserved.", invalidCredentials: "Invalid credentials", loginFailed: "Login failed",
  },
  am: {
    controlCenter: "ZENOVA መቆጣጠሪያ ማዕከል", twoFactor: "ሁለት-ደረጃ ማረጋገጫ",
    enterPlatform: "የድርጅት መድረክ መግቢያ", authorizedOnly: "ለተፈቀደላቸው ሰራተኞች ብቻ",
    email: "ኢሜይል", password: "የይለፍ ቃል", enterPassword: "የይለፍ ቃልዎን ያስገቡ",
    signIn: "ይግቡ", verifySignIn: "አረጋግጥና ግባ",
    loggedNotice: "ሁሉም የመግቢያ ሙከራዎች ይመዘገባሉ። ያልተፈቀደ መግቢያ የተከለከለ ነው።",
    rights: "መብቱ በህግ የተጠበቀ ነው።", invalidCredentials: "የተሳሳተ የመግቢያ መረጃ", loginFailed: "መግባት አልተሳካም",
  },
  om: {
    controlCenter: "ZENOVA Giddu-gala To'annoo", twoFactor: "Mirkaneessa sadarkaa lamaa",
    enterPlatform: "Seensa waltajjii daldalaa", authorizedOnly: "Hojjettoota eeyyamameef qofa",
    email: "Imeelii", password: "Jecha darbii", enterPassword: "Jecha darbii keessan galchaa",
    signIn: "Seenaa", verifySignIn: "Mirkaneessii Seenii",
    loggedNotice: "Yaaliin seenaa hundi galmeeffama. Seensi eeyyamamne dhorkaa dha.",
    rights: "Mirgi hundi seeraan eegameera.", invalidCredentials: "Odeeffannoo seenaa dogoggora", loginFailed: "Seenuun hin milkoofne",
  },
  ti: {
    controlCenter: "ZENOVA ማእከል ቁጽጽር", twoFactor: "ክልተ-ደረጃ መረጋገጺ",
    enterPlatform: "ኣተዓባብያ መድረኽ ድርጅት", authorizedOnly: "ንፍቑዳት ሰባት ጥራይ",
    email: "ኢመይል", password: "ቃል መእተዊ", enterPassword: "ቃል መእተዊኻ ኣእቱ",
    signIn: "ኣእቱ", verifySignIn: "ኣረጋግጽን ኣእቱን",
    loggedNotice: "ኩሎም ፍተናት ምእታው ይምዝገቡ። ዘይፍቑድ ምእታው ክልኩል እዩ።",
    rights: "ኩሉ መሰል ዝተሓለወ እዩ።", invalidCredentials: "ዘይቅኑዕ መረዳእታ ምእታው", loginFailed: "ምእታው ኣይተዓወተን",
  },
}

export default function SuperAdminLogin() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const router = useRouter()
  const [showPassword, setShowPassword] = useState(false)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [mfa, setMfa] = useState<LoginResult | null>(null)
  const { login } = useAuth()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const result = await login(email, password)
      if (result.mfaRequired) {
        setMfa(result)
        return
      }
      router.push("/super-admin/dashboard")
      router.refresh()
    } catch (err: unknown) {
      const msg = (err as any)?.response?.data?.detail || t.invalidCredentials
      toast({ title: t.loginFailed, description: msg, variant: "destructive" })
    } finally { setLoading(false) }
  }

  if (mfa?.mfaToken) {
    return (
      <div className="org-sidebar min-h-screen flex items-center justify-center p-4 bg-background text-foreground">
        <div className="w-full max-w-md">
          <div className="mb-8 text-center">
            <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-[#0B1F4D]">
              <img src="/assets/branding/zenova-mark-dark.png" alt="ZENOVA" className="h-7 w-7 object-contain" />
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-white">{t.controlCenter}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{t.twoFactor}</p>
          </div>
          <Card className="border border-border bg-card/80 shadow-2xl shadow-black/40">
            <CardContent className="p-6">
              <MfaFlow
                mfaToken={mfa.mfaToken}
                setupRequired={mfa.mfaSetupRequired}
                onComplete={() => {
                  router.push("/super-admin/dashboard")
                  router.refresh()
                }}
                onBack={() => setMfa(null)}
                submitLabel={t.verifySignIn}
              />
            </CardContent>
          </Card>
          <p className="mt-6 text-center text-xs text-muted-foreground">
            &copy; {new Date().getFullYear()} ZENOVA. {t.rights}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="org-sidebar min-h-screen flex items-center justify-center p-4 bg-background text-foreground">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#0B1F4D] shadow-lg shadow-black/30">
            <img src="/assets/branding/zenova-mark-dark.png" alt="ZENOVA" className="h-8 w-8 object-contain" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{t.controlCenter}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">{t.enterPlatform}</p>
          <div className="mt-4 mx-auto w-fit rounded-full border border-border bg-muted/40 px-3 py-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{t.authorizedOnly}</p>
          </div>
        </div>
        <Card className="border border-border bg-card/80 shadow-2xl shadow-black/40">
          <CardContent className="p-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="text-sm font-medium text-foreground">{t.email}</label>
                <Input
                  type="email"
                  placeholder="admin@zenova.com"
                  className="mt-1.5 bg-background/60 border-border focus:border-primary"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="text-sm font-medium text-foreground">{t.password}</label>
                <div className="relative mt-1.5">
                  <Input
                    type={showPassword ? "text" : "password"}
                    placeholder={t.enterPassword}
                    className="pr-9 bg-background/60 border-border focus:border-primary"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="absolute right-3 top-2.5 text-muted-foreground hover:text-foreground transition-colors"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={loading || !email || !password}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : t.signIn}
              </Button>
              <div className="rounded-md border border-border bg-muted/30 px-3 py-2">
                <p className="text-xs text-muted-foreground">
                  {t.loggedNotice}
                </p>
              </div>
            </form>
          </CardContent>
        </Card>
        <p className="mt-6 text-center text-xs text-muted-foreground">
          &copy; {new Date().getFullYear()} ZENOVA. {t.rights}
        </p>
      </div>
    </div>
  )
}
