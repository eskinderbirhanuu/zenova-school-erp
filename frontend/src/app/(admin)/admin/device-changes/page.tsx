"use client"

import { Button } from "@/components/ui/button"
import { StatusBadge } from "@/components/ui/status-badge"
import { HardDrive, RefreshCw, ShieldAlert } from "lucide-react"
import { useDeviceReviews } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Device Changes", subtitle: "Pending hardware change requests for your school",
    refresh: "Refresh", forbiddenTitle: "Device change review requires platform-level access",
    forbiddenBody: "Contact your ZENOVA administrator to review device change requests.",
    noPending: "No pending requests", allReviewed: "All device changes have been reviewed",
    matchRate: "Match Rate", componentCount: "{match}/{total} components", requested: "Requested",
  },
  am: {
    title: "የመሣሪያ ለውጦች", subtitle: "ለትምህርት ቤትዎ ያልተጠናቀቁ የሃርድዌር ለውጥ ጥያቄዎች",
    refresh: "አድስ", forbiddenTitle: "የመሣሪያ ለውጥ ግምገማ የመድረክ ደረጃ መዳረሻ ይፈልጋል",
    forbiddenBody: "የመሣሪያ ለውጥ ጥያቄዎችን ለመገምገም የZENOVA አስተዳዳሪዎን ያግኙ።",
    noPending: "በመጠባበቅ ላይ ያሉ ጥያቄዎች የሉም", allReviewed: "ሁሉም የመሣሪያ ለውጦች ተገምግመዋል",
    matchRate: "የመመሳሰል መጠን", componentCount: "{match}/{total} አካላት", requested: "የተጠየቀበት",
  },
  om: {
    title: "Jijjiirama Meeshaa", subtitle: "Gaaffiiwwan jijjiirama haardweerii mana barumsaa keessanii eeggataa jiran",
    refresh: "Haaromsi", forbiddenTitle: "Gamaggama jijjiirama meeshaa seensa sadarkaa waltajjii barbaachisa",
    forbiddenBody: "Gaaffiiwwan jijjiirama meeshaa gamaggamuuf bulchaa ZENOVA keessan qunnamaa.",
    noPending: "Gaaffiiwwan eeggachaa jiran hin jiran", allReviewed: "Jijjiiramni meeshaa hundi gamaggamameera",
    matchRate: "Reetii Walsimannaa", componentCount: "{match}/{total} qaamolee", requested: "Gaafatame",
  },
  ti: {
    title: "ለውጥታት መሳርሒ", subtitle: "ንቤት ትምህርትኹም ብዝምልከት ኣብ ትግባር ዘለዉ ሕቶታት ለውጥታት ሃርድዌር",
    refresh: "ኣሕድስ", forbiddenTitle: "ምግምጋም ለውጥታት መሳርሒ ናይ መድረኽ ደረጃ ተረኽቦ ይሓትት",
    forbiddenBody: "ንምግምጋም ሕቶታት ለውጥታት መሳርሒ ናብ ኣማሓዳሪ ZENOVAኹም ተወከሱ።",
    noPending: "ኣብ ትግባር ዘለዉ ሕቶታት የለዉን", allReviewed: "ኩሎም ለውጥታት መሳርሒ ተገምጊሞም",
    matchRate: "መጠን ምስሳስ", componentCount: "{match}/{total} ኣካላት", requested: "ዝተሓተሰ",
  },
}

export default function AdminDeviceChanges() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: deviceReviews, isLoading, refetch, isError, error } = useDeviceReviews("pending")
  const requests = deviceReviews || []
  const forbidden = isError && (error as any)?.response?.status === 403

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t.title}</h1>
          <p className="text-sm text-muted-foreground mt-1">{t.subtitle}</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isLoading}>
          <RefreshCw className={`h-4 w-4 mr-1 ${isLoading ? "animate-spin" : ""}`} /> {t.refresh}
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-3">{[1, 2, 3].map((i: any) => <div key={i} className="h-16 rounded-xl bg-muted/40 animate-pulse" />)}</div>
      ) : forbidden ? (
        <div className="text-center py-16 text-muted-foreground">
          <ShieldAlert className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p className="font-medium">{t.forbiddenTitle}</p>
          <p className="text-sm">{t.forbiddenBody}</p>
        </div>
      ) : requests.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <HardDrive className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p className="font-medium">{t.noPending}</p>
          <p className="text-sm">{t.allReviewed}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map((req: any) => (
            <div key={req.id} className="rounded-xl border bg-card p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-muted-foreground">{req.id}</span>
                  <StatusBadge status={req.status} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="text-muted-foreground text-xs">{t.matchRate}</span>
                  <p>{t.componentCount.replace("{match}", String(req.match_count)).replace("{total}", String(req.total_components))}</p>
                </div>
                <div>
                  <span className="text-muted-foreground text-xs">{t.requested}</span>
                  <p>{req.created_at ? new Date(req.created_at).toLocaleString() : "—"}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
