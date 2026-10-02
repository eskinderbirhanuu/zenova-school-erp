"use client"

import { useMemo, useState } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { usePendingApprovalJournals, useApproveJournalEntry } from "@/hooks/queries"
import { useAuth } from "@/services/auth-context"
import { toast } from "@/hooks/use-toast"

/**
 * Journal approvals — finance review queue for auto-posted entries.
 *
 * Inventory receipts post a Dr Inventory / Cr AP journal entry the moment
 * goods are received, so a receiver can never hold up the ledger. This page
 * is where finance signs off on those entries afterwards: approve, and the
 * entry leaves the queue for good — approval is a one-way door (re-approving
 * is rejected 400), matching the backend idempotency guard.
 */
export default function FinanceApprovalsPage() {
  const { hasRole } = useAuth()
  const { data: entries, isLoading } = usePendingApprovalJournals({ limit: 200 })
  const approveMutation = useApproveJournalEntry()
  const [target, setTarget] = useState<{ id: string; entryNumber: string } | null>(null)

  // Entry approval is a finance-only mutation; directors/admins get read-only access.
  const canApprove = hasRole("FINANCE") || hasRole("SUPER_ADMIN")

  const normalized = useMemo(() => (entries || []).map((e) => ({
    id: e.id,
    entry_number: e.entry_number ?? e.id,
    entry_date: e.entry_date?.split("T")[0] ?? "",
    description: e.description || "—",
    created_at: e.created_at ?? null,
  })), [entries])

  const handleApprove = async (id: string, entryNumber: string) => {
    try {
      await approveMutation.mutateAsync(id)
      toast({ title: "Journal entry approved", description: `${entryNumber} has been signed off.` })
    } catch {
      toast({ title: "Could not approve entry", description: "It may have been approved or reversed already." })
    }
  }

  return (
    <>
      <GenericListPage
        title="Journal Approvals"
        description="Entries awaiting finance review — inventory receipts auto-post Dr Inventory / Cr AP and land here for sign-off"
        columns={[
          { key: "entry_number", header: "Entry", render: (e) => <span className="font-mono font-medium">{e.entry_number}</span> },
          { key: "entry_date", header: "Date", render: (e) => <span className="text-muted-foreground">{e.entry_date || "—"}</span> },
          {
            key: "description", header: "Description",
            render: (e) => <span className="text-muted-foreground max-w-[360px] truncate block">{e.description}</span>,
          },
          {
            key: "status", header: "Status",
            render: () => <Badge variant="warning" size="default">Pending approval</Badge>,
          },
          {
            key: "actions", header: "",
            render: (e) => canApprove ? (
              <Button size="sm" disabled={approveMutation.isPending} onClick={() => setTarget({ id: e.id, entryNumber: e.entry_number })}>
                Approve
              </Button>
            ) : (
              <span className="text-xs text-muted-foreground">Finance only</span>
            ),
          },
        ]}
        data={normalized}
        keyExtractor={(e) => e.id}
        loading={isLoading}
        emptyTitle="Nothing awaiting approval"
        emptyDescription="Every posted journal entry has been reviewed by finance."
      />
      <ConfirmDialog
        open={!!target}
        onOpenChange={(o) => { if (!o) setTarget(null) }}
        title={`Approve ${target?.entryNumber ?? ""}`}
        description="Approving signs off this journal entry for the ledger. Approval is permanent — the entry cannot be re-approved or un-approved afterwards."
        confirmLabel="Approve entry"
        onConfirm={() => handleApprove(target!.id, target!.entryNumber)}
      />
    </>
  )
}
