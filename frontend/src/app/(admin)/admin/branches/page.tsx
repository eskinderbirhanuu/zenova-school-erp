"use client"

import { useState } from "react"
import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Button } from "@/components/ui/button"
import { MapPin, Phone, User, Pencil } from "lucide-react"
import Link from "next/link"
import { useBranches } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Branches", description: "Manage school branches and campuses",
    name: "Name", code: "Code", location: "Location", phone: "Phone",
    principal: "Principal", students: "Students", status: "Status",
    searchPlaceholder: "Search branches...", createLabel: "New Branch",
    emptyTitle: "No branches found",
  },
  am: {
    title: "ቅርንጫፎች", description: "የትምህርት ቤት ቅርንጫፎችንና ካምፓሶችን ያስተዳድሩ",
    name: "ስም", code: "ኮድ", location: "ቦታ", phone: "ስልክ",
    principal: "ርዕሰ መምህር", students: "ተማሪዎች", status: "ሁኔታ",
    searchPlaceholder: "ቅርንጫፎችን ፈልግ...", createLabel: "አዲስ ቅርንጫፍ",
    emptyTitle: "ቅርንጫፎች አልተገኙም",
  },
  om: {
    title: "Dameewwan", description: "Dameewwan mana barumsaa fi kaampaasota bulchi",
    name: "Maqaa", code: "Koodii", location: "Bakka", phone: "Bilbila",
    principal: "Bulchaa", students: "Barattoota", status: "Haala",
    searchPlaceholder: "Dameewwan barbaadi...", createLabel: "Damee Haaraa",
    emptyTitle: "Dameen hin argamne",
  },
  ti: {
    title: "ጨናፍር", description: "ናይ ቤት ትምህርቲ ጨናፍርን ካምፓሳትን ኣስተዳድር",
    name: "ስም", code: "ኮድ", location: "ቦታ", phone: "ስልኪ",
    principal: "ርእሰ መምህር", students: "ተማሃሮ", status: "ኩነታት",
    searchPlaceholder: "ጨናፍር ድለ...", createLabel: "ሓድሽ ጨንፈር",
    emptyTitle: "ጨናፍር ኣይተረኽቡን",
  },
}

export default function AdminBranches() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [search, setSearch] = useState("")
  const { data: branchesData, isLoading } = useBranches()
  const branches = (branchesData || []).map((b: any) => ({ ...b, students: b.student_count ?? b.students ?? 0 }))

  const filtered = branches.filter((b: any) => !search || b.name.toLowerCase().includes(search.toLowerCase()) || b.code.toLowerCase().includes(search.toLowerCase()))

  return (
    <GenericListPage
      title={t.title}
      description={t.description}
      columns={[
        { key: "name", header: t.name, render: (b) => <span className="font-medium">{b.name}</span> },
        { key: "code", header: t.code, render: (b) => <span className="font-mono text-xs text-muted-foreground">{b.code}</span> },
        { key: "address", header: t.location, render: (b) => <span className="flex items-center gap-1 text-muted-foreground"><MapPin className="h-3 w-3" />{b.address}</span> },
        { key: "phone", header: t.phone, render: (b) => <span className="flex items-center gap-1 text-muted-foreground"><Phone className="h-3 w-3" />{b.phone}</span> },
        { key: "principal", header: t.principal, render: (b) => <span className="flex items-center gap-1 text-muted-foreground"><User className="h-3 w-3" />{b.principal}</span> },
        { key: "students", header: t.students, render: (b) => <span>{b.students.toLocaleString()}</span> },
        { key: "status", header: t.status, render: (b) => <StatusBadge status={b.status} /> },
        { key: "actions", header: "", render: (b) => <Link href={`/admin/branches/${b.id}`}><Button variant="ghost" size="sm"><Pencil className="h-3 w-3" /></Button></Link> },
      ]}
      data={filtered}
      keyExtractor={(b) => b.id}
      loading={isLoading}
      searchPlaceholder={t.searchPlaceholder}
      onSearch={setSearch}
      onCreateLabel={t.createLabel}
      onCreateClick={() => window.location.href = "/admin/branches/new"}
      emptyTitle={t.emptyTitle}
    />
  )
}
