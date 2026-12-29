"use client"

import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useAttendance } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "My Attendance", description: "View your attendance records",
    date: "Date", subject: "Subject", time: "Time", status: "Status",
    empty: "No attendance records",
  },
  am: {
    title: "የእኔ መገኘት", description: "የመገኘት መዝገብዎን ይመልከቱ",
    date: "ቀን", subject: "ትምህርት አይነት", time: "ሰዓት", status: "ሁኔታ",
    empty: "ምንም የመገኘት መዝገብ የለም",
  },
  om: {
    title: "Argannaa Koo", description: "Ragaa argannaa keessan ilaalaa",
    date: "Guyyaa", subject: "Barnoota", time: "Yeroo", status: "Haala",
    empty: "Ragaan argannaa hin jiru",
  },
  ti: {
    title: "ምብጻሕየይ", description: "መዝገብ ምብጻሕኩም ርእዩ",
    date: "ዕለት", subject: "ዓይነት ትምህርቲ", time: "ሰዓት", status: "ኩነታት",
    empty: "መዝገብ ምብጻሕ የለን",
  },
}

export default function StudentAttendancePage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: records, isLoading } = useAttendance({ limit: 200 })

  const normalized = ((records as any[]) || []).map((r: any) => ({
    id: r.id,
    date: r.date ? new Date(r.date).toLocaleDateString() : "—",
    subject: r.subject_name || r.class_name || "—",
    time: r.check_in ? r.check_in : "—",
    status: r.status || "unknown",
  }))

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "date", header: t.date, render: (r) => <span className="text-muted-foreground">{r.date}</span> },
        { key: "subject", header: t.subject, render: (r) => <span className="font-medium">{r.subject}</span> },
        { key: "time", header: t.time, render: (r) => <span>{r.time}</span> },
        { key: "status", header: t.status, render: (r) => <StatusBadge status={r.status} /> },
      ]}
      data={normalized} keyExtractor={(r) => r.id}
      loading={isLoading} emptyTitle={t.empty}
    />
  )
}
