"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { ClipboardList, Search, Loader2 } from "lucide-react"
import { useAuditLogs } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "Audit Logs",
    search: "Search",
    searchPlaceholder: "Search logs...",
    loading: "Loading...",
    logSingular: "log",
    logPlural: "logs",
    noRecords: "No records found",
    action: "Action",
    user: "User",
    resource: "Resource",
    timestamp: "Timestamp",
  },
  am: {
    heading: "ኦዲት መዝገቦች",
    search: "ፈልግ",
    searchPlaceholder: "መዝገቦችን ፈልግ...",
    loading: "በመጫን ላይ...",
    logSingular: "መዝገብ",
    logPlural: "መዝገቦች",
    noRecords: "ምንም መዝገብ አልተገኘም",
    action: "ተግባር",
    user: "ተጠቃሚ",
    resource: "ሀብት",
    timestamp: "ጊዜ",
  },
  om: {
    heading: "Galmeewwan Oditii",
    search: "Barbaadi",
    searchPlaceholder: "Galmeewwan barbaadi...",
    loading: "Fe'aa jira...",
    logSingular: "galmee",
    logPlural: "galmeewwan",
    noRecords: "Galmeen hin argamne",
    action: "Gocha",
    user: "Fayyadamaa",
    resource: "Qabeenya",
    timestamp: "Mallattoo yeroo",
  },
  ti: {
    heading: "መዝገባት ኦዲት",
    search: "ድለ",
    searchPlaceholder: "መዝገባት ድለ...",
    loading: "ይጽዓን ኣሎ...",
    logSingular: "መዝገብ",
    logPlural: "መዝገባት",
    noRecords: "ዝተረኽበ መዝገብ የለን",
    action: "ተግባር",
    user: "ተጠቃሚ",
    resource: "ሃብቲ",
    timestamp: "ግዜ",
  },
}

export default function DirectorAudit() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [search, setSearch] = useState("")
  const { data: logsData, isLoading: loading } = useAuditLogs({ limit: 50 })
  const logs = Array.isArray(logsData) ? logsData : ((logsData as any)?.logs || [])

  const filtered = logs.filter((l: any) => !search || l.action?.toLowerCase().includes(search.toLowerCase()) || l.user?.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">{t.heading}</h1>
      </div>
      <div className="flex gap-4 items-end max-w-xs">
        <div className="flex flex-col gap-1.5 flex-1">
          <label className="text-sm font-medium">{t.search}</label>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input placeholder={t.searchPlaceholder} value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" />
          </div>
        </div>
      </div>
      <Card>
        <CardHeader><CardTitle className="text-lg">{loading ? t.loading : `${filtered.length} ${filtered.length !== 1 ? t.logPlural : t.logSingular}`}</CardTitle></CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center py-12">
              <ClipboardList className="h-10 w-10 text-muted-foreground mb-3" />
              <p className="text-muted-foreground">{t.noRecords}</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="p-4 font-medium">{t.action}</th>
                  <th className="p-4 font-medium">{t.user}</th>
                  <th className="p-4 font-medium">{t.resource}</th>
                  <th className="p-4 font-medium">{t.timestamp}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((l: any) => (
                  <tr key={l.id} className="border-b last:border-0 hover:bg-muted/50">
                    <td className="p-4"><span className="rounded-full bg-blue-100 text-blue-700 px-2 py-0.5 text-xs">{l.action}</span></td>
                    <td className="p-4 font-medium">{l.user}</td>
                    <td className="p-4 text-muted-foreground">{l.resource}</td>
                    <td className="p-4 text-muted-foreground">{new Date(l.created_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
