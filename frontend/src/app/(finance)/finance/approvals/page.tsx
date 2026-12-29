"use client"

import { useMemo, useState } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { usePendingApprovalJournals, useApproveJournalEntry } from "@/hooks/queries"
import { useAuth } from "@/services/auth-context"
import { toast } from "@/hooks/use-toast"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    approvedTitle: "Journal entry approved",
    approvedDesc: "{entry} has been signed off.",
    failedTitle: "Could not approve entry",
    failedDesc: "It may have been approved or reversed already.",
    title: "Journal Approvals",
    description: "Entries awaiting finance review — inventory receipts auto-post Dr Inventory / Cr AP and land here for sign-off",
    entry: "Entry",
    date: "Date",
    descriptionCol: "Description",
    status: "Status",
    pending: "Pending approval",
    approve: "Approve",
    financeOnly: "Finance only",
    emptyTitle: "Nothing awaiting approval",
    emptyDescription: "Every posted journal entry has been reviewed by finance.",
    confirmTitle: "Approve {entry}",
    confirmDescription: "Approving signs off this journal entry for the ledger. Approval is permanent — the entry cannot be re-approved or un-approved afterwards.",
    confirmLabel: "Approve entry",
  },
  am: {
    approvedTitle: "የጆርናል መዝገብ ጸድቋል",
    approvedDesc: "{entry} ተፈቅዷል።",
    failedTitle: "መዝገቡን ማጽደቅ አልተሳካም",
    failedDesc: "ቀድሞ ጸድቆ ወይም ተመልሶ ሊሆን ይችላል።",
    title: "የጆርናል ማጽደቆች",
    description: "የፋይናንስ ግምገማ የሚጠብቁ መዝገቦች — የንብረት ክምችት ደረሰኞች በራስ-ሰር Dr Inventory / Cr AP ሆነው ለፊርማ ወደዚህ ይመጣሉ",
    entry: "መዝገብ",
    date: "ቀን",
    descriptionCol: "መግለጫ",
    status: "ሁኔታ",
    pending: "በማጽደቅ ላይ ያለ",
    approve: "አጽድቅ",
    financeOnly: "ለፋይናንስ ብቻ",
    emptyTitle: "ለማጽደቅ የቀረ የለም",
    emptyDescription: "የተመዘገበ የጆርናል መዝገብ በሙሉ በፋይናንስ ተገምግሟል።",
    confirmTitle: "{entry}ን አጽድቅ",
    confirmDescription: "ማጽደቅ ይህን የጆርናል መዝገብ ለሂሳብ መዝገብ ያፀድቃል። ማጽደቅ ቋሚ ነው — ከዚያ በኋላ መዝገቡ እንደገና ማጽደቅም ማፈንም አይቻልም።",
    confirmLabel: "መዝገቡን አጽድቅ",
  },
  om: {
    approvedTitle: "Galmeen joornaalii mirkanaa'eera",
    approvedDesc: "{entry} mallattoo kennameefii jira.",
    failedTitle: "Galmee mirkaneessuu hin dandeenye",
    failedDesc: "Dursee mirkanaa'ee yookaan deebi'ee ta'uu danda'a.",
    title: "Mirkaneessawwan Joornaalii",
    description: "Galmeewwan gamaaggama faayinaansii eegaa jiran — nagaheen kuusaa qabeenyaa ofumaan Dr Inventory / Cr AP jechuun asitti mallattoof dhufu",
    entry: "Galmee",
    date: "Guyyaa",
    descriptionCol: "Ibsa",
    status: "Haala",
    pending: "Mirkaneessa eegaa",
    approve: "Mirkaneessi",
    financeOnly: "Faayinaansii qofaaf",
    emptyTitle: "Mirkaneessa eegu hin jiru",
    emptyDescription: "Galmeen joornaalii galmaa'e hunda faayinaansiin gamaaggamameera.",
    confirmTitle: "{entry} mirkaneessi",
    confirmDescription: "Mirkaneessuun galmee joornaalii kanaaf ledjerii irratti mallattoo kenna. Mirkaneessuun dhaabbataa — booda irra deebi'anii mirkaneessuun yookaan haquun hin danda'amu.",
    confirmLabel: "Galmee mirkaneessi",
  },
  ti: {
    approvedTitle: "ኣቕሓ ጆርናል ተረጋጊጹ",
    approvedDesc: "{entry} ተፈቒዱ።",
    failedTitle: "ኣቕሓ ምርጋጋጽ ኣይተኻእለን",
    failedDesc: "ቀድሚሁ ተረጋጊጹ ወይ ተመሊሱ ክኸውን ይኽእል።",
    title: "ምርጋጋጻት ጆርናል",
    description: "ኣቕሓታት ናይ ገምጋም ፋይናንስ ዝጽበዩ — ቅብሊታት ኣቛርብ ብኣውቶማቲክ Dr Inventory / Cr AP ኴኖም ንፊርማ ኣብዚ ይመጹ",
    entry: "ኣቕሓ",
    date: "ዕለት",
    descriptionCol: "መግለጺ",
    status: "ኩነታት",
    pending: "ምርጋጋጽ ዝጽበይ",
    approve: "ኣረጋግጽ",
    financeOnly: "ንፋይናንስ ጥራይ",
    emptyTitle: "ንምርጋጋጽ ዝተረፈ የለን",
    emptyDescription: "ኩሎም ዝተመዝገቡ ኣቕሓታት ጆርናል ብፋይናንስ ተገምጊሞም ኣለዉ።",
    confirmTitle: "{entry} ኣረጋግጽ",
    confirmDescription: "ምርጋጋጽ ነዚ ኣቕሓ ጆርናል ንመዝገብ ሒሳብ ፊርማ ይወስን። ምርጋጋጽ ንዘለኣለም እዩ — ድሕሪኡ እንደገና ክረጋገጽ ወይ ክሰረዝ ኣይክእልን።",
    confirmLabel: "ኣቕሓ ኣረጋግጽ",
  },
}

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
  const [lang] = useLang()
  const t = pick(COPY, lang)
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
      toast({ title: t.approvedTitle, description: t.approvedDesc.replace("{entry}", entryNumber) })
    } catch {
      toast({ title: t.failedTitle, description: t.failedDesc })
    }
  }

  return (
    <>
      <GenericListPage
        title={t.title}
        description={t.description}
        columns={[
          { key: "entry_number", header: t.entry, render: (e) => <span className="font-mono font-medium">{e.entry_number}</span> },
          { key: "entry_date", header: t.date, render: (e) => <span className="text-muted-foreground">{e.entry_date || "—"}</span> },
          {
            key: "description", header: t.descriptionCol,
            render: (e) => <span className="text-muted-foreground max-w-[360px] truncate block">{e.description}</span>,
          },
          {
            key: "status", header: t.status,
            render: () => <Badge variant="warning" size="default">{t.pending}</Badge>,
          },
          {
            key: "actions", header: "",
            render: (e) => canApprove ? (
              <Button size="sm" disabled={approveMutation.isPending} onClick={() => setTarget({ id: e.id, entryNumber: e.entry_number })}>
                {t.approve}
              </Button>
            ) : (
              <span className="text-xs text-muted-foreground">{t.financeOnly}</span>
            ),
          },
        ]}
        data={normalized}
        keyExtractor={(e) => e.id}
        loading={isLoading}
        emptyTitle={t.emptyTitle}
        emptyDescription={t.emptyDescription}
      />
      <ConfirmDialog
        open={!!target}
        onOpenChange={(o) => { if (!o) setTarget(null) }}
        title={t.confirmTitle.replace("{entry}", target?.entryNumber ?? "")}
        description={t.confirmDescription}
        confirmLabel={t.confirmLabel}
        onConfirm={() => handleApprove(target!.id, target!.entryNumber)}
      />
    </>
  )
}
