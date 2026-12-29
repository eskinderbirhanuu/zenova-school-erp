"use client"

import { useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { GenericFormCard } from "@/components/ui/generic-form-card"
import { Input } from "@/components/ui/input"
import { toast } from "@/hooks/use-toast"
import { useBranch, useUpdateBranch } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    updated: "Branch updated",
    updateFailed: "Failed to update",
    editBranch: "Edit Branch",
    saveChanges: "Save Changes",
    branchName: "Branch Name",
    branchCode: "Branch Code",
    address: "Address",
    phone: "Phone",
    email: "Email",
  },
  am: {
    updated: "ቅርንጫፍ ተዘምኗል",
    updateFailed: "ማዘመን አልተሳካም",
    editBranch: "ቅርንጫፍ አስተካክል",
    saveChanges: "ለውጦችን አስቀምጥ",
    branchName: "የቅርንጫፍ ስም",
    branchCode: "የቅርንጫፍ ኮድ",
    address: "አድራሻ",
    phone: "ስልክ",
    email: "ኢሜይል",
  },
  om: {
    updated: "Dameen haaromfameera",
    updateFailed: "Haaromsuu hin dandeenye",
    editBranch: "Damee Gulaali",
    saveChanges: "Jijjiirama Olkaa'i",
    branchName: "Maqaa Damee",
    branchCode: "Koodii Damee",
    address: "Teessoo",
    phone: "Bilbila",
    email: "Imeelii",
  },
  ti: {
    updated: "ጨንፈር ተሓዲሱ",
    updateFailed: "ምሕዳስ ኣይተዓወተን",
    editBranch: "ጨንፈር ኣስተኻኽል",
    saveChanges: "ለውጥታት ኣቐምጥ",
    branchName: "ስም ጨንፈር",
    branchCode: "ኮድ ጨንፈር",
    address: "ኣድራሻ",
    phone: "ተሌፎን",
    email: "ኢመይል",
  },
}

export default function EditBranchPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const params = useParams()
  const router = useRouter()
  const id = params.id as string
  const { data: branch, isLoading: fetching } = useBranch(id)
  const updateBranch = useUpdateBranch()
  const [form, setForm] = useState({ name: "", code: "", address: "", phone: "", email: "" })
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (branch) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setForm({ name: branch.name || "", code: branch.code || "", address: branch.address || "", phone: branch.phone || "", email: (branch as any).email || "" })
    }
  }, [branch])

  const update = (p: Partial<typeof form>) => setForm(prev => ({ ...prev, ...p }))

  const handleSubmit = async () => {
    setLoading(true)
    try {
      await updateBranch.mutateAsync({ id, data: form as any })
      toast({ title: t.updated })
      router.push("/admin/branches")
    } catch (err: any) {
      toast({ title: err?.response?.data?.detail || t.updateFailed, variant: "destructive" })
    } finally { setLoading(false) }
  }

  return (
    <div className="max-w-2xl mx-auto">
      <GenericFormCard title={t.editBranch} backHref="/admin/branches" onSubmit={handleSubmit} loading={loading || fetching} saveLabel={t.saveChanges}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label className="text-sm font-medium">{t.branchName}</label>
            <Input value={form.name} onChange={e => update({ name: e.target.value })} required />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">{t.branchCode}</label>
            <Input value={form.code} onChange={e => update({ code: e.target.value })} required />
          </div>
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium">{t.address}</label>
          <Input value={form.address} onChange={e => update({ address: e.target.value })} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label className="text-sm font-medium">{t.phone}</label>
            <Input type="tel" value={form.phone} onChange={e => update({ phone: e.target.value })} />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">{t.email}</label>
            <Input type="email" value={form.email} onChange={e => update({ email: e.target.value })} />
          </div>
        </div>
      </GenericFormCard>
    </div>
  )
}
