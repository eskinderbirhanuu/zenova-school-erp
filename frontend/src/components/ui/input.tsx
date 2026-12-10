import * as React from "react"
import { cn } from "@/lib/utils"

/**
 * Input — 36px control height, 8px radius, 1px border.
 * 16px text on touch devices prevents iOS Safari from zooming the viewport
 * when the field receives focus.
 */
const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      ref={ref}
      className={cn(
        "flex h-9 w-full rounded-md border border-input bg-card px-3 py-1 text-base text-foreground shadow-xs sm:text-sm",
        "transition-[border-color,box-shadow] duration-[var(--dur-fast)] ease-[var(--ease-standard)]",
        "placeholder:text-muted-foreground",
        "file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground",
        "hover:border-border-strong",
        "focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30",
        "disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground",
        "aria-[invalid=true]:border-destructive aria-[invalid=true]:focus-visible:ring-destructive/30",
        className
      )}
      {...props}
    />
  )
)
Input.displayName = "Input"

export { Input }

