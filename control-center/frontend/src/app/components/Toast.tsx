"use client"

import { useState, useCallback, createContext, useContext, ReactNode } from "react"
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from "lucide-react"

type ToastType = "success" | "error" | "warning" | "info"

interface Toast {
  id: string
  type: ToastType
  title: string
  message?: string
  duration?: number
  action?: { label: string; onClick: () => void }
}

interface ToastContextType {
  toasts: Toast[]
  showToast: (toast: Omit<Toast, "id">) => string
  dismissToast: (id: string) => void
}

const ToastContext = createContext<ToastContextType | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])

  const showToast = useCallback((toast: Omit<Toast, "id">) => {
    const id = Math.random().toString(36).slice(2)
    const newToast = { ...toast, id }
    setToasts(prev => [...prev, newToast])

    if (toast.duration !== 0) {
      setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== id))
      }, toast.duration ?? 5000)
    }
    return id
  }, [])

  const dismissToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id))
  }, [])

  return (
    <ToastContext.Provider value={{ toasts, showToast, dismissToast }}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </ToastContext.Provider>
  )
}

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) throw new Error("useToast must be used within ToastProvider")
  return context
}

function ToastContainer({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: string) => void }) {
  if (toasts.length === 0) return null

  return (
    <div className="fixed bottom-6 right-6 z-[800] flex flex-col gap-3 max-w-sm w-full">
      {toasts.map(toast => (
        <Toast key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  )
}

function Toast({ toast, onDismiss }: { toast: Toast; onDismiss: (id: string) => void }) {
  const icons = {
    success: CheckCircle2,
    error: AlertCircle,
    warning: AlertTriangle,
    info: Info,
  }
  const Icon = icons[toast.type]

  const baseClasses = "flex items-start gap-3 rounded-xl px-4 py-3 shadow-xl animate-slide-in-right max-w-sm w-full"
  const typeClasses = {
    success: "bg-success-600 text-white",
    error: "bg-error-600 text-white",
    warning: "bg-warning-600 text-white",
    info: "bg-brand-600 text-white",
  }

  return (
    <div className={`${baseClasses} ${typeClasses[toast.type]}`}>
      <Icon className="h-5 w-5 shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-sm">{toast.title}</p>
        {toast.message && <p className="mt-1 text-xs opacity-90">{toast.message}</p>}
        {toast.action && (
          <button
            onClick={() => { toast.action?.onClick(); onDismiss(toast.id); }}
            className="mt-2 text-xs font-medium underline hover:no-underline"
          >
            {toast.action.label}
          </button>
        )}
      </div>
      <button
        onClick={() => onDismiss(toast.id)}
        className="shrink-0 opacity-70 hover:opacity-100 text-lg leading-none"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}

export function toast() {
  return useToast()
}

export function successToast(title: string, message?: string, options?: Partial<Toast>) {
  const { showToast } = useToast()
  return showToast({ type: "success", title, message, ...options })
}

export function errorToast(title: string, message?: string, options?: Partial<Toast>) {
  const { showToast } = useToast()
  return showToast({ type: "error", title, message, ...options })
}

export function warningToast(title: string, message?: string, options?: Partial<Toast>) {
  const { showToast } = useToast()
  return showToast({ type: "warning", title, message, ...options })
}

export function infoToast(title: string, message?: string, options?: Partial<Toast>) {
  const { showToast } = useToast()
  return showToast({ type: "info", title, message, ...options })
}