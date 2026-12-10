"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { ArrowLeft, Save } from "lucide-react"
import { Button } from "./button"
import { Card } from "./card"
import { PageHeader } from "./page-header"
import { ErrorState } from "./error-state"

interface GenericFormCardProps {
  title: string
  description?: string
  backHref?: string
  onSubmit?: () => void
  loading?: boolean
  saveLabel?: string
  /** Submit failure shown at the top of the form, near where the user acted. */
  error?: string
  /** Extra controls rendered next to Save (e.g. "Save & add another"). */
  secondaryActions?: ReactNode
  children: ReactNode
}

/**
 * GenericFormCard — the canonical create/edit page shell.
 *
 * Behaviour it guarantees:
 *  - a back affordance in the header (users arrive from a filtered list and must
 *    be able to return without the browser button),
 *  - one primary action, always in the same place, with an in-button spinner and
 *    a disabled state while saving,
 *  - submit errors rendered where the user is looking rather than as a toast
 *    that can disappear before it is read,
 *  - a sticky action bar on desktop so long forms never hide their Save button.
 */
export function GenericFormCard({
  title,
  description,
  backHref,
  onSubmit,
  loading,
  saveLabel = "Save",
  error,
  secondaryActions,
  children,
}: GenericFormCardProps) {
  return (
    <div className="space-y-5">
      <PageHeader
        title={title}
        description={description}
        actions={
          <div className="flex items-center gap-2">
            {backHref && (
              <Button asChild variant="ghost" size="sm">
                <Link href={backHref}>
                  <ArrowLeft aria-hidden />
                  Back
                </Link>
              </Button>
            )}
          </div>
        }
      />

      <form
        onSubmit={(e) => {
          e.preventDefault()
          onSubmit?.()
        }}
        noValidate
      >
        {error && <ErrorState message={error} className="mb-4" />}

        <Card className="p-4 sm:p-6">
          <div className="space-y-6">{children}</div>
        </Card>

        {onSubmit && (
          <div className="sticky bottom-0 z-10 mt-5 flex flex-wrap items-center justify-end gap-3 rounded-lg border border-border bg-card/95 px-4 py-3 backdrop-blur-sm">
            {backHref && (
              <Button asChild type="button" variant="outline">
                <Link href={backHref}>Cancel</Link>
              </Button>
            )}
            {secondaryActions}
            <Button type="submit" loading={loading}>
              {!loading && <Save aria-hidden />}
              {loading ? "Saving…" : saveLabel}
            </Button>
          </div>
        )}
      </form>
    </div>
  )
}
