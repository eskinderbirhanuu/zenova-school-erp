"use client"

import { useState, useCallback, useId } from "react"
import { X, CheckCircle2, AlertTriangle, AlertCircle } from "lucide-react"
import { useDialogA11y } from "../hooks/useDialogA11y"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: { confirm: "Confirm", cancel: "Cancel", processing: "Processing…" },
  am: { confirm: "አረጋግጥ", cancel: "ሰርዝ", processing: "በመሰራት ላይ…" },
  om: { confirm: "Mirkaneessi", cancel: "Haquu", processing: "Hojii irra jira…" },
  ti: { confirm: "ኣረጋግጽ", cancel: "ሰርዝ", processing: "ኣብ ስራሕ ላይ…" },
}

interface ConfirmModalProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  message: string
  confirmText?: string
  cancelText?: string
  variant?: "danger" | "warning" | "info"
  loading?: boolean
}

export function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText,
  cancelText,
  variant = "danger",
  loading = false,
}: ConfirmModalProps) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const titleId = useId()
  const descId = useId()
  const dialogRef = useDialogA11y<HTMLDivElement>(isOpen, onClose)

  const variantStyles = {
    danger: {
      icon: AlertCircle,
      iconColor: "text-error-500",
      bgColor: "bg-error-50 dark:bg-error-900/20",
      borderColor: "border-error-200 dark:border-error-800",
      btnColor: "bg-error-600 hover:bg-error-700",
      btnHover: "hover:bg-error-700",
      textColor: "text-error-700 dark:text-error-300",
    },
    warning: {
      icon: AlertTriangle,
      iconColor: "text-warning-500",
      bgColor: "bg-warning-50 dark:bg-warning-900/20",
      borderColor: "border-warning-200 dark:border-warning-800",
      btnColor: "bg-warning-600 hover:bg-warning-700",
      btnHover: "hover:bg-warning-700",
      textColor: "text-warning-700 dark:text-warning-300",
    },
    info: {
      icon: AlertCircle,
      iconColor: "text-info-500",
      bgColor: "bg-info-50 dark:bg-info-900/20",
      borderColor: "border-info-200 dark:border-info-800",
      btnColor: "bg-info-600 hover:bg-info-700",
      btnHover: "hover:bg-info-700",
      textColor: "text-info-700 dark:text-info-300",
    },
  }

  const style = variantStyles[variant]

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-[500] flex items-center justify-center p-4 animate-fade-in">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm animate-fade-in" onClick={onClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        tabIndex={-1}
        className={`relative w-full max-w-md ${style.bgColor} rounded-2xl border ${style.borderColor} shadow-2xl animate-scale-in`}
      >
        <div className="flex items-start gap-4 p-5">
          <div className={`flex h-10 w-10 items-center justify-center rounded-xl shrink-0 ${style.iconColor}/10`}>
            <style.icon className={`h-5 w-5 ${style.iconColor}`} />
          </div>
          <div className="flex-1">
            <h3 id={titleId} className="text-h4 font-semibold text-slate-900 dark:text-white">{title}</h3>
            <p id={descId} className="mt-1.5 text-body-sm text-slate-600 dark:text-slate-400">{message}</p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-slate-200 dark:border-slate-700 rounded-b-2xl">
          <button
            onClick={onClose}
            disabled={loading}
            className="btn btn-secondary"
          >
            {cancelText ?? t.cancel}
          </button>
          <button
            onClick={() => { onConfirm(); onClose(); }}
            disabled={loading}
            className={`btn ${style.btnColor} ${style.btnHover}`}
          >
            {loading ? (
              <>
                <svg className="h-4 w-4 animate-spin mr-2" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                {t.processing}
              </>
            ) : confirmText ?? t.confirm}
          </button>
        </div>
      </div>
    </div>
  )
}

export function useConfirm() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [state, setState] = useState<{
    isOpen: boolean
    title: string
    message: string
    onConfirm: () => void
    variant?: "danger" | "warning" | "info"
    confirmText?: string
    cancelText?: string
  }>({
    isOpen: false,
    title: "",
    message: "",
    onConfirm: () => {},
  })

  const open = useCallback((
    title: string,
    message: string,
    onConfirm: () => void,
    options?: {
      variant?: "danger" | "warning" | "info"
      confirmText?: string
      cancelText?: string
    }
  ) => {
    setState({
      isOpen: true,
      title,
      message,
      onConfirm,
      variant: options?.variant || "danger",
      confirmText: options?.confirmText || t.confirm,
      cancelText: options?.cancelText || t.cancel,
    })
  }, [t])

  const close = useCallback(() => {
    setState(prev => ({ ...prev, isOpen: false }))
  }, [])

  return {
    ...state,
    open,
    close,
  }
}