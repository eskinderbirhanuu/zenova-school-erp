"use client"

import { useRouter } from "next/navigation"
import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Button } from "@/components/ui/button"
import { useStaff } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Staff", description: "Manage school staff members",
    name: "Name", email: "Email", department: "Department", role: "Role", status: "Status",
    view: "View", addStaff: "Add Staff", empty: "No staff found",
  },
  am: {
    title: "ሰራተኞች", description: "የትምህርት ቤት ሰራተኞችን ያስተዳድሩ",
    name: "ስም", email: "ኢሜይል", department: "ክፍል", role: "ሚና", status: "ሁኔታ",
    view: "ይመልከቱ", addStaff: "ሰራተኛ ጨምር", empty: "ሰራተኛ አልተገኘም",
  },
  om: {
    title: "Hojjettoota", description: "Miseensota manaa barnootaa bulchi",
    name: "Maqaa", email: "Imeelii", department: "Waajjira", role: "Gahee", status: "Haala",
    view: "Ilaali", addStaff: "Hojjetaa Dabali", empty: "Hojjetaan hin argamne",
  },
  ti: {
    title: "ሰራሕተኛታት", description: "ኣባላት ሰራሕተኛታት ቤት ትምህርቲ ኣስተዳድር",
    name: "ስም", email: "ኢመይል", department: "ክፍሊ", role: "ተራ", status: "ኩነታት",
    view: "ርአ", addStaff: "ሰራሕተኛ ወስኽ", empty: "ሰራሕተኛ ኣይተረኸበን",
  },
}

export default function DirectorStaff() {
  const router = useRouter()
  const { data: staff, isLoading } = useStaff()
  const [lang] = useLang()
  const t = pick(COPY, lang)

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "name", header: t.name, render: (s: any) => <span className="font-medium">{s.full_name || s.name}</span> },
        { key: "email", header: t.email, render: (s: any) => <span className="text-muted-foreground">{s.email}</span> },
        { key: "dept", header: t.department, render: (s: any) => <span className="text-muted-foreground">{s.department || s.role_name || "—"}</span> },
        { key: "role", header: t.role, render: (s: any) => <span className="text-muted-foreground">{s.employee_type || s.role_name || "—"}</span> },
        { key: "status", header: t.status, render: (s: any) => <StatusBadge status={s.is_active ? "active" : "inactive"} /> },
        { key: "actions", header: "", render: () => <Button variant="ghost" size="sm">{t.view}</Button> },
      ]}
      data={staff || []} keyExtractor={(s: any) => s.id}
      loading={isLoading} onCreateLabel={t.addStaff} onCreateClick={() => router.push("/director/staff/new")}
      emptyTitle={t.empty}
    />
  )
}
