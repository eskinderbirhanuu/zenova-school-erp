import { cn } from "@/lib/utils"

/**
 * Skeleton — placeholder shapes that reserve the exact space the real content
 * will occupy, so nothing shifts when data arrives (CLS stays at 0).
 * The shimmer animation is disabled under `prefers-reduced-motion`.
 */
function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("skeleton rounded-md", className)} aria-hidden="true" {...props} />
}

/** Convenience: a stack of text lines with a shortened last line. */
function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={cn("space-y-2", className)} aria-hidden="true">
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} className={cn("h-3.5", i === lines - 1 ? "w-2/3" : "w-full")} />
      ))}
    </div>
  )
}

export { Skeleton, SkeletonText }

