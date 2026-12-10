"use client"

import { cn } from "@/lib/utils"

interface SwitchProps {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  id?: string
  disabled?: boolean
  "aria-label"?: string
  "aria-describedby"?: string
  className?: string
  size?: "default" | "sm"
}

/**
 * Switch — binary setting control.
 * Implemented as a real <button role="switch"> so it is keyboard operable
 * (Space/Enter) and announces its checked state. The visual knob is driven by
 * `data-state`, which also lets reduced-motion users skip the slide.
 */
export function Switch({
  checked,
  onCheckedChange,
  id,
  disabled,
  className,
  size = "default",
  ...aria
}: SwitchProps) {
  const track = size === "sm" ? "h-4.5 w-8" : "h-5 w-9"
  const knob = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"
  const shift = size === "sm" ? "translate-x-3.5" : "translate-x-4"

  return (
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      data-state={checked ? "checked" : "unchecked"}
      className={cn(
        "relative inline-flex shrink-0 items-center rounded-full border transition-colors duration-[var(--dur-fast)]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        "disabled:cursor-not-allowed disabled:opacity-50",
        track,
        checked ? "border-primary bg-primary" : "border-border-strong bg-muted",
        className
      )}
      {...aria}
    >
      <span
        aria-hidden
        className={cn(
          "pointer-events-none block rounded-full bg-card shadow-xs transition-transform duration-[var(--dur-fast)] ease-[var(--ease-standard)]",
          knob,
          "translate-x-0.5",
          checked && shift
        )}
      />
    </button>
  )
}

/** Labelled switch row for settings panels. */
export function SwitchRow({
  label,
  description,
  checked,
  onCheckedChange,
  disabled,
  id,
}: {
  label: string
  description?: string
  checked: boolean
  onCheckedChange: (v: boolean) => void
  disabled?: boolean
  id?: string
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="space-y-0.5">
        <label htmlFor={id} className="text-body font-medium text-foreground">
          {label}
        </label>
        {description && <p className="text-caption text-muted-foreground">{description}</p>}
      </div>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        aria-label={label}
      />
    </div>
  )
}
