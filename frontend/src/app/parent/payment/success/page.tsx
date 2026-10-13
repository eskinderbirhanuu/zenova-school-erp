"use client"

import { Suspense } from "react"

import { PaymentResult } from "@/components/payments/payment-result"
import { PageSkeleton } from "@/components/ui/loading-state"

/**
 * Gateway return URL for a successful-looking redirect.
 *
 * The rendered result comes from the session's real status — landing here does
 * not by itself mean the payment succeeded (see PaymentResult).
 */
export default function PaymentSuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="container mx-auto max-w-2xl px-4 py-10">
          <PageSkeleton />
        </div>
      }
    >
      <PaymentResult expect="success" />
    </Suspense>
  )
}
