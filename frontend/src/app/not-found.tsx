"use client"

import Link from "next/link"
import { Home } from "lucide-react"

import { ErrorPage, errorPageActionClass } from "@/components/ui/error-page"
import { pick, useLang } from "@/lib/i18n"

/* Copy in both languages. The language comes from the stored choice (see lib/i18n.ts). */
const text = {
  en: {
    code: "404",
    title: "We could not find that page",
    body: "The link may be old, or the page was moved. Nothing is wrong with your data.",
    home: "Go to home",
  },
  am: {
    code: "404",
    title: "ያ ገጽ አልተገኘም",
    body: "አገናኙ ያረጀ ወይም ገጹ የተዛወረ ሊሆን ይችላል። ያለዎት መረጃ ላይ ምንም ችግር የለም።",
    home: "ወደ መነሻ ሂድ",
  },
  om: {
    code: "404",
    title: "Fuula sana hin argine",
    body: "Liinkiin sun moofaa ta'uu ykn fuulli sun jijjiirameera ta'a. Daataan keessan irratti rakkoon hin jiru.",
    home: "Gara fuula jalqabaa deemi",
  },
  ti: {
    code: "404",
    title: "ነቲ ገጽ ክንረኽቦ ኣይከኣለናን",
    body: "እቲ ሊንክ ኣረጊት ወይ እቲ ገጽ ተዛዒሉ ክኸውን ይኽእል። ኣብ ሓበሬታኹም ምንም ጸገም የለን።",
    home: "ናብ መነሻ ኪዱ",
  },
}

export default function NotFound() {
  const [lang] = useLang()
  const t = pick(text, lang)
  return (
    <ErrorPage code={t.code} title={t.title} body={t.body} lang={lang}>
      <Link href="/" className={errorPageActionClass.primary}>
        <Home className="h-4 w-4" aria-hidden="true" />
        {t.home}
      </Link>
    </ErrorPage>
  )
}
