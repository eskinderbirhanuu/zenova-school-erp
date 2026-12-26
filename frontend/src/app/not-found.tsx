import Link from "next/link"
import { Home } from "lucide-react"

import { ErrorPage, errorPageActionClass } from "@/components/ui/error-page"

/*
 * Copy is kept in both languages so the app-wide language switch can pick it up later.
 * The app has no language switch yet, so English renders.
 */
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
} as const

const lang = "en" as const

export default function NotFound() {
  const t = text[lang]
  return (
    <ErrorPage code={t.code} title={t.title} body={t.body} lang={lang}>
      <Link href="/" className={errorPageActionClass.primary}>
        <Home className="h-4 w-4" aria-hidden="true" />
        {t.home}
      </Link>
    </ErrorPage>
  )
}
