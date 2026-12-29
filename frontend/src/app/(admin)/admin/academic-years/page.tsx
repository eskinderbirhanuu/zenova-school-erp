"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toast } from "@/hooks/use-toast"
import { Calendar, Loader2, Plus, CheckCircle2, XCircle, Star } from "lucide-react"
import { useAcademicYears, useCreateAcademicYear, useSetCurrentAcademicYear } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Academic Years", subtitle: "Manage academic years and semesters", newYear: "New Year",
    created: "Academic year created", createFailed: "Failed to create",
    setCurrentSuccess: "Academic year set as current", updateFailed: "Failed to update",
    createTitle: "Create Academic Year", yearName: "Year Name", yearNamePlaceholder: "e.g. 2025/2026",
    startDate: "Start Date", endDate: "End Date",
    cancel: "Cancel", saving: "Saving...", create: "Create",
    loading: "Loading...", yearCountOne: "1 academic year", yearCountMany: "{count} academic years",
    empty: "No academic years found. Create one to get started.", createYear: "Create Year",
    name: "Name", status: "Status", current: "Current", inactive: "Inactive", setCurrent: "Set Current",
  },
  am: {
    title: "የትምህርት ዓመታት", subtitle: "የትምህርት ዓመታትን እና ሴሚስተሮችን ያስተዳድሩ", newYear: "አዲስ ዓመት",
    created: "የትምህርት ዓመት ተፈጥሯል", createFailed: "መፍጠር አልተሳካም",
    setCurrentSuccess: "የትምህርት ዓመቱ አሁናዊ ሆኖ ተይዟል", updateFailed: "ማሻሻል አልተሳካም",
    createTitle: "የትምህርት ዓመት ፍጠር", yearName: "የዓመት ስም", yearNamePlaceholder: "ለምሳሌ 2025/2026",
    startDate: "የመጀመሪያ ቀን", endDate: "የማጠናቀቂያ ቀን",
    cancel: "ሰርዝ", saving: "በማስቀመጥ ላይ...", create: "ፍጠር",
    loading: "በመጫን ላይ...", yearCountOne: "1 የትምህርት ዓመት", yearCountMany: "{count} የትምህርት ዓመታት",
    empty: "የትምህርት ዓመታት አልተገኙም። ለመጀመር አንዱን ይፍጠሩ።", createYear: "ዓመት ፍጠር",
    name: "ስም", status: "ሁኔታ", current: "አሁናዊ", inactive: "የማይንቀሳቀስ", setCurrent: "አሁናዊ አድርግ",
  },
  om: {
    title: "Waggaawwan Barnootaa", subtitle: "Waggaawwan barnootaa fi semisteerota bulchi", newYear: "Waggaa Haaraa",
    created: "Waggaan barnootaa uumameera", createFailed: "Uumuun hin milkoofne",
    setCurrentSuccess: "Waggaan barnootaa kan ammaa taasifameera", updateFailed: "Haaromsuun hin milkoofne",
    createTitle: "Waggaa Barnootaa Uumi", yearName: "Maqaa Waggaa", yearNamePlaceholder: "fkn 2025/2026",
    startDate: "Guyyaa Jalqabaa", endDate: "Guyyaa Xumuraa",
    cancel: "Dhiisi", saving: "Olkaa'aa jira...", create: "Uumi",
    loading: "Fe'aa jira...", yearCountOne: "Waggaa barnootaa 1", yearCountMany: "Waggaawwan barnootaa {count}",
    empty: "Waggaawwan barnootaa hin argamne. Jalqabuuf tokko uumi.", createYear: "Waggaa Uumi",
    name: "Maqaa", status: "Haala", current: "Ammaa", inactive: "Hin sochoone", setCurrent: "Ammaa Godhi",
  },
  ti: {
    title: "ዓመታት ትምህርቲ", subtitle: "ዓመታት ትምህርቲን ሰምስተራትን ኣመሓድር", newYear: "ሓድሽ ዓመት",
    created: "ዓመት ትምህርቲ ተፈጢሩ", createFailed: "ምፍጣር ኣይተዓወተን",
    setCurrentSuccess: "ዓመት ትምህርቲ ከም ህሉው ተቐምጥዩ", updateFailed: "ምሕዳስ ኣይተዓወተን",
    createTitle: "ዓመት ትምህርቲ ፍጠር", yearName: "ስም ዓመት", yearNamePlaceholder: "ኣብነት 2025/2026",
    startDate: "ዕለት መጀመሪያ", endDate: "ዕለት መወዳእታ",
    cancel: "ሰርዝ", saving: "ይዕቀም ኣሎ...", create: "ፍጠር",
    loading: "ይጽዕን ኣሎ...", yearCountOne: "1 ዓመት ትምህርቲ", yearCountMany: "{count} ዓመታት ትምህርቲ",
    empty: "ዓመታት ትምህርቲ ኣይተረኽቡን። ንምጅማር ሓደ ፍጠር።", createYear: "ዓመት ፍጠር",
    name: "ስም", status: "ኩነታት", current: "ህሉው", inactive: "ዘይንጡፍ", setCurrent: "ህሉው ግበር",
  },
}

