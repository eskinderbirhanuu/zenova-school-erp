"use client"

import { forwardRef, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type InputHTMLAttributes, type TextareaHTMLAttributes } from "react"
import { AlertTriangle, Check, ChevronLeft, ChevronRight, Copy, Inbox, Loader2, X, type LucideIcon } from "lucide-react"
import { useT } from "@/lib/i18n"

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ")
}

/* ── Button ──────────────────────────────────────────────────────────────── */

type Variant = "primary" | "secondary" | "ghost" | "danger" | "gold"
type Size = "sm" | "md" | "icon"

const VARIANTS: Record<Variant, string> = {
  primary: "bg-brand-800 text-white hover:bg-brand-700 active:bg-brand-900 dark:bg-brand-500 dark:text-brand-950 dark:hover:bg-brand-400",
  secondary: "border border-line bg-panel text-ink hover:bg-panel2",
  ghost: "text-muted hover:bg-panel2 hover:text-ink",
  danger: "bg-danger-600 text-white hover:bg-danger-700",
  gold: "bg-gold-500 text-brand-950 hover:bg-gold-400",
}
const SIZES: Record<Size, string> = {
  sm: "h-8 px-2.5 text-xs gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
  icon: "h-9 w-9 justify-center",
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  icon?: LucideIcon
  loading?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", icon: Icon, loading, className, children, disabled, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cx(
        "inline-flex items-center rounded-control font-medium transition-colors focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden /> : Icon ? <Icon className="h-4 w-4 shrink-0" aria-hidden /> : null}
      {children}
    </button>
  )
})

/* ── Card / layout ───────────────────────────────────────────────────────── */

export function Card({ className, children, ...rest }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx("card", className)} {...rest}>
      {children}
    </div>
  )
}

export function CardHeader({ title, subtitle, action, className }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx("flex items-start justify-between gap-3 border-b border-line px-5 py-3.5", className)}>
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
        {subtitle ? <p className="mt-0.5 text-xs text-muted">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}

export function PageHeader({ title, subtitle, actions, badge }: { title: string; subtitle?: string; actions?: ReactNode; badge?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
          {badge}
        </div>
        {subtitle ? <p className="mt-1 max-w-2xl text-sm text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}

/* ── Badge ───────────────────────────────────────────────────────────────── */

export type Tone = "neutral" | "brand" | "success" | "warning" | "danger" | "info" | "gold"
const TONES: Record<Tone, string> = {
  neutral: "bg-panel2 text-muted ring-line",
  brand: "bg-brand-50 text-brand-700 ring-brand-200 dark:text-brand-300",
  success: "bg-success-50 text-success-700 ring-success-200",
  warning: "bg-warning-50 text-warning-700 ring-warning-200",
  danger: "bg-danger-50 text-danger-700 ring-danger-200",
  info: "bg-info-50 text-info-700 ring-info-200",
  gold: "bg-gold-100 text-gold-700 ring-gold-300",
}

export function Badge({ tone = "neutral", children, className, dot }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset", TONES[tone], className)}>
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden /> : null}
      {children}
    </span>
  )
}

/* ── StatCard ────────────────────────────────────────────────────────────── */

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "neutral",
  loading,
}: {
  label: string
  value: ReactNode
  hint?: ReactNode
  icon?: LucideIcon
  tone?: Tone
  loading?: boolean
}) {
  const iconTones: Record<Tone, string> = {
    neutral: "bg-panel2 text-muted",
    brand: "bg-brand-50 text-brand-700",
    success: "bg-success-50 text-success-700",
    warning: "bg-warning-50 text-warning-700",
    danger: "bg-danger-50 text-danger-700",
    info: "bg-info-50 text-info-700",
    gold: "bg-gold-100 text-gold-700",
  }
  return (
    <div className="card p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-muted">{label}</p>
        {Icon ? (
          <span className={cx("flex h-8 w-8 items-center justify-center rounded-control", iconTones[tone])}>
            <Icon className="h-4 w-4" aria-hidden />
          </span>
        ) : null}
      </div>
      {loading ? (
        <div className="skeleton mt-2 h-7 w-24" />
      ) : (
        <p className="tabular mt-1.5 text-2xl font-semibold tracking-tight text-ink">{value}</p>
      )}
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  )
}

/* ── States ──────────────────────────────────────────────────────────────── */

