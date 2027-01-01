"use client"

import { memo, useState } from "react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: { tagline: "Smart School • Limitless Possibilities" },
  am: { tagline: "ብልህ ትምህርት ቤት • ያልተገደቡ አማራጮች" },
  om: { tagline: "Mana Barumsaa Ijoo • Carraa Daangaa Hin Qabne" },
  ti: { tagline: "ብልሂ ቤት ትምህርቲ • ወሰን ዘይብሉ ኣጋጣሚታት" },
}

export type LogoVariant = "full" | "mark" | "wordmark" | "compact"

interface LogoProps {
  variant?: LogoVariant
  className?: string
  showTagline?: boolean
  dark?: boolean
}

/**
 * ZENOVA Logo Component
 *
 * Official ZENOVA brand artwork lives in /public/assets/branding:
 * - zenova-logo.png / zenova-logo-dark.png → full lockup (mark + "Zenova")
 *   for light and dark backgrounds (4:1, from the logo kit header artwork)
 * - zenova-mark.png / zenova-mark-dark.png → square mark (1:1, transparent)
 *
 * Usage:
 * - variant="full" → Full lockup (welcome page, login)
 * - variant="mark" → Icon only (sidebar collapsed, favicon, mobile)
 * - variant="wordmark" → Lockup sized for headers
 * - variant="compact" → Lockup compact (dashboard header, sidebar)
 * - dark → picks the white-on-transparent mark/lockup for dark surfaces
 */
export const Logo = memo(({
  variant = "compact",
  className = "",
  showTagline = false,
  dark = false
}: LogoProps) => {
  const [imgError, setImgError] = useState(false)
  const [lang] = useLang()
  const t = pick(COPY, lang)

  const markPath = dark ? "/assets/branding/zenova-mark-dark.png" : "/assets/branding/zenova-mark.png"
  const lockupPath = dark ? "/assets/branding/zenova-logo-dark.png" : "/assets/branding/zenova-logo.png"

  const sizes: Record<LogoVariant, { w: number; h: number }> = {
    full: { w: 240, h: 60 },
    mark: { w: 48, h: 48 },
    wordmark: { w: 180, h: 45 },
    compact: { w: 160, h: 40 },
  }

  const { w, h } = sizes[variant]
  const src = variant === "mark" ? markPath : lockupPath

  // Fallback SVG if the brand image fails to load
  const FallbackLogo = () => (
    <svg width={w} height={h} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className="transition-all duration-300">
      <rect width="48" height="48" rx="12" fill={dark ? "#ffffff" : "#0B1F4D"} />
      <text x="24" y="32" textAnchor="middle" fill={dark ? "#0B1F4D" : "#ffffff"} fontSize="24" fontWeight="bold" fontFamily="system-ui">Z</text>
    </svg>
  )

  const image = imgError ? (
    <FallbackLogo />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt="ZENOVA"
      width={w}
      height={h}
      className="object-contain"
      onError={() => setImgError(true)}
    />
  )

  if (variant === "full") {
    return (
      <div className={`flex flex-col items-center ${className}`}>
        {image}
        {showTagline && (
          <p className={`text-xs mt-1 tracking-[0.2em] uppercase ${dark ? "text-white/60" : "text-gray-500"}`}>
            {t.tagline}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className={`flex items-center ${variant === "mark" ? "justify-center" : ""} ${className}`} aria-label="ZENOVA">
      {image}
    </div>
  )
})

Logo.displayName = "Logo"

export default Logo
