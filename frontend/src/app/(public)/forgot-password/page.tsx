"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { authService } from "@/services/api"
import { toast } from "@/hooks/use-toast"
import Link from "next/link"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "Forgot Password",
    subtitle: "Enter your email to receive a reset link",
    sentTitle: "If an account exists with that email, a reset link has been sent.",
    backToLogin: "Back to Login",
    email: "Email",
    sending: "Sending...",
    sendResetLink: "Send Reset Link",
    resetSent: "Reset link sent if email exists",
    error: "Error",
  },
  am: {
    heading: "የይለፍ ቃል ረሱ",
    subtitle: "የማስተካከያ አገናኝ ለመቀበል ኢሜይልዎን ያስገቡ",
    sentTitle: "በዚህ ኢሜይል መለያ ካለ፣ የማስተካከያ አገናኝ ተልኳል።",
    backToLogin: "ወደ መግቢያ ተመለስ",
    email: "ኢሜይል",
    sending: "በመላክ ላይ...",
    sendResetLink: "የማስተካከያ አገናኝ ላክ",
    resetSent: "መለያው ካለ የማስተካከያ አገናኝ ተልኳል",
    error: "ስህተት",
  },
  om: {
    heading: "Jecha Darbii Irraanfatte",
    subtitle: "Linkii sirreessaa argachuuf imeelii keessan galchaa",
    sentTitle: "Yoo imeelii sana irratti herregni jiraate, linkiin sirreessaa ergameera.",
    backToLogin: "Gara Seensaa Deebi'i",
    email: "Imeelii",
    sending: "Ergaa jira...",
    sendResetLink: "Linkii Sirreessaa Ergi",
    resetSent: "Yoo imeelii jiraate linkiin sirreessaa ergameera",
    error: "Dogoggora",
  },
  ti: {
    heading: "ቃል ምስጢር ረሲኹ",
    subtitle: "ሊንክ መቐይሪ ንምቕባል ኢመይልካ ኣእቱ",
    sentTitle: "በዚ ኢመይል ሕዳሴ እንተሎ ናይ መቐይሪ ሊንክ ተላኺዩ።",
    backToLogin: "ናብ መእተዊ ተመለስ",
    email: "ኢመይል",
    sending: "ኣብ ምልኣኽ...",
    sendResetLink: "ሊንክ መቐይሪ ስደድ",
    resetSent: "ኢመይል እንተሎ ሊንክ መቐይሪ ተላኺዩ",
    error: "ጌጋ",
  },
}

export default function ForgotPasswordPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [email, setEmail] = useState("")
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      await authService.forgotPassword(email)
      setSent(true)
      toast({ title: t.resetSent })
    } catch { toast({ title: t.error, variant: "destructive" }) }
    setLoading(false)
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">{t.heading}</CardTitle>
          <p className="text-sm text-muted-foreground mt-1">{t.subtitle}</p>
        </CardHeader>
        <CardContent>
          {sent ? (
            <div className="text-center space-y-4">
              <p className="text-sm text-muted-foreground">{t.sentTitle}</p>
              <Link href="/login"><Button className="w-full">{t.backToLogin}</Button></Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium">{t.email}</label>
                <Input type="email" placeholder="you@school.com" value={email} onChange={e => setEmail(e.target.value)} required />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>{loading ? t.sending : t.sendResetLink}</Button>
              <p className="text-center text-sm"><Link href="/login" className="text-primary hover:underline">{t.backToLogin}</Link></p>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
