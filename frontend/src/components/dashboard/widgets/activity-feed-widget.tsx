"use client"

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { StatusBadge } from "@/components/ui/status-badge"
import { useDashboardOverview } from "@/hooks/queries"
import { FadeInUp } from "@/components/3d/micro-animations"
import { Zap } from "lucide-react"
import type { WidgetProps } from "../types"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Activity Feed", description: "Latest actions across the school",
    colAction: "Action", colTime: "Time", colStatus: "Status",
    empty: "No recent activity",
    justNow: "just now", minAgo: "{n} min ago", hourAgo: "{n} hour ago", daysAgo: "{n} days ago",
    actionOn: "{action} on {table}",
    info: "Info", success: "Success", pending: "Pending", update: "Update", done: "Done",
  },
  am: {
    title: "የእንቅስቃሴ መረጃ", description: "በትምህርት ቤቱ ውስጥ የቅርብ ጊዜ ተግባራት",
    colAction: "ተግባር", colTime: "ጊዜ", colStatus: "ሁኔታ",
    empty: "የቅርብ ጊዜ እንቅስቃሴ የለም",
    justNow: "አሁን", minAgo: "ከ{n} ደቂቃ በፊት", hourAgo: "ከ{n} ሰዓት በፊት", daysAgo: "ከ{n} ቀናት በፊት",
    actionOn: "{action} በ{table} ላይ",
    info: "መረጃ", success: "ተሳክቷል", pending: "በመጠባበቅ ላይ", update: "ማሻሻያ", done: "ተጠናቀቀ",
  },
  om: {
    title: "Feed Sochii", description: "Gochawwan dhiyoo mana barumsaa hunda keessatti",
    colAction: "Gocha", colTime: "Yeroo", colStatus: "Haala",
    empty: "Sochiin dhiyoo hin jiru",
    justNow: "amma", minAgo: "daqiiqaa {n} dura", hourAgo: "sa'aatii {n} dura", daysAgo: "guyyaa {n} dura",
    actionOn: "{action} {table} irratti",
    info: "Odeeffannoo", success: "Milkaa'e", pending: "Eegaa jira", update: "Haaromsa", done: "Xumurame",
  },
  ti: {
    title: "ፊድ ንጥፈታት", description: "ኣብ ምሉእ ቤት ትምህርቲ ዝተኻየዱ ናይ መወዳእታ ተግባራት",
    colAction: "ተግባር", colTime: "ሰዓት", colStatus: "ኩነት",
    empty: "ናይ ቀረባ እዋን ንጥፈት የለን",
    justNow: "ሕጂ", minAgo: "ቅድሚ {n} ደቒቕ", hourAgo: "ቅድሚ {n} ሰዓት", daysAgo: "ቅድሚ {n} መዓልታት",
    actionOn: "{action} ኣብ {table}",
    info: "ሓበሬታ", success: "ተዓዊቱ", pending: "ኣብ ትጽቢት", update: "ምሕዳስ", done: "ተወዲኡ",
  },
}

function timeAgo(dateStr: string, t: typeof COPY["en"]): string {
  const ms = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(ms / 60000)
  if (mins < 1) return t.justNow
  if (mins < 60) return t.minAgo.replace("{n}", String(mins))
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return t.hourAgo.replace("{n}", String(hrs))
  return t.daysAgo.replace("{n}", String(Math.floor(hrs / 24)))
}

function activityBadge(table: string): "info" | "success" | "warning" | "purple" | "default" {
  if (table.includes("student")) return "info"
  if (table.includes("payment") || table.includes("invoice")) return "success"
  if (table.includes("contract") || table.includes("hr")) return "warning"
  if (table.includes("library") || table.includes("book")) return "purple"
  return "default"
}

export default function ActivityFeedWidget({ widgetId }: WidgetProps) {
  const { data: overview } = useDashboardOverview()
  const [lang] = useLang()
  const t = pick(COPY, lang)

  const activities = (overview?.recent_activity || []).map((a) => ({
    action: t.actionOn.replace("{action}", a.action).replace("{table}", a.table_name),
    time: timeAgo(a.created_at, t),
    badge: activityBadge(a.table_name),
  }))

  return (
    <FadeInUp delay={0.5}>
      <Card shadow="default">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Zap className="h-4 w-4 text-primary" /> {t.title}
          </CardTitle>
          <CardDescription>{t.description}</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="p-4 font-medium">{t.colAction}</th>
                <th className="p-4 font-medium">{t.colTime}</th>
                <th className="p-4 font-medium">{t.colStatus}</th>
              </tr>
            </thead>
            <tbody>
              {activities.length === 0 ? (
                <tr><td className="p-4 text-muted-foreground text-center" colSpan={3}>{t.empty}</td></tr>
              ) : activities.map((a, i) => (
                <tr key={i} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                  <td className="p-4 font-medium">{a.action}</td>
                  <td className="p-4 text-muted-foreground">{a.time}</td>
                  <td className="p-4">
                    <StatusBadge status={a.badge === "info" ? t.info : a.badge === "success" ? t.success : a.badge === "warning" ? t.pending : a.badge === "purple" ? t.update : t.done} variant={a.badge} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </FadeInUp>
  )
}
