"use client"

import { useEffect } from "react"

/**
 * Last-resort error page. It replaces the root layout, so the app stylesheet and the bundled
 * Amharic font are NOT loaded here. Styles are inline and use the light-theme token values
 * from frontend/src/styles/zenova-tokens.css. Keep this file free of imports from the app.
 */
const C = {
  canvas: "#f7f6f2",
  surface: "#ffffff",
  ink900: "#14201d",
  ink700: "#3b4a46",
  ink500: "#66736f",
  brand500: "#11705e",
  brand600: "#0d5b4c",
  focus: "#2f7fd1",
} as const

const COPY = {
  en: {
    code: "500",
    title: "Something went wrong",
    body: "An unexpected error occurred. Please try again. If the problem continues, contact support.",
    retry: "Try again",
    digest: "Error ID",
  },
  am: {
    code: "500",
    title: "የሆነ ችግር ተፈጥሯል",
    body: "ያልተጠበቀ ስህተት ተፈጥሯል። እባክዎ እንደገና ይሞክሩ። ችግሩ ከቀጠለ ድጋፍን ያነጋግሩ።",
    retry: "እንደገና ሞክር",
    digest: "የስህተት መለያ",
  },
  om: {
    code: "500",
    title: "Rakkoon tokko uumameera",
    body: "Dogoggorri hin eegamne uumameera. Maaloo irra deebi'ii yaalaa. Rakkoon yoo itti fufe deeggarsa qunnamaa.",
    retry: "Irra deebi'ii yaali",
    digest: "Eenyummeessa dogoggoraa",
  },
  ti: {
    code: "500",
    title: "የሆነ ገድሊ ተፈጥሩ",
    body: "ዘይተጸበይናዮ ጌጋ ተፈጥሩ። በጃኹም እንደገና ፈትኑ። እቲ ጸገም እንተቀጸለ ንድግፍ ተራኸቡ።",
    retry: "እንደገና ፈትኑ",
    digest: "መለለዪ ጌጋ",
  },
} as const

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error("Global error:", error)
  }, [error])

  const t = COPY.en

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          background: C.canvas,
          color: C.ink900,
          fontFamily: '"Noto Sans Ethiopic", system-ui, -apple-system, "Segoe UI", sans-serif',
        }}
      >
        <main
          style={{
            minHeight: "100vh",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
            padding: "40px 16px",
            textAlign: "center",
            boxSizing: "border-box",
          }}
        >
          <p
            aria-hidden="true"
            style={{ margin: 0, fontSize: 32, fontWeight: 700, color: C.brand500, fontVariantNumeric: "tabular-nums" }}
          >
            {t.code}
          </p>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 600, lineHeight: 1.3 }}>{t.title}</h1>
          <p style={{ margin: 0, maxWidth: "42ch", fontSize: 14, color: C.ink700 }}>{t.body}</p>
          {error.digest ? (
            <p style={{ margin: 0, fontFamily: "ui-monospace, monospace", fontSize: 12, color: C.ink500 }}>
              {t.digest}: {error.digest}
            </p>
          ) : null}
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: 8,
              minHeight: 44,
              padding: "0 16px",
              borderRadius: 10,
              border: `1px solid ${C.brand600}`,
              background: C.brand600,
              color: C.surface,
              fontSize: 14,
              fontWeight: 500,
              cursor: "pointer",
            }}
            onFocus={(e) => (e.currentTarget.style.outline = `2px solid ${C.focus}`)}
            onBlur={(e) => (e.currentTarget.style.outline = "none")}
          >
            {t.retry}
          </button>
        </main>
      </body>
    </html>
  )
}
