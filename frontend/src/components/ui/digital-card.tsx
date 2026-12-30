"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { pick, useLang } from "@/lib/i18n"
import { QRBlock } from "./qr-block"

export interface DigitalCardProps {
  /** The school's name, printed at the top of the card. */
  schoolName: string
  holderName: string
  /** For example "Student · Class 4B" or "Teacher · Mathematics". */
  holderRole: string
  cardNumber: string
  /** Formatted date, for example "30 Jun 2027". */
  validUntil: string
  /** Missing photo shows initials and a "Photo missing" note, never a broken image. */
  photoUrl?: string | null
  side?: "front" | "back"
  /** Printed on the back, for example "If found, return to the school office." */
  backNote?: string
  /** Encoded on the back when provided. */
  qrValue?: string | null
  className?: string
}

const COPY = {
  en: {
    cardName: "School card",
    notGov: "School card only. This is not a government identity document.",
    photoMissing: "Photo missing",
    validUntil: "Valid until {date}",
    qrLabel: "Card code for {name}",
    ariaLabel: "{card}, {name}",
  },
  am: {
    cardName: "የትምህርት ቤት ካርድ",
    notGov: "የትምህርት ቤት ካርድ ብቻ። ይህ የመንግስት መታወቂያ ሰነድ አይደለም።",
    photoMissing: "ፎቶ አልተገኘም",
    validUntil: "እስከ {date} ድረስ ይሠራል",
    qrLabel: "የካርድ ኮድ ለ{name}",
    ariaLabel: "{card}፣ {name}",
  },
  om: {
    cardName: "Kaardii Mana Barumsaa",
    notGov: "Kaardii mana barumsaa qofa. Kun galmee eenyummaa mootummaa miti.",
    photoMissing: "Suuraan hin jiru",
    validUntil: "Hanga {date}tti dhimmama",
    qrLabel: "Koodii kaardii kan {name}",
    ariaLabel: "{card}, {name}",
  },
  ti: {
    cardName: "ካርድ ቤት ትምህርቲ",
    notGov: "ካርድ ቤት ትምህርቲ ጥራይ። እዚ ሰነድ መንነት መንግስቲ ኣይኮነን።",
    photoMissing: "ፎቶ የለን",
    validUntil: "ክሳብ {date} ይጸንቕ",
    qrLabel: "ኮድ ካርድ ን{name}",
    ariaLabel: "{card}፣ {name}",
  },
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase()
}

/**
 * Digital school card, sized to the CR80 ratio (85.6 × 53.98 mm). Stays light for print: it keeps
 * the surface and ink tokens, and print: utilities force white and black. It is always labelled as
 * a school card, never as a government ID.
 */
export function DigitalCard({
  schoolName,
  holderName,
  holderRole,
  cardNumber,
  validUntil,
  photoUrl,
  side = "front",
  backNote,
  qrValue,
  className,
}: DigitalCardProps) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  return (
    <article
      aria-label={t.ariaLabel.replace("{card}", t.cardName).replace("{name}", holderName)}
      data-side={side}
      className={cn(
        "relative flex aspect-[85.6/53.98] w-full max-w-[340px] flex-col justify-between overflow-hidden rounded-[var(--r-md)] border border-line bg-surface p-4 text-ink-900 shadow-[var(--shadow-float)] print:border-black print:bg-white print:text-black print:shadow-none",
        className,
      )}
    >
      {side === "front" ? (
        <>
          <header className="flex items-center justify-between gap-2">
            <p className="min-w-0 truncate text-[length:var(--fs-13)] font-semibold text-brand-700 print:text-black">
              {schoolName}
            </p>
            <span className="shrink-0 text-[length:var(--fs-12)] text-ink-500">{t.cardName}</span>
          </header>
          <div className="flex items-end gap-3">
            {photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- card photo is a short-lived signed URL, not optimised
              <img
                src={photoUrl}
                alt=""
                className="h-16 w-14 shrink-0 rounded-[var(--r-sm)] border border-line object-cover"
              />
            ) : (
              <span
                role="img"
                aria-label={t.photoMissing}
                className="flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-[var(--r-sm)] border border-dashed border-line bg-hover text-center text-[length:var(--fs-12)] font-semibold text-ink-500"
              >
                {initials(holderName) || "—"}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-[length:var(--fs-16)] font-semibold">{holderName}</p>
              <p className="truncate text-[length:var(--fs-12)] text-ink-700">{holderRole}</p>
              {!photoUrl ? <p className="text-[length:var(--fs-12)] text-ink-500">{t.photoMissing}</p> : null}
            </div>
          </div>
          <footer className="flex items-end justify-between gap-2 text-[length:var(--fs-12)] text-ink-700">
            <span className="font-mono tabular-nums">{cardNumber}</span>
            <span className="tabular-nums">{t.validUntil.replace("{date}", validUntil)}</span>
          </footer>
        </>
      ) : (
        <div className="flex h-full flex-col justify-between gap-2">
          <p className="text-[length:var(--fs-12)] text-ink-700">{t.notGov}</p>
          {backNote ? <p className="text-[length:var(--fs-13)]">{backNote}</p> : null}
          {qrValue ? (
            <div className="self-end">
              <QRBlock value={qrValue} label={t.qrLabel.replace("{name}", holderName)} size={96} />
            </div>
          ) : null}
        </div>
      )}
    </article>
  )
}
