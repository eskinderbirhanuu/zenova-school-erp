"use client"

import { useState } from "react"
import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useAttendance } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Attendance", description: "Track employee attendance",
    employee: "Employee", date: "Date", checkIn: "Check In", checkOut: "Check Out", status: "Status",
    searchPlaceholder: "Search employee...", emptyTitle: "No attendance records",
  },
  am: {
    title: "መገኘት", description: "የሰራተኞችን መገኘት ይከታተሉ",
    employee: "ሰራተኛ", date: "ቀን", checkIn: "የመግቢያ ሰዓት", checkOut: "የመውጫ ሰዓት", status: "ሁኔታ",
    searchPlaceholder: "ሰራተኛ ፈልግ...", emptyTitle: "የመገኘት መዝገቦች የሉም",
  },
  om: {
    title: "Argannaa", description: "Argannaa hojjettootaa hordofi",
    employee: "Hojjetaa", date: "Guyyaa", checkIn: "Yeroo Seensaa", checkOut: "Yeroo Ba'umsaa", status: "Haala",
    searchPlaceholder: "Hojjetaa barbaadi...", emptyTitle: "Galmeewwan argannaa hin jiran",
  },
  ti: {
    title: "ምርካብ", description: "ምርካብ ሰራሕተኛታት ተኸታተል",
    employee: "ሰራሕተኛ", date: "ዕለት", checkIn: "ናይ ምእታው ሰዓት", checkOut: "ናይ ምውጻእ ሰዓት", status: "ኩነታት",
    searchPlaceholder: "ሰራሕተኛ ድለስ...", emptyTitle: "ናይ ምርካብ መዝገባት የለን",
  },
}

export default function HrAttendancePage() {
  const { data: records, isLoading } = useAttendance({ limit: 200 } as any)
  const [search, setSearch] = useState("")
  const [lang] = useLang()
  const t = pick(COPY, lang)

  const recordsList = records || []

  const normalized = recordsList.map((r: any) => ({
    id: r.id,
    employee: r.staff_profile_id || "—",
    date: r.date ? new Date(r.date).toLocaleDateString() : "—",
    checkIn: r.check_in || "—",
    checkOut: r.check_out || "—",
    status: r.status || "unknown",
  }))

  const filtered = normalized.filter((r: any) => !search || r.employee?.toLowerCase().includes(search.toLowerCase()))

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "employee", header: t.employee, render: (r: any) => <span className="font-medium">{r.employee}</span> },
        { key: "date", header: t.date, render: (r: any) => <span>{r.date}</span> },
        { key: "in", header: t.checkIn, render: (r: any) => <span>{r.checkIn}</span> },
        { key: "out", header: t.checkOut, render: (r: any) => <span>{r.checkOut}</span> },
        { key: "status", header: t.status, render: (r: any) => <StatusBadge status={r.status} /> },
      ]}
      data={filtered} keyExtractor={(r: any) => r.id}
      loading={isLoading} searchPlaceholder={t.searchPlaceholder} onSearch={setSearch}
      emptyTitle={t.emptyTitle}
    />
  )
}
