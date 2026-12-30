"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { WifiOff } from "lucide-react"

import { ErrorPage, errorPageActionClass } from "@/components/ui/error-page"
import { pick, useLang } from "@/lib/i18n"

/*
 * Shown by the service worker when a page is requested with no connection (sw.js precaches /offline).
 * It shows no data of its own: nothing here can be wrong about what is saved on the device.
 * Copy in both languages; the language comes from the stored choice.
 */
const text = {
  en: {
    title: "You are offline",
    body: "This page needs a connection. Check your network and try again.",
    retry: "Try again",
    still: "Still offline. Try again when the connection returns.",
    back: "You are back online.",
  },
  am: {
    title: "ከኢንተርኔት ውጭ ነዎት",
    body: "ይህ ገጽ ኢንተርኔት ያስፈልገዋል። ግንኙነትዎን ያረጋግጡና እንደገና ይሞክሩ።",
    retry: "እንደገና ሞክር",
    still: "አሁንም ከመስመር ውጭ ነዎት። ግንኙነቱ ሲመለስ እንደገና ይሞክሩ።",
    back: "ተመልሰዋል።",
  },
  om: {
    title: "Intarneetiin ala jirta",
    body: "Fuulli kun interneetii barbaada. Network keessan ilaalaatii irra deebi'ii yaalaa.",
    retry: "Irra deebi'ii yaali",
    still: "Ammas intraaneetiin ala jirta. Yeroo qunnamtiin deebi'u irra deebi'ii yaalaa.",
    back: "Deebi'ee jirta.",
  },
  ti: {
    title: "ካብ መስመር ወጻኢ ኢኹም",
    body: "እዚ ገጽ ምትሕሓዝ ይደሊ። ኔትወርክኩም ኣረጋግጹ እሞ እንደገና ፈትኑ።",
    retry: "እንደገና ፈትኑ",
    still: "ክሳብ ሕጂ ካብ መስመር ወጻኢ ኢኹም። ምትሕሓዝ ምስ ተመልሰ እንደገና ፈትኑ።",
    back: "ከም ብሓድሽ ኦንላይን ኢኹም።",
  },
}

export default function OfflinePage() {
  const [lang] = useLang()
  const t = pick(text, lang)
  // Unknown until the browser has been asked, so the first paint assumes offline and corrects itself.
  const [online, setOnline] = useState<boolean | null>(null)

  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    update()
    window.addEventListener("online", update)
    window.addEventListener("offline", update)
    return () => {
      window.removeEventListener("online", update)
      window.removeEventListener("offline", update)
    }
  }, [])

  const status = online === true ? t.back : online === false ? t.still : undefined

  return (
    <ErrorPage
      title={t.title}
      body={t.body}
      lang={lang}
      status={status}
      icon={<WifiOff aria-hidden="true" />}
    >
      {/* Retry goes to the root, which the proxy sends to the right place. Blocked while offline. */}
      <Link
        href="/"
        aria-disabled={online !== true}
        tabIndex={online === true ? undefined : -1}
        onClick={(e) => {
          if (online !== true) e.preventDefault()
        }}
        className={errorPageActionClass.primary + (online === true ? "" : " pointer-events-none opacity-60")}
      >
        {t.retry}
      </Link>
    </ErrorPage>
  )
}
