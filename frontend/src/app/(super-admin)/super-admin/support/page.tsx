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
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    pageTitle: "Support Center", pageDesc: "Manage support tickets across all schools",
    openTickets: "Open Tickets", inProgress: "In Progress", resolved: "Resolved", totalTickets: "Total Tickets",
    search: "Search", searchPlaceholder: "Search tickets...",
    filterAll: "All", filterOpen: "Open", filterInProgress: "In Progress", filterResolved: "Resolved",
    filterHigh: "High", filterMedium: "Medium", filterLow: "Low",
    loading: "Loading…", ticket: "ticket", tickets: "tickets",
    listDesc: "School-raised support tickets, newest first",
    noTickets: "No tickets found", noTicketsDesc: "Schools haven't raised any matching tickets.",
    colId: "ID", colSubject: "Subject", colSchool: "School", colPriority: "Priority",
    colStatus: "Status", colCreated: "Created", colAssigned: "Assigned To",
    unassigned: "Unassigned", details: "Details",
    school: "School", priorityStatus: "Priority / Status", raised: "Raised",
    assignedTo: "Assigned to", description: "Description",
    priorityHigh: "High", priorityMedium: "Medium", priorityLow: "Low",
    statusOpen: "Open", statusInProgress: "In Progress", statusResolved: "Resolved",
  },
  am: {
    pageTitle: "የድጋፍ ማዕከል", pageDesc: "በሁሉም ትምህርት ቤቶች የድጋፍ ጥያቄዎችን ያስተዳድሩ",
    openTickets: "ክፍት ጥያቄዎች", inProgress: "በሂደት ላይ", resolved: "ተፈትቷል", totalTickets: "ጠቅላላ ጥያቄዎች",
    search: "ፈልግ", searchPlaceholder: "ጥያቄዎችን ፈልግ...",
    filterAll: "ሁሉም", filterOpen: "ክፍት", filterInProgress: "በሂደት ላይ", filterResolved: "ተፈትቷል",
    filterHigh: "ከፍተኛ", filterMedium: "መካከለኛ", filterLow: "ዝቅተኛ",
    loading: "በመጫን ላይ…", ticket: "ጥያቄ", tickets: "ጥያቄዎች",
    listDesc: "በትምህርት ቤቶች የቀረቡ የድጋፍ ጥያቄዎች፣ አዲሶቹ መጀመሪያ",
    noTickets: "ጥያቄዎች አልተገኙም", noTicketsDesc: "ትምህርት ቤቶች ተዛማጅ ጥያቄ አላቀረቡም።",
    colId: "መለያ", colSubject: "ርዕስ", colSchool: "ትምህርት ቤት", colPriority: "ቅድሚያ",
    colStatus: "ሁኔታ", colCreated: "የተፈጠረበት", colAssigned: "የተመደበለት",
    unassigned: "አልተመደበም", details: "ዝርዝር",
    school: "ትምህርት ቤት", priorityStatus: "ቅድሚያ / ሁኔታ", raised: "የቀረበበት",
    assignedTo: "የተመደበለት", description: "መግለጫ",
    priorityHigh: "ከፍተኛ", priorityMedium: "መካከለኛ", priorityLow: "ዝቅተኛ",
    statusOpen: "ክፍት", statusInProgress: "በሂደት ላይ", statusResolved: "ተፈትቷል",
  },
  om: {
    pageTitle: "Giddu-gala Deeggarsaa", pageDesc: "Tikeetiiwwan deeggarsaa mana barumsaa hunda keessatti bulchaa",
    openTickets: "Tikeetiiwwan Banaa", inProgress: "Adeemsa Irratti", resolved: "Furmaata Argate", totalTickets: "Tikeetiiwwan Waliigalaa",
    search: "Barbaadi", searchPlaceholder: "Tikeetiiwwan barbaadi...",
    filterAll: "Hunda", filterOpen: "Banaa", filterInProgress: "Adeemsa Irratti", filterResolved: "Furmaata Argate",
    filterHigh: "Ol'aanaa", filterMedium: "Giddugaleessa", filterLow: "Gadi aanaa",
    loading: "Fe'aa jira…", ticket: "tikeetii", tickets: "tikeetiiwwan",
    listDesc: "Tikeetiiwwan deeggarsaa mana barumsaadhaan dhiyaatan, haaraan dura",
    noTickets: "Tikeetii hin argamne", noTicketsDesc: "Manneen barnootaa tikeetii walsimu hin dhiyeessine.",
    colId: "ID", colSubject: "Mata-duree", colSchool: "Mana barumsaa", colPriority: "Dursa",
    colStatus: "Haala", colCreated: "Uumame", colAssigned: "Kan itti ramadame",
    unassigned: "Hin ramadamne", details: "Bal'ina",
    school: "Mana barumsaa", priorityStatus: "Dursa / Haala", raised: "Dhiyaate",
    assignedTo: "Kan itti ramadame", description: "Ibsa",
    priorityHigh: "Ol'aanaa", priorityMedium: "Giddugaleessa", priorityLow: "Gadi aanaa",
    statusOpen: "Banaa", statusInProgress: "Adeemsa Irratti", statusResolved: "Furmaata Argate",
  },
  ti: {
    pageTitle: "ማእከል ደገፍ", pageDesc: "ኣብ ኩሎም ኣብያተ ትምህርቲ ዘለዉ ቲኬታት ደገፍ ኣስተዳድር",
    openTickets: "ክፍቲ ቲኬታት", inProgress: "ኣብ ሂደት", resolved: "ተፈቲሑ", totalTickets: "ጠቕላላ ቲኬታት",
    search: "ድለ", searchPlaceholder: "ቲኬታት ድለ...",
    filterAll: "ኩሉ", filterOpen: "ክፍቲ", filterInProgress: "ኣብ ሂደት", filterResolved: "ተፈቲሑ",
    filterHigh: "ልዑል", filterMedium: "ማእከላይ", filterLow: "ትሑት",
    loading: "ይጽዕን ኣሎ…", ticket: "ቲኬት", tickets: "ቲኬታት",
    listDesc: "ብኣብያተ ትምህርቲ ዝተላዕሉ ቲኬታት ደገፍ፣ ሓደስቲ ቀድሞ",
    noTickets: "ቲኬታት ኣይተረኽቡን", noTicketsDesc: "ኣብያተ ትምህርቲ ዝመስሉ ቲኬታት ኣይተላዕሉን።",
    colId: "መለለዪ", colSubject: "ርእሲ", colSchool: "ቤት ትምህርቲ", colPriority: "ቀዳምነት",
    colStatus: "ኩነታት", colCreated: "ዝተፈጥረ", colAssigned: "ዝተመደበሉ",
    unassigned: "ዘይተመደበ", details: "ዝርዝር",
    school: "ቤት ትምህርቲ", priorityStatus: "ቀዳምነት / ኩነታት", raised: "ዝተላዕለ",
    assignedTo: "ዝተመደበሉ", description: "መግለጺ",
    priorityHigh: "ልዑል", priorityMedium: "ማእከላይ", priorityLow: "ትሑት",
    statusOpen: "ክፍቲ", statusInProgress: "ኣብ ሂደት", statusResolved: "ተፈቲሑ",
  },
}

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

