"use client"

import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useAttendance } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Attendance", description: "View your children's attendance records",
    child: "Child", date: "Date", subject: "Subject", status: "Status",
    emptyTitle: "No attendance records",
  },
  am: {
    title: "መገኘት", description: "የልጆችዎን የመገኘት መዝገቦች ይመልከቱ",
    child: "ልጅ", date: "ቀን", subject: "ትምህርት አይነት", status: "ሁኔታ",
    emptyTitle: "የመገኘት መዝገቦች የለም",
  },
  om: {
    title: "Argannaa", description: "Galmee argannaa ijoollee kee ilaali",
    child: "Ijoollu", date: "Guyyaa", subject: "Barnoota", status: "Haala",
    emptyTitle: "Galmeewwan argannaa hin jiru",
  },
  ti: {
    title: "ተሓዝኦ", description: "ናይ ውሉዳትካ ተሓዝኦ መዛግብቲ ርአ",
    child: "ውሉድ", date: "ዕለት", subject: "ዓይነት ትምህርቲ", status: "ኩነታት",
    emptyTitle: "ተሓዝኦ መዛግብቲ የለን",
  },
}

export default function ParentAttendance() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: records, isLoading } = useAttendance({ limit: 200 })

  const normalized = ((records as any[]) || []).map((r: any) => ({
    id: r.id,
    child: r.student_name || r.child_name || r.child || "—",
    date: r.date || r.attendance_date || "—",
    subject: r.subject_name || r.class_name || "—",
    status: r.status || r.attendance_status || "unknown",
  }))

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "child", header: t.child, render: (r) => <span className="font-medium">{r.child}</span> },
        { key: "date", header: t.date, render: (r) => <span className="text-muted-foreground">{r.date}</span> },
        { key: "subject", header: t.subject, render: (r) => <span>{r.subject}</span> },
        { key: "status", header: t.status, render: (r) => <StatusBadge status={r.status} /> },
      ]}
      data={normalized} keyExtractor={(r) => r.id}
      loading={isLoading} emptyTitle={t.emptyTitle}
    />
  )
}
