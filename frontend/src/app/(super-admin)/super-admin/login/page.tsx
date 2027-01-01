"use client"

import { useState } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useAuth, type LoginResult } from "@/services/auth-context"
import { MfaFlow } from "@/components/auth/mfa-flow"
import { toast } from "@/hooks/use-toast"
import { useRouter } from "next/navigation"
import { ShieldCheck, Eye, EyeOff, Loader2 } from "lucide-react"
import { LanguageToggle } from "@/components/layout/language-toggle"
import { useLanguage } from "@/lib/i18n"

export default function SuperAdminLogin() {
  const router = useRouter()
  const { t } = useLanguage()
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
      const msg = (err as any)?.response?.data?.detail || t("Invalid credentials")
      toast({ title: t("Login failed"), description: msg, variant: "destructive" })
    } finally { setLoading(false) }
  }

  if (mfa?.mfaToken) {
    return (
      <div className="org-sidebar relative min-h-screen flex items-center justify-center p-4 bg-background text-foreground">
        <LanguageToggle className="absolute right-4 top-4" />
        <div className="w-full max-w-md">
          <div className="mb-8 text-center">
            <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-white">ZENOVA {t("Control Center")}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{t("Two-factor authentication")}</p>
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
                submitLabel={t("Verify & Sign In")}
              />
            </CardContent>
          </Card>
          <p className="mt-6 text-center text-xs text-muted-foreground">
            &copy; {new Date().getFullYear()} ZENOVA. {t("All rights reserved")}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="org-sidebar relative min-h-screen flex items-center justify-center p-4 bg-background text-foreground">
      <LanguageToggle className="absolute right-4 top-4" />
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary shadow-lg shadow-primary/20">
            <ShieldCheck className="h-6 w-6 text-primary-foreground" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">ZENOVA {t("Control Center")}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">{t("Enterprise platform access")}</p>
          <div className="mt-4 mx-auto w-fit rounded-full border border-border bg-muted/40 px-3 py-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{t("Authorized personnel only")}</p>
          </div>
        </div>
        <Card className="border border-border bg-card/80 shadow-2xl shadow-black/40">
          <CardContent className="p-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="text-sm font-medium text-foreground">{t("Email")}</label>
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
                <label className="text-sm font-medium text-foreground">{t("Password")}</label>
                <div className="relative mt-1.5">
                  <Input
                    type={showPassword ? "text" : "password"}
                    placeholder={t("Enter your password")}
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
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : t("Sign In")}
              </Button>
              <div className="rounded-md border border-border bg-muted/30 px-3 py-2">
                <p className="text-xs text-muted-foreground">
                  {t("All login attempts are logged. Unauthorized access is prohibited.")}
                </p>
              </div>
            </form>
          </CardContent>
        </Card>
        <p className="mt-6 text-center text-xs text-muted-foreground">
          &copy; {new Date().getFullYear()} ZENOVA. {t("All rights reserved")}
        </p>
      </div>
    </div>
  )
}
