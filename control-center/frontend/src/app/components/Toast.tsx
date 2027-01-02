"use client"

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react"
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react"
import { cx } from "./ui"

type ToastTone = "success" | "error" | "info"
interface ToastItem {
  id: number
  message: string
  tone: ToastTone
}

interface ToastApi {
  success: (message: string) => void
  error: (message: string) => void
  info: (message: string) => void
}

const ToastContext = createContext<ToastApi>({ success: () => undefined, error: () => undefined, info: () => undefined })

export function useToast(): ToastApi {
  return useContext(ToastContext)
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])

  const dismiss = useCallback((id: number) => setItems((prev) => prev.filter((i) => i.id !== id)), [])

  const push = useCallback(
    (message: string, tone: ToastTone) => {
      const id = Date.now() + Math.random()
      setItems((prev) => [...prev.slice(-3), { id, message, tone }])
      setTimeout(() => dismiss(id), tone === "error" ? 6500 : 4200)
    },
    [dismiss],
  )

  const api = useMemo<ToastApi>(
    () => ({
      success: (m) => push(m, "success"),
      error: (m) => push(m, "error"),
      info: (m) => push(m, "info"),
    }),
    [push],
  )

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div aria-live="polite" aria-atomic="false" className="pointer-events-none fixed bottom-4 right-4 z-[70] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2">
        {items.map((item) => {
          const Icon = item.tone === "success" ? CheckCircle2 : item.tone === "error" ? AlertTriangle : Info
          return (
            <div
              key={item.id}
              role={item.tone === "error" ? "alert" : "status"}
              className={cx(
                "pointer-events-auto flex items-start gap-2.5 rounded-card border bg-panel px-3.5 py-3 text-sm shadow-pop animate-slide-up",
                item.tone === "success" && "border-success-200",
                item.tone === "error" && "border-danger-200",
                item.tone === "info" && "border-line",
              )}
            >
              <Icon
                className={cx(
                  "mt-0.5 h-4 w-4 shrink-0",
                  item.tone === "success" && "text-success-600",
                  item.tone === "error" && "text-danger-600",
                  item.tone === "info" && "text-info-600",
                )}
                aria-hidden
              />
              <p className="min-w-0 flex-1 text-ink">{item.message}</p>
              <button type="button" onClick={() => dismiss(item.id)} className="rounded p-0.5 text-subtle hover:text-ink" aria-label="Close">
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}
