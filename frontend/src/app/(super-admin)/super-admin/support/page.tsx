"use client"

import { useState } from "react"
import { KPICard } from "@/components/ui/kpi-card"
import { PageHeader } from "@/components/ui/page-header"
import { TokenBadge } from "@/components/ui/token-badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { MessageSquare, Loader2, Search, CheckCircle, Clock, AlertCircle, Eye } from "lucide-react"
import { useSupportTickets, useSupportTicketCounts } from "@/hooks/queries"
import { timeAgo } from "@/lib/time-ago"

function priorityVariant(p: string): "destructive" | "warning" | "success" | "neutral" {
  if (p === "High") return "destructive"
  if (p === "Medium") return "warning"
  if (p === "Low") return "success"
  return "neutral"
}

function statusVariant(s: string): "info" | "warning" | "success" | "neutral" {
  if (s === "Open") return "info"
  if (s === "In Progress") return "warning"
  if (s === "Resolved") return "success"
  return "neutral"
}

export default function SuperAdminSupport() {
  const { data: tickets = [], isLoading: loading } = useSupportTickets()
  const { data: countsData } = useSupportTicketCounts()
  const [search, setSearch] = useState("")
  const [filter, setFilter] = useState("All")
  const [details, setDetails] = useState<any>(null)

  const counts = { total: 0, open: 0, in_progress: 0, resolved: 0, ...(countsData as object || {}) } as any

  const filtered = (tickets as any[]).filter((t: any) => {
    const matchesSearch = !search || t.subject?.toLowerCase().includes(search.toLowerCase()) || t.school_name?.toLowerCase().includes(search.toLowerCase()) || t.ticket_number?.toLowerCase().includes(search.toLowerCase())
    const matchesFilter = filter === "All" || t.status === filter || t.priority === filter
    return matchesSearch && matchesFilter
  })

  return (
    <div className="space-y-6">
      <PageHeader title="Support Center" description="Manage support tickets across all schools" />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <KPICard title="Open Tickets" value={counts.open} icon={AlertCircle} iconColor={counts.open > 0 ? "text-blue-600" : "text-emerald-600"} />
        <KPICard title="In Progress" value={counts.in_progress} icon={Clock} iconColor={counts.in_progress > 0 ? "text-amber-600" : undefined} />
        <KPICard title="Resolved" value={counts.resolved} icon={CheckCircle} iconColor="text-emerald-600" />
        <KPICard title="Total Tickets" value={counts.total} icon={MessageSquare} />
      </div>

      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-end justify-between">
        <div className="flex flex-col gap-1.5 w-full sm:w-72">
          <label htmlFor="ticket-search" className="text-sm font-medium">Search</label>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <Input id="ticket-search" placeholder="Search tickets..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" />
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          {["All", "Open", "In Progress", "Resolved", "High", "Medium", "Low"].map((f: any) => (
            <Button key={f} variant={filter === f ? "default" : "outline"} size="sm" onClick={() => setFilter(f)}>{f}</Button>
          ))}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{loading ? "Loading…" : `${filtered.length} ticket${filtered.length !== 1 ? "s" : ""}`}</CardTitle>
          <CardDescription>School-raised support tickets, newest first</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden="true" /></div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center py-12">
              <MessageSquare className="h-12 w-12 text-muted-foreground mb-3" aria-hidden="true" />
              <p className="font-medium">No tickets found</p>
              <p className="text-sm text-muted-foreground mt-1">Schools haven't raised any matching tickets.</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-4 py-3 font-medium">ID</th>
                  <th className="px-4 py-3 font-medium">Subject</th>
                  <th className="px-4 py-3 font-medium">School</th>
                  <th className="px-4 py-3 font-medium">Priority</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Created</th>
                  <th className="px-4 py-3 font-medium">Assigned To</th>
                  <th className="px-4 py-3 font-medium w-16"></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((t: any) => (
                  <tr key={t.id} className="border-b last:border-0 hover:bg-muted/50">
                    <td className="px-4 py-3 font-mono text-xs">{t.ticket_number}</td>
                    <td className="px-4 py-3 font-medium max-w-[250px] truncate">{t.subject}</td>
                    <td className="px-4 py-3 text-muted-foreground">{t.school_name || "—"}</td>
                    <td className="px-4 py-3"><TokenBadge variant={priorityVariant(t.priority)}>{t.priority || "—"}</TokenBadge></td>
                    <td className="px-4 py-3"><TokenBadge variant={statusVariant(t.status)}>{t.status || "—"}</TokenBadge></td>
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap" title={t.created_at ? new Date(t.created_at).toLocaleString() : undefined}>{timeAgo(t.created_at)}</td>
                    <td className="px-4 py-3 text-muted-foreground">{t.assigned_name || "Unassigned"}</td>
                    <td className="px-4 py-3">
                      <Button variant="ghost" size="sm" title="Details" onClick={() => setDetails(t)}>
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <Dialog open={details !== null} onOpenChange={(open) => { if (!open) setDetails(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-mono text-base">
              {details?.ticket_number}
            </DialogTitle>
            <DialogDescription>{details?.subject}</DialogDescription>
          </DialogHeader>
          {details && (
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-muted-foreground">School</span>
                <span className="font-medium">{details.school_name || "—"}</span>
              </div>
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-muted-foreground">Priority / Status</span>
                <span className="inline-flex gap-2">
                  <TokenBadge variant={priorityVariant(details.priority)}>{details.priority || "—"}</TokenBadge>
                  <TokenBadge variant={statusVariant(details.status)}>{details.status || "—"}</TokenBadge>
                </span>
              </div>
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-muted-foreground">Raised</span>
                <span className="text-muted-foreground">{timeAgo(details.created_at)}</span>
              </div>
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-muted-foreground">Assigned to</span>
                <span>{details.assigned_name || "Unassigned"}</span>
              </div>
              {details.description && (
                <div>
                  <p className="mb-1 text-muted-foreground">Description</p>
                  <p className="rounded-md bg-muted p-3 text-sm">{details.description}</p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
