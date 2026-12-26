"use client"

import { AlertCircle, RefreshCw } from "lucide-react"
import { ErrorPage, errorPageActionClass } from "@/components/ui/error-page"

interface ErrorFallbackProps {
  error: Error & { digest?: string }
  reset: () => void
}

/**
 * Copy for the segment error state. Both languages live here; the renderer uses English until
 * the EN/አማ switch lands (see docs/UI_PORT_REPORT_AM.md, section 9).
 */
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
} as const

export function ErrorFallback({ error, reset }: ErrorFallbackProps) {
  const t = ERROR_FALLBACK_COPY.en
  return (
    <ErrorPage
      as="div"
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
