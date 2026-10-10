"use client"

import type { ReactNode } from "react"

interface ChartsGridProps {
  // Accepts any number of children — grids are used with 1 widget
  // (registrar grades) as well as 2 (super-admin Services + Alerts).
  children: ReactNode
  className?: string
}

export default function ChartsGrid({ children, className = "lg:grid-cols-7" }: ChartsGridProps) {
  return <div className={`grid gap-6 ${className}`}>{children}</div>
}
