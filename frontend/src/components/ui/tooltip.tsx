"use client"

import { type ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * Tooltip — lightweight, dependency-free hint shown on hover and on keyboard
 * focus (so it is reachable without a mouse).
 *
 * Accessibility contract: a tooltip is an *enhancement*, never the only label.
 * Icon-only triggers must still carry an `aria-label`; the tooltip only repeats
 * that information visually.
 */
export function Tooltip({
  content,
  children,
  side = "top",
  className,
  delay = 150,
}: {
  content: ReactNode
  children: ReactNode
  side?: "top" | "bottom" | "left" | "right"
  className?: string
  delay?: number
}) {
  const position = {
    top: "bottom-full left-1/2 -translate-x-1/2 mb-2",
    bottom: "top-full left-1/2 -translate-x-1/2 mt-2",
    left: "right-full top-1/2 -translate-y-1/2 mr-2",
    right: "left-full top-1/2 -translate-y-1/2 ml-2",
  }[side]

  return (
    <span className={cn("group/tooltip relative inline-flex", className)}>
      {children}
      <span
        role="tooltip"
        style={{ transitionDelay: `${delay}ms` }}
        className={cn(
          "pointer-events-none absolute z-50 w-max max-w-[16rem] rounded-md border border-border bg-elevated px-2 py-1",
          "text-micro font-medium text-foreground shadow-md",
          "opacity-0 transition-opacity duration-[var(--dur-fast)]",
          "group-hover/tooltip:opacity-100 group-focus-within/tooltip:opacity-100",
          position
        )}
      >
        {content}
      </span>
    </span>
  )
}
