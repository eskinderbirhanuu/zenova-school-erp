"use client"

import { useParams } from "next/navigation"
import Link from "next/link"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Printer, ArrowLeft, Loader2 } from "lucide-react"
import { usePurchaseOrder } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"

/**
 * Printable goods receipt note (§10.17).
 *
 * A GRN is the warehouse's proof of delivery: what arrived, how much, at
 * what cost, and which journal entry booked it. This renders one receipt as
 * a paper-ready document — signature lines included — reusing the exact
 * receipt payload embedded in the PO detail response, so the printed sheet
 * always matches what the app shows (JE approval state included).
 */
export default function GrnPrintPage() {
  const params = useParams()
  const poId = params.poId as string
  const grnId = params.grnId as string
  const { data: po, isLoading } = usePurchaseOrder(poId)

  const receipt = po?.receipts?.find((r) => r.id === grnId)

  if (isLoading) {
    return <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin" /></div>
  }

  if (!po || !receipt) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-muted-foreground">
          Goods receipt not found for this purchase order.
          <div className="mt-4">
            <Button variant="outline" asChild>
              <Link href="/inventory/purchases"><ArrowLeft className="mr-1 h-4 w-4" />Back to purchases</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  const total = receipt.lines.reduce(
    (sum, l) => sum + Number(l.quantity) * Number(l.unit_cost), 0,
  )

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="no-print flex items-center justify-between">
        <Button variant="outline" asChild>
          <Link href="/inventory/purchases"><ArrowLeft className="mr-1 h-4 w-4" />Back to purchases</Link>
        </Button>
        <Button onClick={() => window.print()}>
          <Printer className="mr-1 h-4 w-4" />Print GRN
        </Button>
      </div>

      <Card className="print-break-inside-avoid">
        <CardContent className="p-8 space-y-6">
          {/* Document header */}
          <div className="flex items-start justify-between border-b pb-4">
            <div>
              <h1 className="text-xl font-bold tracking-wide">GOODS RECEIPT NOTE</h1>
              <p className="text-sm text-muted-foreground">Evidence of goods received into stock</p>
            </div>
            <div className="text-right">
              <p className="font-mono text-lg font-bold">{receipt.gr_number}</p>
              <p className="text-xs text-muted-foreground">
                {receipt.created_at ? new Date(receipt.created_at).toLocaleString() : ""}
              </p>
            </div>
          </div>

          {/* PO + supplier context */}
          <div className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
            <div>
              <p className="text-muted-foreground">Purchase order</p>
              <p className="font-mono font-medium">{po.po_number}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Supplier</p>
              <p className="font-medium">{po.supplier}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Expected date</p>
              <p>{po.expected_date ? po.expected_date.split("T")[0] : "—"}</p>
            </div>
            <div>
              <p className="text-muted-foreground">PO status</p>
              <p className="capitalize">{po.status}</p>
            </div>
          </div>

          {/* Received lines */}
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="py-2 font-medium">Item</th>
                <th className="py-2 text-right font-medium">Qty received</th>
                <th className="py-2 text-right font-medium">Unit cost</th>
                <th className="py-2 text-right font-medium">Line total</th>
              </tr>
            </thead>
            <tbody>
              {receipt.lines.map((l) => (
                <tr key={l.id} className="border-b last:border-0">
                  <td className="py-2">
                    {l.description}
                    {!l.item_id && <span className="ml-1 text-xs text-muted-foreground">(non-stock)</span>}
                  </td>
                  <td className="py-2 text-right">{Number(l.quantity)}</td>
                  <td className="py-2 text-right font-mono">{formatCurrency(l.unit_cost)}</td>
                  <td className="py-2 text-right font-mono">{formatCurrency(Number(l.quantity) * Number(l.unit_cost))}</td>
                </tr>
              ))}
              <tr>
                <td colSpan={3} className="pt-3 text-right font-semibold">Total received value</td>
                <td className="pt-3 text-right font-mono font-bold">{formatCurrency(total)}</td>
              </tr>
            </tbody>
          </table>

          {/* Ledger linkage */}
          <div className="rounded-lg border bg-muted/40 p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                <span className="text-muted-foreground">Journal entry: </span>
                {receipt.journal_entry_number
                  ? <span className="font-mono font-medium">{receipt.journal_entry_number}</span>
                  : <span className="text-muted-foreground">not posted</span>}
              </span>
              {receipt.journal_entry_number && (
                receipt.journal_entry_approved
                  ? <Badge variant="success" size="default">Approved</Badge>
                  : <Badge variant="warning" size="default">Pending approval</Badge>
              )}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Dr Inventory / Cr Accounts Payable — {formatCurrency(total)}
            </p>
          </div>

          {/* Receiving notes */}
          {receipt.notes && (
            <div className="text-sm">
              <p className="text-muted-foreground">Notes</p>
              <p className="border-l-2 pl-3 italic text-foreground">“{receipt.notes}”</p>
            </div>
          )}

          {/* Sign-off */}
          <div className="grid grid-cols-2 gap-8 pt-8 text-sm">
            <div className="border-t pt-2">
              <p className="text-muted-foreground">Received by</p>
              <p className="font-medium">{receipt.received_by_name || receipt.received_by || "—"}</p>
            </div>
            <div className="border-t pt-2">
              <p className="text-muted-foreground">Checked / approved by</p>
              <p className="min-h-5" />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
