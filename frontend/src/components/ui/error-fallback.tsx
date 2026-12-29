"use client"

import { AlertCircle, RefreshCw } from "lucide-react"
import { ErrorPage, errorPageActionClass } from "@/components/ui/error-page"
import { useLang, pick } from "@/lib/i18n"

interface ErrorFallbackProps {
  error: Error & { digest?: string }
  reset: () => void
}

/** Copy for the segment error state, in both languages. */
export const ERROR_FALLBACK_COPY = {
  en: {
    title: "Something went wrong",
    body: "An unexpected error occurred while loading this page. You can try again or contact support if the problem persists.",
    digest: "Error ID",
    retry: "Try again",
  },
  am: {
    title: "የሆነ ችግር ተፈጥሯል",
    body: "ይህን ገጽ ሲጭኑ ያልተጠበቀ ስህተት ተፈጥሯል። እንደገና መሞከር ወይም ችግሩ ከቀጠለ ድጋፍ ማግኘት ይችላሉ።",
    digest: "የስህተት መለያ",
    retry: "እንደገና ሞክር",
  },
  om: {
    title: "Rakkoon tokko uumameera",
    body: "Fuula kana fe'uu yeroo yaalaman dogoggorri hin eegamne uumameera. Irra deebi'ii yaaluu yookaan rakkoon yoo itti fufe deeggarsa argachuu dandeessu.",
    digest: "Eenyummeessa dogoggoraa",
    retry: "Irra deebi'ii yaali",
  },
  ti: {
    title: "ገለ ጸገም ተፈጥሩ",
    body: "እዚ ገጽ ክጸዕን ከሎ ዘይተጠበቐ ጸጋም ተፈጢሩ። እንደገና ክትፍትን ወይ ጸገሙ ዝቕጽል እንተኾይኑ ድጋፍ ክትረኽብ ትኽእል።",
    digest: "መለለዪ ጸጋም",
    retry: "እንደገና ፍተን",
  },
} as const

export function ErrorFallback({ error, reset }: ErrorFallbackProps) {
  const [lang] = useLang()
  const t = pick(ERROR_FALLBACK_COPY, lang)
  return (
    <ErrorPage
      as="div"
      lang={lang}
      className="min-h-[60vh]"
      icon={<AlertCircle aria-hidden="true" />}
      title={t.title}
      body={t.body}
      status={
        error.digest ? (
          <span className="font-mono text-[length:var(--fs-12)] text-ink-500">
            {t.digest}: {error.digest}
          </span>
        ) : undefined
      }
    >
      <button type="button" onClick={reset} className={errorPageActionClass.secondary}>
        <RefreshCw aria-hidden="true" className="h-4 w-4" />
        {t.retry}
      </button>
    </ErrorPage>
  )
}
