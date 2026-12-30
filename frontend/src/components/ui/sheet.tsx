"use client"

import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { X } from "lucide-react"
import { cn } from "@/lib/utils"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: { closePanel: "Close panel" },
  am: { closePanel: "ፓነል ዝጋ" },
  om: { closePanel: "Paanaalii cufi" },
  ti: { closePanel: "ፓነል ዕጸው" },
}

/**
 * Sheet — edge-anchored panel for mobile navigation, detail drill-downs and
 * long filter forms. Built on the Dialog primitive so focus trap, Escape and
 * background inertness behave exactly like a modal.
 */
const Sheet = DialogPrimitive.Root
const SheetTrigger = DialogPrimitive.Trigger
const SheetClose = DialogPrimitive.Close

const SheetContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
    side?: "left" | "right" | "bottom"
    title: string
    description?: string
    hideTitle?: boolean
  }
>(({ className, children, side = "right", title, description, hideTitle, ...props }, ref) => {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const sideClasses = {
    right: "inset-y-0 right-0 h-full w-full max-w-sm border-l data-[state=open]:animate-slide-in-right",
    left: "inset-y-0 left-0 h-full w-full max-w-xs border-r data-[state=open]:animate-slide-in-right",
    bottom: "inset-x-0 bottom-0 max-h-[85vh] w-full rounded-t-xl border-t data-[state=open]:animate-fade-in-up",
  }[side]

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-foreground/40 backdrop-blur-[2px] data-[state=open]:animate-fade-in" />
      <DialogPrimitive.Content
        ref={ref}
        className={cn(
          "fixed z-50 flex flex-col border-border bg-elevated shadow-lg focus:outline-none",
          sideClasses,
          className
        )}
        {...props}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border px-4 py-3">
          <div className="space-y-0.5">
            <DialogPrimitive.Title className={cn("text-body font-semibold", hideTitle && "sr-only")}>
              {title}
            </DialogPrimitive.Title>
            {description && (
              <DialogPrimitive.Description className="text-caption text-muted-foreground">
                {description}
              </DialogPrimitive.Description>
            )}
          </div>
          <DialogPrimitive.Close className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <X className="h-4 w-4" aria-hidden />
            <span className="sr-only">{t.closePanel}</span>
          </DialogPrimitive.Close>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
})
SheetContent.displayName = "SheetContent"

export { Sheet, SheetTrigger, SheetClose, SheetContent }
