"use client"

import { useEffect, useRef } from "react"

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Modal dialog accessibility: Escape-to-close, Tab focus trap, initial focus
 * into the dialog, and focus restoration to the invoking element on close.
 *
 * Usage: const dialogRef = useDialogA11y<HTMLDivElement>(isOpen, onClose)
 * and attach dialogRef to the dialog container (with role="dialog" aria-modal="true").
 * Safe to call unconditionally — pass `active` instead of rendering conditionally
 * around the hook.
 */
export function useDialogA11y<T extends HTMLElement = HTMLDivElement>(
  active: boolean,
  onClose: () => void
) {
  const dialogRef = useRef<T>(null)
  const restoreFocusRef = useRef<Element | null>(null)

  useEffect(() => {
    if (!active) return
    restoreFocusRef.current = document.activeElement

    const onKeyDown = (e: KeyboardEvent) => {
      const dialog = dialogRef.current
      if (!dialog) return
      if (e.key === "Escape") {
        e.preventDefault()
        onClose()
        return
      }
      if (e.key !== "Tab") return
      const items = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => el.offsetParent !== null
      )
      if (items.length === 0) {
        e.preventDefault()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      const current = document.activeElement
      if (e.shiftKey) {
        if (current === first || !dialog.contains(current)) {
          e.preventDefault()
          last.focus()
        }
      } else if (current === last || !dialog.contains(current)) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener("keydown", onKeyDown, true)
    // Move focus into the dialog on open (after paint so animations don't steal it).
    const frame = requestAnimationFrame(() => {
      const dialog = dialogRef.current
      if (!dialog) return
      const first = dialog.querySelector<HTMLElement>(FOCUSABLE_SELECTOR)
      ;(first ?? dialog).focus()
    })
    return () => {
      document.removeEventListener("keydown", onKeyDown, true)
      cancelAnimationFrame(frame)
      const prev = restoreFocusRef.current
      if (prev instanceof HTMLElement) prev.focus()
    }
  }, [active, onClose])

  return dialogRef
}
