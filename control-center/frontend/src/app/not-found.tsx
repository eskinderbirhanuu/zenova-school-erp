"use client"

import Link from "next/link"
import { LanguageSwitch } from "@/app/components/LanguageSwitch"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Page not found",
    body: "The page you're looking for doesn't exist or has been moved.",
    back: "Back to Dashboard",
  },
  am: {
    title: "ገጹ አልተገኘም",
    body: "የሚፈልጉት ገጽ የለም ወይም ተዛውሯል።",
    back: "ወደ ዳሽቦርድ ተመለስ",
  },
  om: {
    title: "Fuulli hin argamne",
    body: "Fuulli isin barbaaddan hin jiru yookaan ni socho'eera.",
    back: "Gara Daashboordii deebi'i",
  },

  ti: {
    title: "ገጽ ኣይተረኽበን",
    body: "ትደልይዎ ዘለኹም ገጽ የለን ወይ ተመጻብዑ እዩ።",
    back: "ናብ ዳሽቦርድ ተመለስ",
  },
}

export default function NotFound() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 dark:bg-slate-900">
      <div className="fixed right-4 top-4 z-50">
        <LanguageSwitch />
      </div>
      <div className="card w-full max-w-md p-8 text-center">
        <p className="badge badge-neutral mx-auto mb-4 w-fit">404</p>
        <h1 className="text-h3 text-slate-900 dark:text-white">{t.title}</h1>
        <p className="mt-2 text-body-sm text-slate-500 dark:text-slate-400">{t.body}</p>
        <Link href="/" className="btn btn-md btn-primary mx-auto mt-6 w-fit">
          {t.back}
        </Link>
      </div>
    </div>
  )
}
