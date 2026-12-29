"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { useForm, FormProvider } from "react-hook-form"
import { FormField } from "@/components/ui/form"
import { Plus, Trash2, Loader2, Megaphone } from "lucide-react"
import { StatusBadge } from "@/components/ui/status-badge"
import { useToast } from "@/hooks/use-toast"
import { useAnnouncements, useCreateAnnouncement, useDeleteAnnouncement } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Announcements", subtitle: "Post and manage school-wide announcements.",
    newAnnouncement: "New Announcement", fieldTitle: "Title", content: "Content",
    targetRoles: "Target Roles (comma-separated, empty = all)", cancel: "Cancel", publish: "Publish",
    published: "Announcement published", failedCreate: "Failed to create announcement",
    noAnnouncements: "No announcements yet.", forRoles: " — For: {roles}", allRoles: " — All roles",
    deleted: "Announcement deleted",
  },
  am: {
    title: "ማስታወቂያዎች", subtitle: "በትምህርት ቤቱ ሁሉ የሚታዩ ማስታወቂያዎችን ይለጥፉ እና ያስተዳድሩ።",
    newAnnouncement: "አዲስ ማስታወቂያ", fieldTitle: "ርዕስ", content: "ይዘት",
    targetRoles: "ዒላማ ሚናዎች (በነጠላ ሰረዝ የተለዩ፣ ባዶ = ሁሉም)", cancel: "ሰርዝ", publish: "አትም",
    published: "ማስታወቂያው ታትሟል", failedCreate: "ማስታወቂያ መፍጠር አልተሳካም",
    noAnnouncements: "እስካሁን ማስታወቂያዎች የሉም።", forRoles: " — ለ: {roles}", allRoles: " — ሁሉም ሚናዎች",
    deleted: "ማስታወቂያው ጠፍቷል",
  },
  om: {
    title: "Beeksisawwan", subtitle: "Beeksisawwan mana barumsaa guutuu dhaabuun bulchi.",
    newAnnouncement: "Beeksisa Haaraa", fieldTitle: "Mata duree", content: "Qabiyyee",
    targetRoles: "Gahee Olliyoo (kommaadhaan adda baasama, duwwaa = hundi)", cancel: "Haqi", publish: "Maxxansi",
    published: "Beeksisni maxxanfameera", failedCreate: "Beeksisa uumuu hin dandeenye",
    noAnnouncements: "Ammaaf beeksisawwan hin jiran.", forRoles: " — Kan: {roles}", allRoles: " — Gahee hundaaf",
    deleted: "Beeksisni balleeffameera",
  },
  ti: {
    title: "መፍለጢታት", subtitle: "ኣብ ምሉእ ቤት ትምህርቲ ዝረኣዩ መፍለጢታት ገጥርን ኣመሓድርን።",
    newAnnouncement: "ሓድሽ መፍለጢ", fieldTitle: "ኣርእስቲ", content: "ትሕዝቶ",
    targetRoles: "ዕላማ ተራታት (ብኮማ ዝተፈላለዩ፣ ባዶ = ኩሎም)", cancel: "ሰርዝ", publish: "ኣውጽእ",
    published: "መፍለጢ ወጺኡ", failedCreate: "መፍለጢ ምፍጣር ኣይተዓወተን",
    noAnnouncements: "ክሳብ ሕጂ መፍለጢ የለን።", forRoles: " — ን: {roles}", allRoles: " — ኩሎም ተራታት",
    deleted: "መፍለጢ ተሰረዘ",
  },
}

export default function AnnouncementsPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { toast } = useToast()
  const [showForm, setShowForm] = useState(false)
  const { data: announcements = [], isLoading } = useAnnouncements()
  const form = useForm({ defaultValues: { title: "", content: "", target_roles: "" } })

  const createMutation = useCreateAnnouncement()
  const deleteMutation = useDeleteAnnouncement()

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t.title}</h1>
          <p className="text-gray-600">{t.subtitle}</p>
        </div>
        <Button onClick={() => setShowForm(!showForm)}>
          <Plus className="h-4 w-4 mr-1" /> {t.newAnnouncement}
        </Button>
      </div>

      {showForm && (
        <Card>
          <FormProvider {...form}>
            <form onSubmit={form.handleSubmit((data: any) => createMutation.mutate(data, {
                  onSuccess: () => {
                    toast({ title: t.published })
                    form.reset()
                    setShowForm(false)
                  },
                  onError: (e: any) => {
                    toast({ title: e?.response?.data?.detail || t.failedCreate, variant: "destructive" })
                  },
                }))}>
              <CardContent className="p-6 space-y-4">
                <FormField name="title" label={t.fieldTitle} required />
                <FormField name="content" label={t.content} textarea required />
                <FormField name="target_roles" label={t.targetRoles}
                  placeholder="TEACHER, PARENT, STUDENT" />
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setShowForm(false)}>{t.cancel}</Button>
                  <Button type="submit" disabled={createMutation.isPending}>
                    {createMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : null}
                    {t.publish}
                  </Button>
                </div>
              </CardContent>
            </form>
          </FormProvider>
        </Card>
      )}

      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-gray-400" /></div>
      ) : announcements.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-gray-500">{t.noAnnouncements}</CardContent></Card>
      ) : (
        <div className="space-y-3">
          {announcements.map((a: any) => (
            <Card key={a.id}>
              <CardContent className="p-4">
                <div className="flex justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <Megaphone className="h-4 w-4 text-indigo-500" />
                      <h3 className="font-semibold">{a.title}</h3>
                      <StatusBadge status={a.is_published ? "active" : "draft"} />
                    </div>
                    <p className="text-sm text-gray-600 mt-1 whitespace-pre-wrap">{a.content}</p>
                    <p className="text-xs text-gray-400 mt-2">
                      {a.created_at ? new Date(a.created_at).toLocaleString() : ""}
                      {a.target_roles ? t.forRoles.replace("{roles}", a.target_roles) : t.allRoles}
                    </p>
                  </div>
                  <button onClick={() => deleteMutation.mutate(a.id, { onSuccess: () => toast({ title: t.deleted }) })} className="text-gray-400 hover:text-red-600 ml-4">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
