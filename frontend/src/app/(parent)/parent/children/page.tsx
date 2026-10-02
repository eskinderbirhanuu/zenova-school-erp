"use client"

import { useParentDashboard } from "@/hooks/queries"
import { GenericListPage } from "@/components/ui/generic-list-page"

interface PortalChild {
  id: string
  full_name: string
  student_id: string
  class_name: string
  relationship: string
  attendance_pct: number
  fees?: { status: string; amount: string; paid: string; due: string | null }[]
  grades?: { subject: string; score: number | null; grade?: string }[]
}

export default function ParentChildrenPage() {
  const { data, isLoading, error, refetch } = useParentDashboard()

  const children = ((data?.children ?? []) as PortalChild[])

  return (
    <GenericListPage
      title="My Children"
      description="View your children's academic information"
      columns={[
        { key: "id", header: "ID", render: (c) => <span className="font-mono text-xs text-muted-foreground">{c.student_id}</span> },
        { key: "name", header: "Name", render: (c) => <span className="font-medium">{c.full_name}</span> },
        { key: "class", header: "Class", render: (c) => <span className="text-muted-foreground">{c.class_name || "—"}</span> },
        { key: "relationship", header: "Relationship", render: (c) => <span className="text-muted-foreground">{c.relationship || "—"}</span> },
        {
          key: "attendance", header: "Attendance",
          render: (c) => <span className="font-medium tabular-nums">{c.attendance_pct != null ? `${c.attendance_pct}%` : "—"}</span>,
        },
      ]}
      data={children}
      keyExtractor={(c) => c.id}
      loading={isLoading}
      error={error ? "Could not load your children. If this persists, contact the school office." : undefined}
      onRetry={() => refetch()}
      emptyTitle="No children linked to your account"
      emptyDescription="Your account is not yet linked to a student. Please contact the school registrar to be connected."
    />
  )
}
