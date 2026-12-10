"use client"

import { Suspense } from "react"

import { PaymentResult } from "@/components/payments/payment-result"
import { PageSkeleton } from "@/components/ui/loading-state"

/**
 * Gateway return URL for a failed-looking redirect.
 *
 * As with the success page, the session's real status decides what is shown —
 * a user who abandons the gateway and lands here must not be told their
 * completed payment failed.
 */
export default function PaymentFailedPage() {
  return (
    <Suspense
      fallback={
        <div className="container mx-auto max-w-2xl px-4 py-10">
          <PageSkeleton />
        </div>
      }
    >
      <PaymentResult expect="failed" />
    </Suspense>
  )
}