export default function AdminAcademicYears() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: years = [], isLoading } = useAcademicYears()
  const createAcademicYear = useCreateAcademicYear()
  const setCurrentAcademicYear = useSetCurrentAcademicYear()
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ name: "", start_date: "", end_date: "" })

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await createAcademicYear.mutateAsync(form as any)
      toast({ title: t.created })
      setShowForm(false)
      setForm({ name: "", start_date: "", end_date: "" })
    } catch (err: any) {
      toast({ title: err?.response?.data?.detail || t.createFailed, variant: "destructive" })
    }
  }

  const handleSetCurrent = async (id: string) => {
    try {
      await setCurrentAcademicYear.mutateAsync(id)
      toast({ title: t.setCurrentSuccess })
    } catch { toast({ title: t.updateFailed, variant: "destructive" }) }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">{t.title}</h1>
          <p className="text-sm text-muted-foreground">{t.subtitle}</p>
        </div>
        <Button onClick={() => setShowForm(!showForm)}><Plus className="h-4 w-4" /> {t.newYear}</Button>
      </div>

      {showForm && (
        <Card>
          <CardHeader><CardTitle className="text-lg">{t.createTitle}</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">{t.yearName}</label>
                <Input placeholder={t.yearNamePlaceholder} value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} required />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label className="text-sm font-medium">{t.startDate}</label>
                  <Input type="date" value={form.start_date} onChange={e => setForm(p => ({ ...p, start_date: e.target.value }))} required />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">{t.endDate}</label>
                  <Input type="date" value={form.end_date} onChange={e => setForm(p => ({ ...p, end_date: e.target.value }))} required />
                </div>
              </div>
              <div className="flex justify-end gap-3">
                <Button type="button" variant="outline" onClick={() => setShowForm(false)}>{t.cancel}</Button>
                <Button type="submit" disabled={createAcademicYear.isPending}>
                  {createAcademicYear.isPending ? <><Loader2 className="h-4 w-4 animate-spin" /> {t.saving}</> : t.create}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle className="text-lg">{isLoading ? t.loading : years.length === 1 ? t.yearCountOne : t.yearCountMany.replace("{count}", String(years.length))}</CardTitle></CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : years.length === 0 ? (
            <div className="flex flex-col items-center py-12">
              <Calendar className="h-10 w-10 text-muted-foreground mb-3" />
              <p className="text-muted-foreground">{t.empty}</p>
              <Button variant="outline" className="mt-4" onClick={() => setShowForm(true)}><Plus className="h-4 w-4" /> {t.createYear}</Button>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="p-4 font-medium">{t.name}</th>
                  <th className="p-4 font-medium">{t.startDate}</th>
                  <th className="p-4 font-medium">{t.endDate}</th>
                  <th className="p-4 font-medium">{t.status}</th>
                  <th className="p-4 font-medium w-28"></th>
                </tr>
              </thead>
              <tbody>
                {years.map((y: any) => (
                  <tr key={y.id} className="border-b last:border-0 hover:bg-muted/50">
                    <td className="p-4 font-medium">{y.name}</td>
                    <td className="p-4 text-muted-foreground">{y.start_date ? new Date(y.start_date).toLocaleDateString() : "—"}</td>
                    <td className="p-4 text-muted-foreground">{y.end_date ? new Date(y.end_date).toLocaleDateString() : "—"}</td>
                    <td className="p-4">
                      {y.is_current ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-green-100 text-green-700 px-2 py-0.5 text-xs">
                          <Star className="h-3 w-3 fill-current" /> {t.current}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 text-gray-500 px-2 py-0.5 text-xs">
                          <XCircle className="h-3 w-3" /> {t.inactive}
                        </span>
                      )}
                    </td>
                    <td className="p-4">
                      {!y.is_current && (
                        <Button variant="ghost" size="sm" onClick={() => handleSetCurrent(y.id)}>
                          <CheckCircle2 className="h-3 w-3" /> {t.setCurrent}
                        </Button>
                      )}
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
