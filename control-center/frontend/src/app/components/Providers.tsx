"use client"

import { ReactNode } from "react"
import { ToastProvider } from "./Toast"
import { NewVersionBanner } from "./BuildStamp"

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <NewVersionBanner />
      {children}
    </ToastProvider>
  )
}
