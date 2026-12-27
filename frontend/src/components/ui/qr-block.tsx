import * as React from "react"
import { QRCodeSVG } from "qrcode.react"

import { cn } from "@/lib/utils"

export interface QRBlockProps {
  /** The text encoded in the code. When empty, no code is drawn and the missing state shows. */
  value: string | null | undefined
  /** Accessible name for the code, for example "Pickup code for Hanna K.". */
  label: string
  /** Edge length in CSS pixels. */
  size?: number
  /** Shown instead of a code when there is no value. */
  missingLabel?: string
  caption?: string
  className?: string
}

/**
 * A QR code on a fixed light background, so it scans the same in dark themes and when printed.
 * Draws SVG (not canvas), so it renders in tests and prints sharply.
 */
export function QRBlock({ value, label, size = 160, missingLabel = "No code to show", caption, className }: QRBlockProps) {
  const box = { width: size, height: size }
  return (
    <figure className={cn("inline-flex flex-col items-center gap-2", className)}>
      {value ? (
        <span className="inline-block rounded-[var(--r-sm)] bg-white p-2">
          <QRCodeSVG
            value={value}
            size={size}
            level="M"
            marginSize={0}
            bgColor="#ffffff"
            fgColor="#14201d"
            role="img"
            aria-label={label}
            style={box}
          />
        </span>
      ) : (
        <span
          role="status"
          style={box}
          className="inline-flex items-center justify-center rounded-[var(--r-sm)] border border-dashed border-line p-3 text-center text-[length:var(--fs-13)] text-ink-500"
        >
          {missingLabel}
        </span>
      )}
      {caption ? <figcaption className="text-[length:var(--fs-12)] text-ink-500">{caption}</figcaption> : null}
    </figure>
  )
}
