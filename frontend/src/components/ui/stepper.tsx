import * as React from "react"
import { Check } from "lucide-react"

import { cn } from "@/lib/utils"

export interface StepperStep {
  id: string
  label: string
  description?: string
}

export interface StepperProps {
  steps: StepperStep[]
  /** Zero-based index of the step the user is on. Earlier steps are complete, later ones upcoming. */
  currentIndex: number
  /** Marks the current step as needing attention (e.g. validation failed on submit). */
  hasError?: boolean
  /** Accessible name for the step list. */
  ariaLabel?: string
  /** Screen-reader status words. Pass translated strings. */
  statusLabels?: { complete?: string; current?: string; error?: string; upcoming?: string }
}

type StepStatus = "complete" | "current" | "error" | "upcoming"

const defaultStatusLabels = {
  complete: "Done",
  current: "Current step",
  error: "Needs attention",
  upcoming: "Not started",
}

/**
 * Horizontal progress through a multi-step form (for example, the student registration wizard).
 * Presentational only: the page owns navigation and validation.
 */
export function Stepper({ steps, currentIndex, hasError = false, ariaLabel = "Progress", statusLabels }: StepperProps) {
  const words = { ...defaultStatusLabels, ...statusLabels }
  return (
    <ol aria-label={ariaLabel} className="flex w-full flex-col gap-3 sm:flex-row sm:items-start">
      {steps.map((step, index) => {
        const status: StepStatus =
          index < currentIndex ? "complete" : index === currentIndex ? (hasError ? "error" : "current") : "upcoming"
        const isLast = index === steps.length - 1
        return (
          <li
            key={step.id}
            aria-current={index === currentIndex ? "step" : undefined}
            className="flex min-w-0 flex-1 items-start gap-3"
          >
            <div className="flex flex-col items-center">
              <span
                className={cn(
                  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[length:var(--fs-13)] font-semibold",
                  status === "complete" && "border-brand-600 bg-brand-600 text-surface",
                  status === "current" && "border-brand-500 bg-brand-50 text-brand-700",
                  status === "error" && "border-danger bg-danger-bg text-danger",
                  status === "upcoming" && "border-line bg-surface text-ink-500",
                )}
              >
                {status === "complete" ? <Check className="h-4 w-4" aria-hidden="true" /> : index + 1}
              </span>
              {!isLast ? (
                <span
                  aria-hidden="true"
                  className={cn("mt-1 hidden h-px w-full min-w-6 flex-1 sm:block", status === "complete" ? "bg-brand-600" : "bg-line")}
                />
              ) : null}
            </div>
            <div className="min-w-0 pb-2">
              <p className={cn("text-[length:var(--fs-14)] font-medium", status === "upcoming" ? "text-ink-500" : "text-ink-900")}>
                <span className="sr-only">{words[status]}: </span>
                {step.label}
              </p>
              {step.description ? (
                <p className="text-[length:var(--fs-12)] text-ink-500">{step.description}</p>
              ) : null}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
