"use client"

import type { ReactNode } from "react"
import { AppShell } from "./AppShell"

/** Client boundary for pages that need the hook-based shell. */
export function ShellOnly({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>
}