const FILTERS = ["All", "Open", "In Progress", "Resolved", "High", "Medium", "Low"]

export default function SuperAdminSupport() {
  const { data: tickets = [], isLoading: loading } = useSupportTickets()
  const { data: countsData } = useSupportTicketCounts()
  const [search, setSearch] = useState("")
  const [filter, setFilter] = useState("All")
  const [details, setDetails] = useState<any>(null)
  const [lang] = useLang()
  const t = pick(COPY, lang)

  const counts = { total: 0, open: 0, in_progress: 0, resolved: 0, ...(countsData as object || {}) } as any

  const filterLabel = (f: string) => ({
    All: t.filterAll, Open: t.filterOpen, "In Progress": t.filterInProgress, Resolved: t.filterResolved,
    High: t.filterHigh, Medium: t.filterMedium, Low: t.filterLow,
  } as any)[f] ?? f
  const priorityLabel = (p: string) =>
    p === "High" ? t.priorityHigh : p === "Medium" ? t.priorityMedium : p === "Low" ? t.priorityLow : p
  const statusLabel = (s: string) =>
    s === "Open" ? t.statusOpen : s === "In Progress" ? t.statusInProgress : s === "Resolved" ? t.statusResolved : s

  const filtered = (tickets as any[]).filter((ticket: any) => {
    const matchesSearch = !search || ticket.subject?.toLowerCase().includes(search.toLowerCase()) || ticket.school_name?.toLowerCase().includes(search.toLowerCase()) || ticket.ticket_number?.toLowerCase().includes(search.toLowerCase())
    const matchesFilter = filter === "All" || ticket.status === filter || ticket.priority === filter
    return matchesSearch && matchesFilter
  })

  return (
    <div className="space-y-6">
      <PageHeader title={t.pageTitle} description={t.pageDesc} />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <KPICard title={t.openTickets} value={counts.open} icon={AlertCircle} iconColor={counts.open > 0 ? "text-blue-600" : "text-emerald-600"} />
        <KPICard title={t.inProgress} value={counts.in_progress} icon={Clock} iconColor={counts.in_progress > 0 ? "text-amber-600" : undefined} />
        <KPICard title={t.resolved} value={counts.resolved} icon={CheckCircle} iconColor="text-emerald-600" />
        <KPICard title={t.totalTickets} value={counts.total} icon={MessageSquare} />
      </div>

      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-end justify-between">
        <div className="flex flex-col gap-1.5 w-full sm:w-72">
          <label htmlFor="ticket-search" className="text-sm font-medium">{t.search}</label>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <Input id="ticket-search" placeholder={t.searchPlaceholder} value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" />
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          {FILTERS.map((f: any) => (
            <Button key={f} variant={filter === f ? "default" : "outline"} size="sm" onClick={() => setFilter(f)}>{filterLabel(f)}</Button>
          ))}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{loading ? t.loading : `${filtered.length} ${filtered.length !== 1 ? t.tickets : t.ticket}`}</CardTitle>
          <CardDescription>{t.listDesc}</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden="true" /></div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center py-12">
              <MessageSquare className="h-12 w-12 text-muted-foreground mb-3" aria-hidden="true" />
              <p className="font-medium">{t.noTickets}</p>
              <p className="text-sm text-muted-foreground mt-1">{t.noTicketsDesc}</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-4 py-3 font-medium">{t.colId}</th>
                  <th className="px-4 py-3 font-medium">{t.colSubject}</th>
                  <th className="px-4 py-3 font-medium">{t.colSchool}</th>
                  <th className="px-4 py-3 font-medium">{t.colPriority}</th>
                  <th className="px-4 py-3 font-medium">{t.colStatus}</th>
                  <th className="px-4 py-3 font-medium">{t.colCreated}</th>
                  <th className="px-4 py-3 font-medium">{t.colAssigned}</th>
                  <th className="px-4 py-3 font-medium w-16"></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((ticket: any) => (
                  <tr key={ticket.id} className="border-b last:border-0 hover:bg-muted/50">
                    <td className="px-4 py-3 font-mono text-xs">{ticket.ticket_number}</td>
                    <td className="px-4 py-3 font-medium max-w-[250px] truncate">{ticket.subject}</td>
                    <td className="px-4 py-3 text-muted-foreground">{ticket.school_name || "—"}</td>
                    <td className="px-4 py-3"><TokenBadge variant={priorityVariant(ticket.priority)}>{ticket.priority ? priorityLabel(ticket.priority) : "—"}</TokenBadge></td>
                    <td className="px-4 py-3"><TokenBadge variant={statusVariant(ticket.status)}>{ticket.status ? statusLabel(ticket.status) : "—"}</TokenBadge></td>
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap" title={ticket.created_at ? new Date(ticket.created_at).toLocaleString() : undefined}>{timeAgo(ticket.created_at)}</td>
                    <td className="px-4 py-3 text-muted-foreground">{ticket.assigned_name || t.unassigned}</td>
                    <td className="px-4 py-3">
                      <Button variant="ghost" size="sm" title={t.details} onClick={() => setDetails(ticket)}>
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
                <span className="text-muted-foreground">{t.school}</span>
                <span className="font-medium">{details.school_name || "—"}</span>
              </div>
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-muted-foreground">{t.priorityStatus}</span>
                <span className="inline-flex gap-2">
                  <TokenBadge variant={priorityVariant(details.priority)}>{details.priority ? priorityLabel(details.priority) : "—"}</TokenBadge>
                  <TokenBadge variant={statusVariant(details.status)}>{details.status ? statusLabel(details.status) : "—"}</TokenBadge>
                </span>
              </div>
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-muted-foreground">{t.raised}</span>
                <span className="text-muted-foreground">{timeAgo(details.created_at)}</span>
              </div>
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-muted-foreground">{t.assignedTo}</span>
                <span>{details.assigned_name || t.unassigned}</span>
              </div>
              {details.description && (
                <div>
                  <p className="mb-1 text-muted-foreground">{t.description}</p>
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
