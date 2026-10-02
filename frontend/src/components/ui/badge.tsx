import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

/**
 * Badge — compact status/attribute pill.
 * Semantic variants pair a subtle tinted background with a strong text colour
 * from the same token family, so contrast holds in both themes.
 * `size="micro"` is for dense tables; never drop below 12px for prose.
 */
const badgeVariants = cva(
  cn(
    "inline-flex items-center gap-1 rounded-md border font-medium whitespace-nowrap",
    "focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
  ),
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-border bg-secondary text-secondary-foreground",
        outline: "border-border-strong bg-card text-foreground",
        success: "border-success/25 bg-success-subtle text-success",
        warning: "border-warning/25 bg-warning-subtle text-warning",
        info: "border-info/25 bg-info-subtle text-info",
        destructive: "border-destructive/25 bg-destructive-subtle text-destructive",
        muted: "border-border bg-muted text-muted-foreground",
      },
      size: {
        micro: "px-1.5 py-0 text-micro",
        default: "px-2 py-0.5 text-caption",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  /** Renders a leading status dot instead of relying on colour alone. */
  dot?: boolean
}

const DOT_TONES: Record<string, string> = {
  default: "bg-primary-foreground",
  secondary: "bg-muted-foreground",
  outline: "bg-muted-foreground",
  success: "bg-success",
  warning: "bg-warning",
  info: "bg-info",
  destructive: "bg-destructive",
  muted: "bg-muted-foreground",
}

function Badge({ className, variant, size, dot, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant, size }), className)} {...props}>
      {dot && (
        <span
          aria-hidden
          className={cn("h-1.5 w-1.5 shrink-0 rounded-full", DOT_TONES[variant || "default"])}
        />
      )}
      {children}
    </span>
  )
}

export { Badge, badgeVariants }

