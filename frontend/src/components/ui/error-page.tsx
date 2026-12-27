import * as React from "react"

import { cn } from "@/lib/utils"

import type { Lang } from "@/lib/i18n"

export type ErrorPageLang = Lang

export interface ErrorPageProps {
  /** Short status code shown large, for example "404". Omit for pages without one. */
  code?: string
  title: string
  body: string
  /** Lucide-style icon node, rendered at 56 px. */
  icon?: React.ReactNode
  /** Actions: links or buttons. Use `errorPageActionClass` for primary and secondary styling. */
  children?: React.ReactNode
  /** Optional line under the body, for example a live status message. */
  status?: React.ReactNode
  lang?: ErrorPageLang
  className?: string
  /** Use "div" when the page sits inside an existing <main> landmark (segment error states). */
  as?: "main" | "div"
}

/** Class strings for actions inside ErrorPage. Primary is the one next step; secondary is the rest. */
export const errorPageActionClass = {
  primary:
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--r-sm)] bg-brand-600 px-4 text-[length:var(--fs-14)] font-medium text-surface hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-focus",
  secondary:
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--r-sm)] border border-line bg-surface px-4 text-[length:var(--fs-14)] font-medium text-ink-900 hover:bg-hover focus-visible:outline-2 focus-visible:outline-focus",
} as const

/**
 * Full-page message for not-found and offline states. Presentation only: the page supplies the
 * copy (both languages) and the actions. The main landmark keeps the focus order simple.
 */
export function ErrorPage({
  code,
  title,
  body,
  icon,
  children,
  status,
  lang = "en",
  className,
  as: Tag = "main",
}: ErrorPageProps) {
  return (
    <Tag
      lang={lang}
      className={cn(
        "flex min-h-[70vh] flex-col items-center justify-center gap-3 bg-canvas px-4 py-10 text-center text-ink-900",
        className,
      )}
    >
      {code ? (
        <p aria-hidden="true" className="text-[length:var(--fs-32)] font-bold tabular-nums text-brand-500">
          {code}
        </p>
      ) : null}
      {icon ? <div className="text-brand-600 [&_svg]:h-14 [&_svg]:w-14 [&_svg]:stroke-[1.5]">{icon}</div> : null}
      <h1 className="text-[length:var(--fs-20)] font-semibold leading-snug">{title}</h1>
      <p className="max-w-[42ch] text-[length:var(--fs-14)] text-ink-700">{body}</p>
      {status ? <p role="status" className="text-[length:var(--fs-13)] text-ink-500">{status}</p> : null}
      {children ? <div className="mt-2 flex flex-wrap items-center justify-center gap-2">{children}</div> : null}
    </Tag>
  )
}
