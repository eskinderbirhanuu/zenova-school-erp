"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { ArrowLeft, Pencil } from "lucide-react"
import { Button } from "./button"
import { Card } from "./card"
import { PageHeader } from "./page-header"
import { ErrorState } from "./error-state"
import { PageSkeleton } from "./loading-state"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: { edit: "Edit", back: "Back" },
  am: { edit: "አስተካክል", back: "ተመለስ" },
  om: { edit: "Gulaali", back: "Deebi'i" },
  ti: { edit: "ኣስተኻክል", back: "ተመለስ" },
}

export interface DetailField {
  label: string
  value: ReactNode
}

interface GenericDetailCardProps {
  title: string
  description?: string
  backHref?: string
  editHref?: string
  loading?: boolean
  error?: string
  onRetry?: () => void
  fields: DetailField[]
  sections?: { title: string; fields: DetailField[] }[]
  /** Header actions (status badges, print, deactivate, …). */
  actions?: ReactNode
}

/** One label/value pair. Uses <dt>/<dd> so screen readers pair them correctly. */
function Field({ label, value }: DetailField) {
  return (
    <div className="min-w-0">
      <dt className="text-caption font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 break-words text-body text-foreground">
        {value == null ? <span className="text-muted-foreground">—</span> : value}
      </dd>
    </div>
  )
}

function FieldSection({ title, fields }: { title?: string; fields: DetailField[] }) {
  return (
    <Card>
      {title && (
        <div className="border-b border-border px-4 py-3 sm:px-5">
          <h2 className="text-body font-semibold">{title}</h2>
        </div>
      )}
      <dl className="grid grid-cols-1 gap-x-6 gap-y-4 p-4 sm:grid-cols-2 lg:grid-cols-3 sm:p-5">
        {fields.map((field, i) => (
          <Field key={`${field.label}-${i}`} {...field} />
        ))}
      </dl>
    </Card>
  )
}

/**
 * GenericDetailCard — the canonical record/detail view.
 *
 * A detail page answers "what is this record and what state is it in" without
 * scrolling: identity fields first, then grouped sections. Values render in a
 * definition list (not a fake form) so the semantics match the content, and
 * long values wrap instead of truncating — an ERP must never hide data.
 */
export function GenericDetailCard({
  title,
  description,
  backHref,
  editHref,
  loading,
  error,
  onRetry,
  fields,
  sections,
  actions,
}: GenericDetailCardProps) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  if (loading) return <PageSkeleton />
  if (error) return <ErrorState message={error} onRetry={onRetry} />

  return (
    <div className="space-y-5">
      <PageHeader
        title={title}
        description={description}
        actions={
          <>
            {actions}
            {editHref && (
              <Button asChild variant="outline" size="sm">
                <Link href={editHref}>
                  <Pencil aria-hidden />
                  {t.edit}
                </Link>
              </Button>
            )}
            {backHref && (
              <Button asChild variant="ghost" size="sm">
                <Link href={backHref}>
                  <ArrowLeft aria-hidden />
                  {t.back}
                </Link>
              </Button>
            )}
          </>
        }
      />

      <FieldSection fields={fields} />

      {sections?.map((section, i) => (
        <FieldSection key={`${section.title}-${i}`} title={section.title} fields={section.fields} />
      ))}
    </div>
  )
}

