"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import Link from "next/link"
import { ShieldAlert } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Access Denied",
    body: "You do not have permission to access this area. Please contact your administrator.",
    backToLogin: "Back to Login",
  },
  am: {
    title: "እድል ተከልክሏል",
    body: "ይህን ክፍል የማየት ፈቃድ የለዎትም። እባክዎ አስተዳዳሪዎን ያገኙ።",
    backToLogin: "ወደ መግቢያ ተመለስ",
  },
  om: {
    title: "Seensaa Dhorkameera",
    body: "Naannoo kana seenuuf eeyyama hin qabdu. Maaloo bulchiinsa keessan quunnamaa.",
    backToLogin: "Gara Seenatti Deebi'i",
  },
  ti: {
    title: "መእተዊ ተኸልኪሉ",
    body: "ነዚ ክፍሊ ንምእታው ፍቓድ የብልካን። በጃኻ ኣስተዳዳሪኻ ርኸብ።",
    backToLogin: "ናብ መእተዊ ተመለስ",
  },
}

export default function UnauthorizedPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-red-100">
            <ShieldAlert className="h-8 w-8 text-red-600" />
          </div>
          <CardTitle className="text-2xl">{t.title}</CardTitle>
          <p className="text-sm text-muted-foreground mt-2">
            {t.body}
          </p>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Link href="/login"><Button className="w-full">{t.backToLogin}</Button></Link>
        </CardContent>
      </Card>
    </div>
  )
}
