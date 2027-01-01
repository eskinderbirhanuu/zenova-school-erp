"use client"

import { useCallback, useEffect, useState } from "react"
import { pick, useLang } from "@/lib/i18n"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001/api/v1"

/** Values baked in at build time (docker build args GIT_SHA / BUILD_TIME / CC_VERSION). */
const BUILD_VERSION = process.env.NEXT_PUBLIC_CC_VERSION || "1.2.0"
const BUILD_SHA = process.env.NEXT_PUBLIC_GIT_SHA || ""
const BUILD_TIME = process.env.NEXT_PUBLIC_BUILD_TIME || ""

const COPY = {
  en: { newer: "A newer version is available — reload", reload: "Reload", stamp: "Build" },
  am: { newer: "አዲስ ስሪት ይገኛል — ገጹን ዳግም ይጫኑ", reload: "ዳግም ጫን", stamp: "ግንባታ" },
  om: { newer: "Fooyya'insi haaraan jira — irra deebi'ii fe'i", reload: "Irra deebi'i", stamp: "Ijaarsa" },
  ti: { newer: "ሓድሽ ስሪት ኣሎ — ደጊምካ ጽዓን", reload: "ደጊምካ ጽዓን", stamp: "ህንጸት" },
}

interface VersionInfo {
  version?: string
  git_sha_short?: string
  git_sha?: string
  built_at?: string
}

/** `v<version> · <sha7> · <build time>` — proves which build is on screen. */
export function formatStamp(info: VersionInfo | null): string {
  const version = info?.version || BUILD_VERSION
  const sha = (info?.git_sha_short || info?.git_sha || BUILD_SHA || "").slice(0, 7)
  const built = info?.built_at || BUILD_TIME
  const parts = [`v${version}`]
  if (sha) parts.push(sha)
  if (built) parts.push(built.replace("T", " ").replace(/\.\d+Z?$/, "").replace(/Z$/, " UTC"))
  return parts.join(" · ")
}

function useVersion(intervalMs = 60000) {
  const [info, setInfo] = useState<VersionInfo | null>(null)
  const [newer, setNewer] = useState(false)

  const check = useCallback(async () => {
    try {
      const res = await fetch(`${API}/version`, { cache: "no-store" })
      if (!res.ok) return
      const body = (await res.json()) as VersionInfo
      setInfo(body)
      const stamped = `${body.version || ""}|${body.git_sha || ""}|${body.built_at || ""}`
      const previous = sessionStorage.getItem("cc_version_stamp")
      if (previous && previous !== stamped) setNewer(true)
      if (!previous) sessionStorage.setItem("cc_version_stamp", stamped)
    } catch {
      /* the stamp is cosmetic: never break the page for it */
    }
  }, [])

  useEffect(() => {
    void check()
    const timer = setInterval(() => void check(), intervalMs)
    return () => clearInterval(timer)
  }, [check, intervalMs])

  return { info, newer }
}

/** Small stamp for the sidebar footer and the login page. */
export function BuildStamp({ className = "" }: { className?: string }) {
  const { info } = useVersion(120000)
  const [lang] = useLang()
  const t = pick(COPY, lang)
  return (
    <span
      className={`cc-build-stamp font-mono text-[10px] leading-tight ${className}`}
      title={`${t.stamp}: ${formatStamp(info)}`}
      data-testid="build-stamp"
    >
      {formatStamp(info)}
    </span>
  )
}

/** Full-width banner when the server reports a different build than the open page. */
export function NewVersionBanner() {
  const { newer } = useVersion(60000)
  const [lang] = useLang()
  const t = pick(COPY, lang)
  if (!newer) return null
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-3 bg-brand-600 px-4 py-2 text-body-sm text-white"
    >
      <span>{t.newer}</span>
      <button
        type="button"
        className="rounded-md bg-white/20 px-2 py-0.5 text-caption font-medium hover:bg-white/30"
        onClick={() => window.location.reload()}
      >
        {t.reload}
      </button>
    </div>
  )
}
