"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PageHeader } from "@/components/ui/page-header"
import { StatusBadge } from "@/components/ui/status-badge"
import { useCorporateDepartments } from "@/hooks/queries"
import { corporateService } from "@/services/api"
import { Loader2, Plus, Search } from "lucide-react"
import Link from "next/link"
import { toast } from "@/hooks/use-toast"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Departments",
    description: "Manage corporate departments",
    newDepartment: "New Department",
    deactivated: "Department deactivated",
    activated: "Department activated",
    updateFailed: "Update failed",
    searchPlaceholder: "Search departments...",
    code: "Code",
    name: "Name",
    descriptionCol: "Description",
    status: "Status",
    actions: "Actions",
    noDepartments: "No departments found",
    active: "Active",
    inactive: "Inactive",
    deactivate: "Deactivate",
    activate: "Activate",
  },
  am: {
    title: "ክፍሎች",
    description: "የድርጅቱን ክፍሎች ያስተዳድሩ",
    newDepartment: "አዲስ ክፍል",
    deactivated: "ክፍሉ ተሰናክሏል",
    activated: "ክፍሉ ተነቅቷል",
    updateFailed: "ማሻሻያው አልተሳካም",
    searchPlaceholder: "ክፍሎችን ፈልግ...",
    code: "ኮድ",
    name: "ስም",
    descriptionCol: "መግለጫ",
    status: "ሁኔታ",
    actions: "ተግባራት",
    noDepartments: "ክፍሎች አልተገኙም",
    active: "ንቁ",
    inactive: "ቦዝኗል",
    deactivate: "ሰናክል",
    activate: "አንቃ",
  },
  om: {
    title: "Kutaa Hojii",
    description: "Kutaa hojii daldalaa bulchi",
    newDepartment: "Kutaa Hojii Haaraa",
    deactivated: "Kutaan hojii dhaabbateera",
    activated: "Kutaan hojii banameera",
    updateFailed: "Haaromsi hin milkoofne",
    searchPlaceholder: "Kutaa hojii barbaadi...",
    code: "Koodii",
    name: "Maqaa",
    descriptionCol: "Ibsa",
    status: "Haala",
    actions: "Tarkaanfiiwwan",
    noDepartments: "Kutaan hojii hin argamne",
    active: "Hojii irra jira",
    inactive: "Hojii irra hin jiru",
    deactivate: "Dhaabi",
    activate: "Banii",
  },
  ti: {
    title: "ክፍልታት",
    description: "ክፍልታት ድርጅት ኣመሓድር",
    newDepartment: "ሓድሽ ክፍሊ",
    deactivated: "ክፍሊ ተሰናኺሉ",
    activated: "ክፍሊ ተኣንቂሑ",
    updateFailed: "ምምሕያሽ ኣይተዓወተን",
    searchPlaceholder: "ክፍልታት ድለ...",
    code: "ኮድ",
    name: "ስም",
    descriptionCol: "መግለጺ",
    status: "ኩነታት",
    actions: "ተግባራት",
    noDepartments: "ክፍልታት ኣይተረኽቡን",
    active: "ንቁዕ",
    inactive: "ዘይንቁዕ",
    deactivate: "ኣሰናኽል",
    activate: "ኣንቅሕ",
  },
}

export default function DepartmentsPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [search, setSearch] = useState("")
  const { data: departments, isLoading } = useCorporateDepartments(true)

  const doToggle = async (id: string, current: boolean) => {
    try {
      await corporateService.departments.update(id, { is_active: !current })
      toast({ title: current ? t.deactivated : t.activated })
    } catch {
      toast({ title: t.updateFailed, variant: "destructive" })
    }
  }

  const filtered = (departments || []).filter((d: any) =>
    !search || d.name?.toLowerCase().includes(search.toLowerCase()) || d.code?.toLowerCase().includes(search.toLowerCase())
  )

  if (isLoading) {
    return <div className="flex items-center justify-center min-h-[60vh]"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.title}
        description={t.description}
        actions={<Link href="/corporate/departments/new"><Button><Plus className="h-4 w-4 mr-2" /> {t.newDepartment}</Button></Link>}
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
                <th className="pb-3 font-medium">{t.code}</th>
                <th className="pb-3 font-medium">{t.name}</th>
                <th className="pb-3 font-medium">{t.descriptionCol}</th>
                <th className="pb-3 font-medium">{t.status}</th>
                <th className="pb-3 font-medium">{t.actions}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td className="py-8 text-center text-muted-foreground" colSpan={5}>{t.noDepartments}</td></tr>
              ) : filtered.map((dept: any) => (
                <tr key={dept.id} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                  <td className="py-3 font-mono text-xs">{dept.code}</td>
                  <td className="py-3 font-medium">{dept.name}</td>
                  <td className="py-3 text-muted-foreground max-w-xs truncate">{dept.description || "—"}</td>
                  <td className="py-3">
                    <StatusBadge status={dept.is_active ? t.active : t.inactive} variant={dept.is_active ? "success" : "default"} />
                  </td>
                  <td className="py-3">
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => doToggle(dept.id, dept.is_active)}>
                        {dept.is_active ? t.deactivate : t.activate}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