export function EmptyState({ icon: Icon = Inbox, title, body, action }: { icon?: LucideIcon; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-panel2 text-muted">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <p className="mt-3 text-sm font-semibold text-ink">{title}</p>
      {body ? <p className="mt-1 max-w-sm text-sm text-muted">{body}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  const t = useT()
  return (
    <div role="alert" className="flex flex-col items-center justify-center rounded-card border border-danger-200 bg-danger-50 px-6 py-8 text-center">
      <AlertTriangle className="h-5 w-5 text-danger-600" aria-hidden />
      <p className="mt-2 text-sm font-semibold text-danger-700">{t("common.errorTitle")}</p>
      <p className="mt-1 max-w-md text-sm text-danger-700/80">{message || t("common.errorBody")}</p>
      {onRetry ? (
        <Button variant="secondary" size="sm" className="mt-3" onClick={onRetry}>
          {t("common.retry")}
        </Button>
      ) : null}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("skeleton", className)} />
}

export function TableSkeleton({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <div className="card divide-y divide-line overflow-hidden">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex items-center gap-4 px-4 py-3">
          {Array.from({ length: cols }).map((__, c) => (
            <div key={c} className="skeleton h-4 flex-1" />
          ))}
        </div>
      ))}
    </div>
  )
}

/* ── Form fields ─────────────────────────────────────────────────────────── */

export function Field({ label, hint, error, children, htmlFor, className }: { label?: ReactNode; hint?: ReactNode; error?: string; children: ReactNode; htmlFor?: string; className?: string }) {
  return (
    <div className={className}>
      {label ? (
        <label className="label" htmlFor={htmlFor}>
          {label}
        </label>
      ) : null}
      {children}
      {error ? <p className="mt-1 text-xs text-danger-600">{error}</p> : hint ? <p className="mt-1 text-xs text-subtle">{hint}</p> : null}
    </div>
  )
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cx("field", className)} {...rest} />
})

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, rows = 3, ...rest }, ref) {
  return <textarea ref={ref} rows={rows} className={cx("field", className)} {...rest} />
})

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, ...rest }, ref) {
  return (
    <select ref={ref} className={cx("field appearance-none bg-[length:16px] pr-8", className)} {...rest}>
      {children}
    </select>
  )
})

export function Checkbox({ label, checked, onChange, disabled }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const id = useId()
  return (
    <label htmlFor={id} className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink">
      <input id={id} type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 rounded border-line text-brand-700 accent-[rgb(var(--brand-700))]" />
      {label}
    </label>
  )
}

/* ── Modal / drawer / confirm ────────────────────────────────────────────── */

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  variant = "center",
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  footer?: ReactNode
  size?: "sm" | "md" | "lg" | "xl"
  variant?: "center" | "drawer"
}) {
  const t = useT()
  const panelRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKey)
    const previous = document.activeElement as HTMLElement | null
    const focusable = panelRef.current?.querySelector<HTMLElement>("input,select,textarea,button,[href]")
    focusable?.focus()
    const overflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.removeEventListener("keydown", onKey)
      document.body.style.overflow = overflow
      previous?.focus?.()
    }
  }, [open, onClose])

  if (!open) return null
  const widths = { sm: "max-w-sm", md: "max-w-lg", lg: "max-w-2xl", xl: "max-w-4xl" }
  return (
    <div className="fixed inset-0 z-50 flex" role="presentation">
      <div className="absolute inset-0 animate-fade-in bg-brand-950/50 backdrop-blur-[2px]" onClick={onClose} aria-hidden />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === "string" ? title : undefined}
        className={cx(
          "relative z-10 flex max-h-full w-full flex-col bg-panel shadow-pop",
          variant === "drawer"
            ? "ml-auto h-full max-w-xl animate-slide-up border-l border-line sm:w-[480px]"
            : cx("m-auto max-h-[calc(100vh-2rem)] animate-slide-up rounded-card border border-line", widths[size]),
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-ink">{title}</h2>
            {description ? <p className="mt-0.5 text-sm text-muted">{description}</p> : null}
          </div>
          <button type="button" onClick={onClose} aria-label={t("common.close")} className="rounded-control p-1.5 text-muted hover:bg-panel2 hover:text-ink">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
        {children ? <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div> : null}
        {footer ? <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-panel2 px-5 py-3">{footer}</div> : null}
      </div>
    </div>
  )
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  body,
  confirmLabel,
  destructive,
  pending,
  children,
}: {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  body?: string
  confirmLabel: string
  destructive?: boolean
  pending?: boolean
  children?: ReactNode
}) {
  const t = useT()
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            {t("common.cancel")}
          </Button>
          <Button variant={destructive ? "danger" : "primary"} onClick={onConfirm} loading={pending}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {body ? <p className="text-sm text-muted">{body}</p> : null}
      {children}
    </Modal>
  )
}

/* ── Copy button ─────────────────────────────────────────────────────────── */

