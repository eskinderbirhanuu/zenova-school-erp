"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PageHeader } from "@/components/ui/page-header"
import { StatusBadge } from "@/components/ui/status-badge"
import { useCorporateEmployees, useDeleteCorporateEmployee } from "@/hooks/queries"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Loader2, Plus, Search, Pencil, Trash2 } from "lucide-react"
import Link from "next/link"
import { toast } from "@/hooks/use-toast"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Employees", description: "Manage ZENOVA corporate employees",
    newEmployee: "New Employee", searchPlaceholder: "Search employees...",
    employeeId: "Employee ID", fullName: "Full Name", email: "Email",
    department: "Department", position: "Position", status: "Status", actions: "Actions",
    noEmployees: "No employees found", active: "Active", inactive: "Inactive",
    employeeDeleted: "Employee deleted", deleteFailed: "Delete failed",
    deleteTitle: "Delete employee?",
    deleteDescriptionPre: "This permanently removes",
    deleteDescriptionPost: "and deactivates their linked login account. This cannot be undone.",
    delete: "Delete",
  },
  am: {
    title: "ሰራተኞች", description: "የZENOVA የድርጅት ሰራተኞችን ያስተዳድሩ",
    newEmployee: "አዲስ ሰራተኛ", searchPlaceholder: "ሰራተኞችን ፈልግ...",
    employeeId: "የሰራተኛ መለያ", fullName: "ሙሉ ስም", email: "ኢሜይል",
    department: "ክፍል", position: "የስራ ድርሻ", status: "ሁኔታ", actions: "ተግባራት",
    noEmployees: "ምንም ሰራተኞች አልተገኙም", active: "ንቁ", inactive: "ያልነቃ",
    employeeDeleted: "ሰራተኛው ተሰርዟል", deleteFailed: "መሰረዝ አልተሳካም",
    deleteTitle: "ሰራተኛውን ሰርዝ?",
    deleteDescriptionPre: "ይህ በቋሚነት ያስወግዳል",
    deleteDescriptionPost: "እና የተገናኘውን የመግቢያ መለያ ያቦዝናል። ይህ መልሶ ሊቀለበስ አይችልም።",
    delete: "ሰርዝ",
  },
  om: {
    title: "Hojjettoota", description: "Hojjettoota daldalaa ZENOVA bulchi",
    newEmployee: "Hojjetaa Haaraa", searchPlaceholder: "Hojjettoota barbaadi...",
    employeeId: "Eenyummaa Hojjetaa", fullName: "Maqaa Guutuu", email: "Imeelii",
    department: "Waajjira", position: "Gahee", status: "Haala", actions: "Gochawwan",
    noEmployees: "Hojjettoonni hin argamne", active: "Sochii jira", inactive: "Sochii hin jiru",
    employeeDeleted: "Hojjetaan haqameera", deleteFailed: "Haqamuun hin milkoofne",
    deleteTitle: "Hojjetaa haqi?",
    deleteDescriptionPre: "Kun yeroo hunda ni haqa",
    deleteDescriptionPost: "akkasumas herrega seenuu isaatti hidhame ni dhaabsisa. Kun deebi'ee hin qaalamu.",
    delete: "Haqi",
  },
  ti: {
    title: "ሰራሕተኛታት", description: "ሰራሕተኛታት ድርጅት ZENOVA ኣመሓድር",
    newEmployee: "ሓድሽ ሰራሕተኛ", searchPlaceholder: "ሰራሕተኛታት ድለ...",
    employeeId: "መለያ ሰራሕተኛ", fullName: "ምሉእ ስም", email: "ኢመይል",
    department: "ክፍሊ", position: "ማዕረግ ስራሕ", status: "ኩነታት", actions: "ተግባራት",
    noEmployees: "ሰራሕተኛታት ኣይተረኽቡን", active: "ንቁዕ", inactive: "ዘይንቁዕ",
    employeeDeleted: "ሰራሕተኛ ተሰሪዙ", deleteFailed: "ምስራዝ ኣይተዓወተን",
    deleteTitle: "ሰራሕተኛ ክስረዝ?",
    deleteDescriptionPre: "እዚ ንዘለኣለም ይስዕር",
    deleteDescriptionPost: "ከምኡውን ተያያዚ ሕዝቢ መእተዎም የሰናኽል። እዚ ክምለስ ኣይክእልን።",
    delete: "ስረዝ",
  },
}

export default function EmployeesPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [search, setSearch] = useState("")
  const router = useRouter()
  const { data: employees, isLoading } = useCorporateEmployees()
  const deleteMutation = useDeleteCorporateEmployee()
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null)

  const doDelete = async (id: string) => {
    try {
      await deleteMutation.mutateAsync(id)
      toast({ title: t.employeeDeleted })
    } catch {
      toast({ title: t.deleteFailed, variant: "destructive" })
    }
  }

  const filtered = (employees || []).filter((e: any) =>
    !search || e.full_name?.toLowerCase().includes(search.toLowerCase()) || e.employee_id?.toLowerCase().includes(search.toLowerCase()) || e.email?.toLowerCase().includes(search.toLowerCase())
  )

  if (isLoading) {
    return <div className="flex items-center justify-center min-h-[60vh]"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.title}
        description={t.description}
        actions={<Link href="/corporate/employees/new"><Button><Plus className="h-4 w-4 mr-2" /> {t.newEmployee}</Button></Link>}
      />
      <Card>
        <CardHeader>
          <div className="flex items-center gap-4">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input className="pl-9" placeholder={t.searchPlaceholder} value={search} onChange={e => setSearch(e.target.value)} />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="pb-3 font-medium">{t.employeeId}</th>
                <th className="pb-3 font-medium">{t.fullName}</th>
                <th className="pb-3 font-medium">{t.email}</th>
                <th className="pb-3 font-medium">{t.department}</th>
                <th className="pb-3 font-medium">{t.position}</th>
                <th className="pb-3 font-medium">{t.status}</th>
                <th className="pb-3 font-medium">{t.actions}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td className="py-8 text-center text-muted-foreground" colSpan={7}>{t.noEmployees}</td></tr>
              ) : filtered.map((emp: any) => (
                <tr key={emp.id} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                  <td className="py-3 font-mono text-xs">{emp.employee_id}</td>
                  <td className="py-3 font-medium">{emp.full_name}</td>
                  <td className="py-3">{emp.email}</td>
                  <td className="py-3">{emp.department_name || "—"}</td>
                  <td className="py-3">{emp.position || "—"}</td>
                  <td className="py-3"><StatusBadge status={emp.status === "active" ? t.active : t.inactive} variant={emp.status === "active" ? "success" : "default"} /></td>
                  <td className="py-3">
                    <div className="flex gap-2">
                      <Button variant="ghost" size="sm" onClick={() => router.push(`/corporate/employees/${emp.id}`)}><Pencil className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="sm" onClick={() => setDeleteTarget({ id: emp.id, name: emp.full_name })}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => { if (!o) setDeleteTarget(null) }}
        title={t.deleteTitle}
        description={
          deleteTarget
            ? <>{t.deleteDescriptionPre} <span className="font-semibold">{deleteTarget.name}</span> {t.deleteDescriptionPost}</>
            : ""
        }
        confirmLabel={t.delete}
        variant="destructive"
        onConfirm={async () => { if (deleteTarget) await doDelete(deleteTarget.id) }}
      />
    </div>
  )
}
