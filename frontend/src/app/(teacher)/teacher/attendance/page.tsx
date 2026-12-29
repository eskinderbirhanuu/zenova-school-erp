"use client"

import { useRouter } from "next/navigation"
import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Button } from "@/components/ui/button"
import { Plus, QrCode } from "lucide-react"
import { useAttendance } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Attendance",
    description: "Mark and view student attendance",
    date: "Date",
    student: "Student",
    time: "Time",
    status: "Status",
    emptyTitle: "No attendance records",
    scanQr: "Scan QR",
    markAttendance: "Mark Attendance",
  },
  am: {
    title: "መገኘት",
    description: "የተማሪዎችን መገኘት ይመዝግቡ እና ይመልከቱ",
    date: "ቀን",
    student: "ተማሪ",
    time: "ሰዓት",
    status: "ሁኔታ",
    emptyTitle: "የመገኘት መዝገቦች የሉም",
    scanQr: "QR ቃኝ",
    markAttendance: "መገኘት መዝግብ",
  },
  om: {
    title: "Argannaa",
    description: "Arganna barattootaa galmeessii ilaalaa",
    date: "Guyyaa",
    student: "Barataa",
    time: "Yeroo",
    status: "Haala",
    emptyTitle: "Galmeewwan argannaa hin jiran",
    scanQr: "QR iskaanii",
    markAttendance: "Argannaa Galmeessi",
  },
  ti: {
    title: "ምጽኣት",
    description: "ምጽኣት ተማሃሮ ምልክት ግበርን ርአን",
    date: "ዕለት",
    student: "ተማሃራይ",
    time: "ሰዓት",
    status: "ኩነታት",
    emptyTitle: "ናይ ምጽኣት መዝገብ የለን",
    scanQr: "QR ስካን ግበር",
    markAttendance: "ምጽኣት ምልክት ግበር",
  },
}

export default function TeacherAttendancePage() {
  const router = useRouter()
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: records, isLoading: loading } = useAttendance({ limit: 200 })

  const normalized = (records || []).map((r: any) => ({
    id: r.id,
    date: r.date ? new Date(r.date).toLocaleDateString() : "—",
    student: r.student_id || r.staff_profile_id || "—",
    time: r.check_in ? new Date(r.date + "T" + r.check_in).toLocaleTimeString() : "—",
    status: r.status || "unknown",
  }))

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "date", header: t.date, render: (r) => <span>{r.date}</span> },
        { key: "student", header: t.student, render: (r) => <span className="font-medium">{r.student}</span> },
        { key: "time", header: t.time, render: (r) => <span className="text-muted-foreground">{r.time}</span> },
        { key: "status", header: t.status, render: (r) => <StatusBadge status={r.status} /> },
      ]}
      data={normalized} keyExtractor={(r) => r.id}
      loading={loading} emptyTitle={t.emptyTitle}
      actions={<>
        <Button variant="outline" onClick={() => router.push("/teacher/attendance/scanner")}><QrCode className="mr-2 h-4 w-4" /> {t.scanQr}</Button>
        <Button onClick={() => router.push("/teacher/attendance/mark")}><Plus className="mr-2 h-4 w-4" /> {t.markAttendance}</Button>
      </>}
    />
  )
}