export function CopyButton({ value, label, className }: { value: string; label?: string; className?: string }) {
  const t = useT()
  const [done, setDone] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      const el = document.createElement("textarea")
      el.value = value
      document.body.appendChild(el)
      el.select()
      document.execCommand("copy")
      document.body.removeChild(el)
    }
    setDone(true)
    setTimeout(() => setDone(false), 1600)
  }
  return (
    <Button variant="secondary" size={label ? "sm" : "icon"} onClick={copy} aria-label={t("common.copy")} className={className} icon={done ? Check : Copy}>
      {label ? (done ? t("common.copied") : label) : null}
    </Button>
  )
}

/* ── Tabs / segmented ────────────────────────────────────────────────────── */

export function Tabs({ tabs, value, onChange, className }: { tabs: { id: string; label: string; count?: number }[]; value: string; onChange: (id: string) => void; className?: string }) {
  return (
    <div role="tablist" className={cx("flex gap-1 overflow-x-auto border-b border-line", className)}>
      {tabs.map((tab) => {
        const active = tab.id === value
        return (
          <button
            key={tab.id}
            role="tab"
            aria-selected={active}
            type="button"
            onClick={() => onChange(tab.id)}
            className={cx(
              "-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
              active ? "border-brand-700 text-ink" : "border-transparent text-muted hover:border-line hover:text-ink",
            )}
          >
            {tab.label}
            {typeof tab.count === "number" ? <span className="tabular rounded-full bg-panel2 px-1.5 text-[11px] text-muted">{tab.count}</span> : null}
          </button>
        )
      })}
    </div>
  )
}

export function Segmented<T extends string>({ options, value, onChange, ariaLabel }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void; ariaLabel?: string }) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="inline-flex rounded-control border border-line bg-panel2 p-0.5">
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          role="radio"
          aria-checked={opt.id === value}
          onClick={() => onChange(opt.id)}
          className={cx(
            "rounded-[7px] px-3 py-1.5 text-xs font-medium transition-colors",
            opt.id === value ? "bg-panel text-ink shadow-card" : "text-muted hover:text-ink",
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  )
}

/* ── Misc ────────────────────────────────────────────────────────────────── */

export function Avatar({ name, className }: { name: string; className?: string }) {
  const parts = (name || "?").trim().split(/[\s@._-]+/).filter(Boolean)
  const text = parts.length > 1 ? (parts[0][0] + parts[1][0]).toUpperCase() : (parts[0] || "?").slice(0, 2).toUpperCase()
  return (
    <span className={cx("inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-800 text-xs font-semibold text-white", className)} aria-hidden>
      {text}
    </span>
  )
}

export function Banner({ tone = "info", children, action, className }: { tone?: Tone; children: ReactNode; action?: ReactNode; className?: string }) {
  const tones: Record<Tone, string> = {
    neutral: "border-line bg-panel2 text-muted",
    brand: "border-brand-200 bg-brand-50 text-brand-800",
    success: "border-success-200 bg-success-50 text-success-700",
    warning: "border-warning-200 bg-warning-50 text-warning-700",
    danger: "border-danger-200 bg-danger-50 text-danger-700",
    info: "border-info-200 bg-info-50 text-info-700",
    gold: "border-gold-300 bg-gold-100 text-gold-700",
  }
  return (
    <div role="status" className={cx("flex flex-wrap items-center justify-between gap-2 rounded-control border px-3.5 py-2.5 text-sm", tones[tone], className)}>
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  )
}

export function Pager({ page, pages, onPage, total }: { page: number; pages: number; onPage: (p: number) => void; total?: number }) {
  const t = useT()
  if (pages <= 1) return null
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-2.5 text-xs text-muted">
      <span className="tabular">{t("common.page", { page: page + 1, pages })}</span>
      <div className="flex gap-1.5">
        <Button variant="secondary" size="sm" icon={ChevronLeft} disabled={page <= 0} onClick={() => onPage(page - 1)} aria-label={t("common.prev")} />
        <Button variant="secondary" size="sm" disabled={page >= pages - 1} onClick={() => onPage(page + 1)} aria-label={t("common.next")}>
          <ChevronRight className="h-4 w-4" aria-hidden />
        </Button>
      </div>
    </div>
  )
}

export function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line/70 py-2 text-sm last:border-0">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-right font-medium text-ink">{children}</dd>
    </div>
  )
}

export function formatApiDetail(detail: string, t: (k: string) => string): string {
  if (!detail) return t("common.failed")
  if (detail.startsWith("Cannot reach")) return t("common.network")
  if (detail === "You do not have access to this page.") return t("common.forbidden")
  return detail
}
