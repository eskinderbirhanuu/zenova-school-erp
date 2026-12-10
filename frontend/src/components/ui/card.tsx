import * as React from "react"
import { cn } from "@/lib/utils"
import { cva, type VariantProps } from "class-variance-authority"

/**
 * Card — a bordered surface, not a floating gradient panel.
 * Elevation is opt-in: content cards keep the default border-first treatment
 * and only overlays/modals use `shadow="md" | "lg"`.
 */
const cardVariants = cva(
  cn(
    "rounded-lg border border-border bg-card text-card-foreground",
    "transition-shadow duration-[var(--dur-base)] ease-[var(--ease-standard)]"
  ),
  {
    variants: {
      shadow: {
        none: "",
        xs: "shadow-xs",
        default: "shadow-xs hover:shadow-sm",
        md: "shadow-md",
        lg: "shadow-lg",
        /** Legacy alias — resolves to the standard card treatment. */
        colored: "shadow-xs hover:shadow-sm",
        /** Frosted variant; only over a photographic or coloured backdrop. */
        glass: "bg-card/80 backdrop-blur-md shadow-xs",
      },
      /** Coloured rail on the leading edge for status-carrying cards. */
      rail: {
        none: "",
        primary: "border-l-[3px] border-l-primary",
        success: "border-l-[3px] border-l-success",
        warning: "border-l-[3px] border-l-warning",
        destructive: "border-l-[3px] border-l-destructive",
        info: "border-l-[3px] border-l-info",
      },
      interactive: {
        true: "cursor-pointer hover:border-border-strong hover:shadow-sm",
        false: "",
      },
    },
    defaultVariants: {
      shadow: "default",
      rail: "none",
      interactive: false,
    },
  }
)

export interface CardProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof cardVariants> {}

const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, shadow, rail, interactive, ...props }, ref) => (
    <div ref={ref} className={cn(cardVariants({ shadow, rail, interactive }), className)} {...props} />
  )
)
Card.displayName = "Card"

const CardHeader = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn("flex flex-col gap-1 p-4 sm:p-5", className)} {...props} />
  )
)
CardHeader.displayName = "CardHeader"

const CardTitle = React.forwardRef<HTMLHeadingElement, React.HTMLAttributes<HTMLHeadingElement>>(
  ({ className, ...props }, ref) => (
    <h3 ref={ref} className={cn("text-body font-semibold leading-tight tracking-tight", className)} {...props} />
  )
)
CardTitle.displayName = "CardTitle"

const CardDescription = React.forwardRef<HTMLParagraphElement, React.HTMLAttributes<HTMLParagraphElement>>(
  ({ className, ...props }, ref) => (
    <p ref={ref} className={cn("text-caption text-muted-foreground", className)} {...props} />
  )
)
CardDescription.displayName = "CardDescription"

const CardContent = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn("p-4 pt-0 sm:p-5 sm:pt-0", className)} {...props} />
  )
)
CardContent.displayName = "CardContent"

const CardFooter = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn("flex items-center gap-2 border-t border-border/70 p-4 pt-3 sm:px-5", className)}
      {...props}
    />
  )
)
CardFooter.displayName = "CardFooter"

/** Card header row that places a title beside controls. */
const CardToolbar = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-4 py-3 sm:px-5",
        className
      )}
      {...props}
    />
  )
)
CardToolbar.displayName = "CardToolbar"

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardDescription,
  CardContent,
  CardToolbar,
  cardVariants,
}

