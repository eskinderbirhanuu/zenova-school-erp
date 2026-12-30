"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { GenericFormCard } from "@/components/ui/generic-form-card"
import { Input } from "@/components/ui/input"
import { toast } from "@/hooks/use-toast"
import { CheckCircle2, Key } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { useCreateBranch } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    createdToast: "Branch created successfully",
    failedToast: "Failed to create branch",
    branchCreated: "Branch Created",
    redirecting: "Redirecting to branches list...",
    title: "New Branch",
    saveLabel: "Create Branch",
    branchName: "Branch Name",
    branchNamePlaceholder: "e.g. Main Campus",
    branchCode: "Branch Code",
    branchCodePlaceholder: "e.g. MC-001",
    address: "Address",
    addressPlaceholder: "Branch address",
    phone: "Phone",
    principal: "Principal",
    principalPlaceholder: "Principal name",
    license: "Branch License",
    licenseKey: "Branch License Key",
  },
  am: {
    createdToast: "ቅርንጫፍ በተሳካ ሁኔታ ተፈጥሯል",
    failedToast: "ቅርንጫፍ መፍጠር አልተሳካም",
    branchCreated: "ቅርንጫፍ ተፈጥሯል",
    redirecting: "ወደ ቅርንጫፎች ዝርዝር በመቀየር ላይ...",
    title: "አዲስ ቅርንጫፍ",
    saveLabel: "ቅርንጫፍ ፍጠር",
    branchName: "የቅርንጫፍ ስም",
    branchNamePlaceholder: "ለምሳሌ፡ ዋና ግቢ",
    branchCode: "የቅርንጫፍ ኮድ",
    branchCodePlaceholder: "ለምሳሌ፡ MC-001",
    address: "አድራሻ",
    addressPlaceholder: "የቅርንጫፍ አድራሻ",
    phone: "ስልክ",
    principal: "ርዕሰ መምህር",
    principalPlaceholder: "የርዕሰ መምህር ስም",
    license: "የቅርንጫፍ ፈቃድ",
    licenseKey: "የቅርንጫፍ ፈቃድ ቁልፍ",
  },
  om: {
    createdToast: "Dameen milkaa'inaan uumame",
    failedToast: "Damee uumuu hin dandeenye",
    branchCreated: "Damee Uumame",
    redirecting: "Gara tarree damee deebi'aa jira...",
    title: "Damee Haaraa",
    saveLabel: "Damee Uumi",
    branchName: "Maqaa Damee",
    branchNamePlaceholder: "fkn. Kaampasii Guddaa",
    branchCode: "Koodii Damee",
    branchCodePlaceholder: "fkn. MC-001",
    address: "Teessoo",
    addressPlaceholder: "Teessoo damee",
    phone: "Bilbila",
    principal: "Itti Gaafataa",
    principalPlaceholder: "Maqaa itti gaafataa",
    license: "Eeyyama Damee",
    licenseKey: "Furtuu Eeyyama Damee",
  },
  ti: {
    createdToast: "ጨንፈር ብዓወት ተፈጢሩ",
    failedToast: "ጨንፈር ምፍጣር ኣይተዓወተን",
    branchCreated: "ጨንፈር ተፈጢሩ",
    redirecting: "ናብ ዝርዝር ጨንፈራት ይምለስ ኣሎ...",
    title: "ሓድሽ ጨንፈር",
    saveLabel: "ጨንፈር ፍጠር",
    branchName: "ስም ጨንፈር",
    branchNamePlaceholder: "ኣብነት: ቀንዲ ግቢ",
    branchCode: "ኮድ ጨንፈር",
    branchCodePlaceholder: "ኣብነት: MC-001",
    address: "ኣድራሻ",
    addressPlaceholder: "ኣድራሻ ጨንፈር",
    phone: "ተሌፎን",
    principal: "ርእሰ መምህር",
    principalPlaceholder: "ስም ርእሰ መምህር",
    license: "ፍቓድ ጨንፈር",
    licenseKey: "መፍትሕ ፍቓድ ጨንፈር",
  },
}

export default function NewBranchPage() {
  const router = useRouter()
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const createBranch = useCreateBranch()
  const [form, setForm] = useState({ name: "", code: "", address: "", phone: "", principal: "", licenseKey: "" })
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)

  const update = (p: Partial<typeof form>) => setForm(prev => ({ ...prev, ...p }))

  const handleSubmit = async () => {
    setLoading(true)
    try {
      await createBranch.mutateAsync({
        name: form.name, code: form.code,
        address: form.address || null, phone: form.phone || null,
        principal: form.principal || null,
        license_key: form.licenseKey,
      } as any)
      setSuccess(true)
      toast({ title: t.createdToast })
      setTimeout(() => router.push("/admin/branches"), 1500)
    } catch (err: any) {
      toast({ title: err?.response?.data?.detail || t.failedToast, variant: "destructive" })
    } finally { setLoading(false) }
  }

  if (success) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Card className="w-full max-w-md text-center">
          <CardContent className="pt-8 pb-8">
            <CheckCircle2 className="mx-auto h-12 w-12 text-green-600 mb-4" />
            <h2 className="text-xl font-semibold">{t.branchCreated}</h2>
            <p className="text-sm text-muted-foreground mt-2">{t.redirecting}</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto">
      <GenericFormCard title={t.title} backHref="/admin/branches" onSubmit={handleSubmit} loading={loading} saveLabel={t.saveLabel}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label className="text-sm font-medium">{t.branchName}</label>
            <Input placeholder={t.branchNamePlaceholder} value={form.name} onChange={e => update({ name: e.target.value })} required />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">{t.branchCode}</label>
            <Input placeholder={t.branchCodePlaceholder} value={form.code} onChange={e => update({ code: e.target.value })} required />
          </div>
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium">{t.address}</label>
          <Input placeholder={t.addressPlaceholder} value={form.address} onChange={e => update({ address: e.target.value })} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label className="text-sm font-medium">{t.phone}</label>
            <Input type="tel" placeholder="+251..." value={form.phone} onChange={e => update({ phone: e.target.value })} />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">{t.principal}</label>
            <Input placeholder={t.principalPlaceholder} value={form.principal} onChange={e => update({ principal: e.target.value })} />
          </div>
        </div>
        <div className="border-t pt-4">
          <h3 className="flex items-center gap-2 text-base font-semibold mb-4"><Key className="h-4 w-4" /> {t.license}</h3>
          <div className="space-y-2">
            <label className="text-sm font-medium">{t.licenseKey}</label>
            <Input placeholder="ZNV-XXXX-XXXX-XXXX-XXXX" value={form.licenseKey} onChange={e => update({ licenseKey: e.target.value })} required className="font-mono tracking-widest" />
          </div>
        </div>
      </GenericFormCard>
    </div>
  )
}
