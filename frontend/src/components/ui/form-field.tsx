"use client"

import { useId, type ReactNode } from "react"
import { AlertCircle } from "lucide-react"
import { Label } from "./label"
import { cn } from "@/lib/utils"

interface FormFieldProps {
  label: string
  /** Provide a control and spread the generated id onto it. */
  children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean; "aria-required"?: boolean }) => ReactNode
  /** Guidance shown under the control — write the format or the expectation. */
  hint?: string
  /** Validation message. Presence of this prop marks the field invalid. */
  error?: string
  required?: boolean
  className?: string
  /** Renders the optional marker next to the label. */
  optional?: boolean
}

/**
 * FormField — the only sanctioned way to render a labelled control.
 * Guarantees four things the old forms missed:
 *  1. a visible, programmatically associated <label> (never placeholder-only),
 *  2. helper text announced via aria-describedby,
 *  3. the error announced inline (aria-invalid + role="alert") right where the
 *     user is looking,
 *  4. a required indicator that is also exposed to assistive tech.
 */
export function FormField({
  label,
  children,
  hint,
  error,
  required,
  optional,
  className,
}: FormFieldProps) {
  const uid = useId()
  const id = `field-${uid}`
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined
  const invalid = Boolean(error)

  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id} className="flex items-center gap-1">
        {label}
        {required && (
          <span className="text-destructive" aria-hidden>
            *
          </span>
        )}
        {optional && !required && (
          <span className="font-normal text-muted-foreground">(optional)</span>
        )}
        {required && <span className="sr-only">(required)</span>}
      </Label>

      {children({
        id,
        "aria-describedby": describedBy,
        "aria-invalid": invalid || undefined,
        "aria-required": required || undefined,
      })}

      {error && (
        <p id={errorId} role="alert" className="flex items-start gap-1.5 text-caption text-destructive">
          <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      )}
      {hint && (
        <p id={hintId} className="text-caption text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  )
}

/**
 * FieldGrid — consistent responsive layout for form sections.
 * One column on phones, two from `sm`, so labels never wrap awkwardly.
 */
export function FieldGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("grid gap-4 sm:grid-cols-2", className)}>{children}</div>
}

/** FieldSection — groups related fields under a small heading. */
export function FieldSection({
  title,
  description,
  children,
  className,
}: {
  title: string
  description?: string
  children: ReactNode
  className?: string
}) {
  return (
    <fieldset className={cn("space-y-4", className)}>
      <legend className="sr-only">{title}</legend>
      <div className="space-y-0.5 border-b border-border pb-2">
        <h3 className="text-body font-semibold">{title}</h3>
        {description && <p className="text-caption text-muted-foreground">{description}</p>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  )
}
