"use client"

import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { X } from "lucide-react"

import { cn } from "@/lib/utils"

export type DrawerSide = "start" | "end" | "bottom"

const sideClass: Record<DrawerSide, string> = {
  start: "inset-y-0 start-0 h-full w-[min(360px,88vw)] rounded-e-[var(--r-lg)] border-e",
  end: "inset-y-0 end-0 h-full w-[min(360px,88vw)] rounded-s-[var(--r-lg)] border-s",
  bottom: "inset-x-0 bottom-0 max-h-[85vh] rounded-t-[var(--r-lg)] border-t",
}

export interface DrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Required: names the dialog for screen readers. */
  title: string
  description?: string
  side?: DrawerSide
  /** Accessible name for the close button. */
  closeLabel?: string
  children: React.ReactNode
  footer?: React.ReactNode
}

/**
 * Side or bottom sheet built on the Radix dialog (focus trap, Escape to close, scroll lock).
 * Use for secondary panels such as filters, record details and a mobile "more" menu.
 */
export function Drawer({
  open,
  onOpenChange,
  title,
  description,
  side = "end",
  closeLabel = "Close",
  children,
  footer,
}: DrawerProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <DialogPrimitive.Content
          data-side={side}
          className={cn(
            "fixed z-50 flex flex-col gap-4 bg-surface p-[var(--sp-5)] text-ink-900 shadow-lg outline-none",
            sideClass[side],
          )}
        >
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <DialogPrimitive.Title className="text-[length:var(--fs-16)] font-semibold">
                {title}
              </DialogPrimitive.Title>
              <DialogPrimitive.Description
                className={description ? "text-[length:var(--fs-13)] text-ink-500" : "sr-only"}
              >
                {description ?? title}
              </DialogPrimitive.Description>
            </div>
            <DialogPrimitive.Close
              aria-label={closeLabel}
              className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--r-sm)] text-ink-700 hover:bg-hover focus-visible:outline-2 focus-visible:outline-focus"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-auto">{children}</div>
          {footer ? <div className="flex flex-wrap justify-end gap-2">{footer}</div> : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
