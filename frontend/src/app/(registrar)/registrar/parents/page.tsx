"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PageHeader } from "@/components/ui/page-header"
import { useParents } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import { Search, Users, UserPlus, Loader2 } from "lucide-react"
import Link from "next/link"
import { parentService } from "@/services/api"
import { getApiUrl } from "@/lib/runtime-config"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Parents / Guardians",
    description: "Manage parent and guardian accounts",
    addParent: "Add Parent",
    searchPlaceholder: "Search by name, email, or phone...",
    search: "Search",
    loading: "Loading...",
    foundOne: "{count} parent found",
    foundMany: "{count} parents found",
    noParents: "No parents found",
    name: "Name", email: "Email", phone: "Phone", linkedStudents: "Linked Students",
    view: "View", idCard: "ID Card",
    searchFailed: "Search failed",
  },
  am: {
    title: "ወላጆች / አሳዳጊዎች",
    description: "የወላጅና አሳዳጊ መለያዎችን ያስተዳድሩ",
    addParent: "ወላጅ ጨምር",
    searchPlaceholder: "በስም፣ በኢሜይል ወይም በስልክ ፈልግ...",
    search: "ፈልግ",
    loading: "በመጫን ላይ...",
    foundOne: "{count} ወላጅ ተገኝቷል",
    foundMany: "{count} ወላጆች ተገኝተዋል",
    noParents: "ወላጆች አልተገኙም",
    name: "ስም", email: "ኢሜይል", phone: "ስልክ", linkedStudents: "የተገናኙ ተማሪዎች",
    view: "ተመልከት", idCard: "መታወቂያ ካርድ",
    searchFailed: "ፍለጋ አልተሳካም",
  },
  om: {
    title: "Maatii / Eegduu",
    description: "Herrega maatii fi eegduu bulchi",
    addParent: "Maatii Dabali",
    searchPlaceholder: "Maqaa, imeelii, yookaan bilbilaan barbaadi...",
    search: "Barbaadi",
    loading: "Fe'aa jira...",
    foundOne: "{count} maatii argameera",
    foundMany: "{count} maatii argamaniiru",
    noParents: "Maatii hin argamne",
    name: "Maqaa", email: "Imeelii", phone: "Bilbila", linkedStudents: "Barattoota Hidhaman",
    view: "Ilaali", idCard: "Kaardii Eenyummaa",
    searchFailed: "Barbaachisuu hin milkoofne",
  },
  ti: {
    title: "ወለዲ / ሓለውቲ",
    description: "ናይ ወለዲን ሓለውቲን ሕሳባት ኣስተዳድር",
    addParent: "ወላዲ ወስኽ",
    searchPlaceholder: "ብስም፣ ብኢመይል ወይ ብስልኪ ድለ...",
    search: "ድለ",
    loading: "ኣብ ምጽዓን...",
    foundOne: "{count} ወላዲ ተረኺቡ",
    foundMany: "{count} ወለዲ ተረኺቦም",
    noParents: "ወለዲ ኣይተረኽቡን",
    name: "ስም", email: "ኢመይል", phone: "ስልኪ", linkedStudents: "ዝተሓሓዙ ተማሃሮ",
    view: "ርአ", idCard: "ካርድ መንነት",
    searchFailed: "ድሌት ኣይተኻእለን",
  },
}

export default function ParentsPage() {
  const [search, setSearch] = useState("")
  const [searchResults, setSearchResults] = useState<any[] | null>(null)
  const { data, isLoading } = useParents({ limit: 50 })
  const [lang] = useLang()
  const t = pick(COPY, lang)

  const parents = searchResults ?? data ?? []

  const searchParents = async () => {
    if (!search.trim()) return
    try {
      const res = await parentService.search({ query: search.trim() })
      setSearchResults(res.data || [])
    } catch { toast({ title: t.searchFailed, variant: "destructive" }) }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title={t.title}
        description={t.description}
        actions={
          <Button variant="outline"><UserPlus className="h-4 w-4 mr-2" /> {t.addParent}</Button>
        }
      />

      <div className="flex items-center gap-2">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder={t.searchPlaceholder} value={search} onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && searchParents()} className="pl-8 rounded-lg" />
        </div>
        <Button variant="outline" size="sm" onClick={searchParents}>{t.search}</Button>
      </div>

      <Card shadow="default">
        <CardHeader className="px-6 py-4">
          <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <Users className="h-4 w-4" /> {isLoading ? t.loading : (parents.length === 1 ? t.foundOne : t.foundMany).replace("{count}", String(parents.length))}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : parents.length === 0 ? (
            <div className="flex flex-col items-center py-12">
              <Users className="h-10 w-10 text-muted-foreground mb-3" />
              <p className="text-muted-foreground">{t.noParents}</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground bg-muted/50">
                  <th className="p-4 font-medium">{t.name}</th>
                  <th className="p-4 font-medium">{t.email}</th>
                  <th className="p-4 font-medium">{t.phone}</th>
                  <th className="p-4 font-medium">{t.linkedStudents}</th>
                  <th className="p-4 font-medium w-24"></th>
                </tr>
              </thead>
              <tbody>
                {parents.map((p: any) => (
                  <tr key={p.id} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                    <td className="p-4 font-medium">{p.first_name} {p.last_name}</td>
                    <td className="p-4 text-muted-foreground">{p.email || "-"}</td>
                    <td className="p-4 text-muted-foreground">{p.phone || "-"}</td>
                    <td className="p-4 text-muted-foreground">{p.students?.length || 0}</td>
                    <td className="p-4 flex gap-1">
                      <Link href={`/registrar/students?parent_id=${p.id}`}>
                        <Button variant="ghost" size="sm">{t.view}</Button>
                      </Link>
                      <Button variant="ghost" size="sm" onClick={() => window.open(`${getApiUrl()}/parents/${p.id}/id-card`, "_blank")}>
                        {t.idCard}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
