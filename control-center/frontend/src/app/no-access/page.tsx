"use client"

import Link from "next/link"
import { ShieldAlert } from "lucide-react"
import { LanguageSwitch } from "@/app/components/LanguageSwitch"
import { getStoredToken, fetchTeamMe } from "@/app/hooks/useAuth"
import { pick, useLang } from "@/lib/i18n"
import { useEffect, useState } from "react"

const COPY = {
  en: {
    title: "No access",
    body: "Your account does not have permission to open this page. You can go back to your own team portal.",
    home: "Go to my team",
    signIn: "Sign in",
  },
  am: {
    title: "መዳረሻ የለም",
    body: "መለያዎ ይህን ገጽ ለመክፈት ፈቃድ የለውም። ወደ ራስዎ የቡድን ፖርታል መመለስ ይችላሉ።",
    home: "ወደ ቡድኔ ሂድ",
    signIn: "ይግቡ",
  },
  om: {
    title: "Eeyyamni hin jiru",
    body: "Herregni keessan fuula kana banuuf eeyyama hin qabu. Gara portaalii garee keessanii deebi'uu dandeessu.",
    home: "Gara garee kootti deemi",
    signIn: "Seenaa",
  },
  ti: {
    title: "ፍቓድ የለን",
    body: "ሕሳብካ ነዚ ገጽ ንምኽፋት ፍቓድ የብሉን። ናብ ፖርታል ጉጅለኻ ክትምለስ ትኽእል።",
    home: "ናብ ጉጅለይ ኪድ",
    signIn: "እተው",
  },
}

export default function NoAccessPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [href, setHref] = useState("/")

  useEffect(() => {
    const token = getStoredToken()
    if (!token) return
    fetchTeamMe(token).then((me) => {
      if (!me) return
      setHref(me.is_owner ? "/teams" : `/team/${me.team}`)
    })
  }, [])

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6 dark:bg-slate-900" data-testid="no-access">
      <div className="fixed right-4 top-4 z-50"><LanguageSwitch /></div>
      <div className="card w-full max-w-md p-8 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-warning-600" aria-hidden="true" />
        <h1 className="mt-4 text-h3 text-slate-900 dark:text-white">{t.title}</h1>
        <p className="mt-2 text-body-sm text-slate-600 dark:text-slate-300">{t.body}</p>
        <Link href={href} className="btn btn-primary mt-6 w-full justify-center">
          {t.home}
        </Link>
      </div>
    </main>
  )
}
