"use client"

import { useState, type ReactNode } from "react"
import { AlertTriangle } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./dialog"
import { Button } from "./button"
import { Input } from "./input"
import { Label } from "./label"
import { cn } from "@/lib/utils"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    confirm: "Confirm",
    cancel: "Cancel",
    typeToConfirm: "Type {phrase} to confirm",
  },
  am: {
    confirm: "አረጋግጥ",
    cancel: "ሰርዝ",
    typeToConfirm: "ለማረጋገጥ {phrase} ይተይቡ",
  },
  om: {
    confirm: "Mirkaneessi",
    cancel: "Haqi",
    typeToConfirm: "Mirkaneessuuf {phrase} barreessi",
  },
  ti: {
    confirm: "ኣረጋግጽ",
    cancel: "ሰርዝ",
    typeToConfirm: "ንምርግጋጽ {phrase} ጻሕፍ",
  },
}

interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  /** Explain exactly what will happen, including anything irreversible. */
  description: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  onConfirm: () => void | Promise<void>
  variant?: "default" | "destructive"
  /** Require the user to type this exact string before confirming. */
  confirmPhrase?: string
  children?: ReactNode
}

/**
 * ConfirmDialog — destructive actions must state the consequence and, for
 * high-impact operations (revoking a license, deleting a school), require an
 * explicit typed confirmation rather than a single click.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  variant = "default",
  confirmPhrase,
  children,
}: ConfirmDialogProps) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const resolvedConfirmLabel = confirmLabel ?? t.confirm
  const resolvedCancelLabel = cancelLabel ?? t.cancel
  const [phraseBefore, phraseAfter = ""] = t.typeToConfirm.split("{phrase}")
  const [typed, setTyped] = useState("")
  const [busy, setBusy] = useState(false)

  const phraseOk = !confirmPhrase || typed.trim() === confirmPhrase

  const handleConfirm = async () => {
    if (!phraseOk) return
    setBusy(true)
    try {
      await onConfirm()
      onOpenChange(false)
      setTyped("")
    } finally {
      setBusy(false)
    }
  }

  const handleOpenChange = (next: boolean) => {
    if (busy) return
    if (!next) setTyped("")
    onOpenChange(next)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md rounded-xl border-border bg-elevated p-5 gap-4">
        <DialogHeader className="gap-2">
          <div className="flex items-start gap-3">
            {variant === "destructive" && (
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                <AlertTriangle className="h-4 w-4" aria-hidden />
              </span>
            )}
            <div className="space-y-1.5">
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>{description}</DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {children}

        {confirmPhrase && (
          <div className="space-y-1.5">
            <Label htmlFor="confirm-phrase" className="text-caption">
              {phraseBefore}<span className="font-mono font-semibold">{confirmPhrase}</span>{phraseAfter}
            </Label>
            <Input
              id="confirm-phrase"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={busy}>
            {resolvedCancelLabel}
          </Button>
          <Button
            variant={variant === "destructive" ? "destructive" : "default"}
            onClick={handleConfirm}
            loading={busy}
            disabled={!phraseOk}
          >
            {resolvedConfirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * ConfirmDialogHost — renders one dialog from state the page owns (the
 * `target` / `onOpenChange` pattern used in finance/approvals and
 * corporate/employees). Pages that confirm several row actions keep a single
 * host instead of mounting one dialog per row.
 */
export function ConfirmDialogHost({
  state,
  className,
}: {
  state: {
    open: boolean
    props: Omit<ConfirmDialogProps, "open" | "onOpenChange"> | null
    close: () => void
  }
  className?: string
}) {
  if (!state.props) return null
  return (
    <div className={cn(className)}>
      <ConfirmDialog open={state.open} onOpenChange={(o) => !o && state.close()} {...state.props} />
    </div>
  )
}
