"use client"

import { useState, useRef, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { PageHeader } from "@/components/ui/page-header"
import { toast } from "@/hooks/use-toast"
import { useCardDesign, useSaveCardDesign } from "@/hooks/queries"
import { nfcV2Service } from "@/services/api"
import { CreditCard, Download, Save, Upload, Loader2 } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Card Designer",
    description: "Design your NFC ID card front & back with ZENOVA branding",
    saveDesign: "Save Design", downloadPdf: "Download PDF",
    cardPreview: "Card Preview", frontSide: "Front side", backSide: "Back side", chip: "chip",
    front: "Front", back: "Back",
    noSchoolId: "No school ID", noSchoolIdDesc: "Set school ID in localStorage: zenova_school_id",
    saved: "Card design saved!", saveFailed: "Failed to save design",
    pdfDownloaded: "PDF downloaded", pdfFailed: "Failed to generate PDF",
    pdfFailedDesc: "Ensure the reference ID exists in the system",
    section: "Section", poweredBy: "Powered By ZENOVA", qrCode: "QR Code", nfcTech: "NFC Technology",
    properties: "Properties", cardType: "Card Type",
    student: "Student", staff: "Staff", parent: "Parent", employee: "Corporate Employee",
    chipTier: "NFC Chip Tier",
    standard: "Standard (MIFARE Classic 1K) — $0.50", premium: "Premium (MIFARE DESFire EV2) — $2.50",
    schoolLogo: "School Logo", uploadLogo: "Upload Logo", altSchool: "School",
    fullName: "Full Name", idLabel: "ID / Student ID", grade: "Grade",
    schoolName: "School Name", emergencyPhone: "Emergency Phone", address: "Address", website: "Website",
    schoolIdForSave: "School ID (for save)", schoolIdPlaceholder: "Enter school UUID",
  },
  am: {
    title: "የካርድ ንድፍ አዘጋጅ",
    description: "የNFC መታወቂያ ካርድዎን ፊትና ጀርባ በZENOVA አርማ ያዘጋጁ",
    saveDesign: "ንድፍ አስቀምጥ", downloadPdf: "PDF አውርድ",
    cardPreview: "የካርድ ቅድመ እይታ", frontSide: "የፊት ጎን", backSide: "የጀርባ ጎን", chip: "ቺፕ",
    front: "ፊት", back: "ጀርባ",
    noSchoolId: "ምንም የትምህርት ቤት መለያ የለም", noSchoolIdDesc: "በlocalStorage ውስጥ የትምህርት ቤት መለያ ያዘጋጁ፦ zenova_school_id",
    saved: "የካርድ ንድፍ ተቀምጧል!", saveFailed: "ንድፉን ማስቀመጥ አልተሳካም",
    pdfDownloaded: "PDF ተወርዷል", pdfFailed: "PDF ማውጣት አልተሳካም",
    pdfFailedDesc: "የማጠቃለያ መለያው በስርዓቱ ውስጥ መኖሩን ያረጋግጡ",
    section: "ምድብ", poweredBy: "በZENOVA የተደገፈ", qrCode: "QR ኮድ", nfcTech: "የNFC ቴክኖሎጂ",
    properties: "ባህሪያት", cardType: "የካርድ ዓይነት",
    student: "ተማሪ", staff: "ሠራተኛ", parent: "ወላጅ", employee: "የኩባንያ ሠራተኛ",
    chipTier: "የNFC ቺፕ ደረጃ",
    standard: "መደበኛ (MIFARE Classic 1K) — $0.50", premium: "ፕሪሚየም (MIFARE DESFire EV2) — $2.50",
    schoolLogo: "የትምህርት ቤት አርማ", uploadLogo: "አርማ ስቀል", altSchool: "ትምህርት ቤት",
    fullName: "ሙሉ ስም", idLabel: "መለያ / የተማሪ መለያ", grade: "ክፍል",
    schoolName: "የትምህርት ቤት ስም", emergencyPhone: "የአደጋ ጊዜ ስልክ", address: "አድራሻ", website: "ድረ-ገጽ",
    schoolIdForSave: "የትምህርት ቤት መለያ (ለማስቀመጥ)", schoolIdPlaceholder: "የትምህርት ቤት UUID ያስገቡ",
  },
  om: {
    title: "Dizayinii Kaardii",
    description: "Kaardii eenyummaa NFC keessan fuulaa fi duubaan mallattoo ZENOVA tiin dizaayinii godhaa",
    saveDesign: "Dizayinii Olkaa'i", downloadPdf: "PDF Buufadhu",
    cardPreview: "Dursee Ilaaluu Kaardii", frontSide: "Fuula duraa", backSide: "Fuula duubaa", chip: "chip",
    front: "Fuuldura", back: "Duubaan",
    noSchoolId: "Eenyummanni mana barumsaa hin jiru", noSchoolIdDesc: "Eenyummaa mana barumsaa localStorage keessatti qopheessaa: zenova_school_id",
    saved: "Dizayiniin kaardii olkaa'ameera!", saveFailed: "Dizayinii olkaa'uu hin dandeenye",
    pdfDownloaded: "PDF buufatameera", pdfFailed: "PDF uumuu hin dandeenye",
    pdfFailedDesc: "Eenyummaan wabii sistamii keessatti akka jiru mirkaneessaa",
    section: "Ramaddii", poweredBy: "ZENOVA'n deeggarame", qrCode: "Koodii QR", nfcTech: "Teeknooloojii NFC",
    properties: "Amaloota", cardType: "Gosa Kaardii",
    student: "Barataa", staff: "Hojjetaa", parent: "Maatii", employee: "Hojjetaa Daldalaa",
    chipTier: "Sadarkaa Chip NFC",
    standard: "Idilee (MIFARE Classic 1K) — $0.50", premium: "Piriimiyeem (MIFARE DESFire EV2) — $2.50",
    schoolLogo: "Mallattoo Mana Barumsaa", uploadLogo: "Mallattoo Fe'i", altSchool: "Mana Barumsaa",
    fullName: "Maqaa Guutuu", idLabel: "Eenyummaa / Eenyummaa Barataa", grade: "Kutaa",
    schoolName: "Maqaa Mana Barumsaa", emergencyPhone: "Bilbila Balaa", address: "Teessoo", website: "Marsariitii",
    schoolIdForSave: "Eenyummaa Mana Barumsaa (olkaa'uuf)", schoolIdPlaceholder: "UUID mana barumsaa galchaa",
  },
  ti: {
    title: "ንድፊ ካርድ",
    description: "ቅድሚትን ድሕሪትን ናይ ካርድ መለለዪ NFC ብኣርማ ZENOVA ኣዘጋጅ",
    saveDesign: "ንድፊ ኣቐምጥ", downloadPdf: "PDF ኣውርድ",
    cardPreview: "ቅድመ ርእይቶ ካርድ", frontSide: "ጎን ቅድሚት", backSide: "ጎን ድሕሪት", chip: "ቺፕ",
    front: "ቅድሚት", back: "ድሕሪት",
    noSchoolId: "መለለዪ ቤት ትምህርቲ የለን", noSchoolIdDesc: "መለለዪ ቤት ትምህርቲ ኣብ localStorage ኣቐምጥ፦ zenova_school_id",
    saved: "ንድፊ ካርድ ተቐሚጡ!", saveFailed: "ንድፊ ምቕማጥ ኣይሰለጠን",
    pdfDownloaded: "PDF ተወሪዱ", pdfFailed: "PDF ምፍጣር ኣይሰለጠን",
    pdfFailedDesc: "መለለዪ ID ኣብ ስርዓት ከም ዘሎ ኣረጋግጽ",
    section: "ክፍሊ", poweredBy: "ብZENOVA ዝተደገፈ", qrCode: "ኮድ QR", nfcTech: "ቴክኖሎጂ NFC",
    properties: "ባህርያት", cardType: "ዓይነት ካርድ",
    student: "ተማሃሪ", staff: "ሰራሕተኛ", parent: "ወላዲ", employee: "ሰራሕተኛ ድርጅት",
    chipTier: "ደረጃ ቺፕ NFC",
    standard: "መደበኛ (MIFARE Classic 1K) — $0.50", premium: "ፕሪሚየም (MIFARE DESFire EV2) — $2.50",
    schoolLogo: "ኣርማ ቤት ትምህርቲ", uploadLogo: "ኣርማ ስቀል", altSchool: "ቤት ትምህርቲ",
    fullName: "ምሉእ ስም", idLabel: "መለለዪ / መለለዪ ተማሃሪ", grade: "ደረጃ",
    schoolName: "ስም ቤት ትምህርቲ", emergencyPhone: "ተልፎን ህጹጽ", address: "ኣድራሻ", website: "መርበብ",
    schoolIdForSave: "መለለዪ ቤት ትምህርቲ (ንምቕማጥ)", schoolIdPlaceholder: "UUID ቤት ትምህርቲ ኣእቱ",
  },
}

export default function CardDesignPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [side, setSide] = useState<"front" | "back">("front")
  const [cardType, setCardType] = useState("student")
  const [cardTier, setCardTier] = useState<"standard" | "premium">("standard")
  const [schoolLogo, setSchoolLogo] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const [schoolId, setSchoolId] = useState<string>("")
  const [form, setForm] = useState({
    full_name: "Abebe Kebede",
    student_id: "STU-001",
    grade: "Grade 10",
    section: "A",
    school_name: "ZENOVA International School",
    address: "Addis Ababa, Ethiopia",
    website: "www.zenova.edu.et",
    emergency: "+251-911-000000",
  })
  const fileInputRef = useRef<HTMLInputElement>(null)
  const saveDesignMutation = useSaveCardDesign()
  const { data: cardDesignData } = useCardDesign(schoolId)

  useEffect(() => {
    const stored = localStorage.getItem("zenova_school_id")
    if (stored) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSchoolId(stored)
    } else {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (cardDesignData) {
      const data = cardDesignData as any
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (data.logo_url) setSchoolLogo(data.logo_url)
      if (data.design_json) {
        try {
          const saved = JSON.parse(data.design_json)
          setForm(prev => ({ ...prev, ...saved }))
          if (saved.cardTier) setCardTier(saved.cardTier)
        } catch { /* ignore */ }
      }
      setLoading(false)
    }
  }, [cardDesignData])

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => setSchoolLogo(ev.target?.result as string)
    reader.readAsDataURL(file)
  }

  const handleChange = (f: string, v: string) => setForm(prev => ({ ...prev, [f]: v }))

  const saveDesign = async () => {
    if (!schoolId) {
      toast({ title: t.noSchoolId, description: t.noSchoolIdDesc, variant: "destructive" })
      return
    }
    setSaving(true)
    try {
      const designJson = JSON.stringify({ ...form, cardTier })
      await saveDesignMutation.mutateAsync({
        schoolId,
        data: { logo_url: schoolLogo, design_json: designJson } as any,
      })
      toast({ title: t.saved })
    } catch {
      toast({ title: t.saveFailed, variant: "destructive" })
    }
    setSaving(false)
  }

  const downloadPdf = async () => {
    try {
      const refId = form.student_id || "STU-001"
      const res = await nfcV2Service.downloadCardPdf(cardType, refId)
      const url = URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }))
      const a = document.createElement("a")
      a.href = url
      a.download = `${cardType}_${refId}.pdf`
      a.click()
      URL.revokeObjectURL(url)
      toast({ title: t.pdfDownloaded })
    } catch {
      toast({ title: t.pdfFailed, description: t.pdfFailedDesc, variant: "destructive" })
    }
  }

  const tierLabel = cardTier === "premium" ? "DESFire EV2" : "MIFARE Classic 1K"
  const tierColor = cardTier === "premium"
    ? "from-slate-800 to-slate-900 text-white border-slate-700"
    : "from-blue-50 to-white text-slate-900 border-blue-200"

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.title}
        description={t.description}
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={saveDesign} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
              {t.saveDesign}
            </Button>
            <Button variant="outline" onClick={downloadPdf}>
              <Download className="h-4 w-4 mr-2" /> {t.downloadPdf}
            </Button>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <CreditCard className="h-5 w-5" /> {t.cardPreview}
              </CardTitle>
              <CardDescription>{side === "front" ? t.frontSide : t.backSide} — {tierLabel} {t.chip}</CardDescription>
            </div>
            <div className="flex gap-1">
              <Button
                variant={side === "front" ? "default" : "outline"} size="sm"
                onClick={() => setSide("front")}
              >{t.front}</Button>
              <Button
                variant={side === "back" ? "default" : "outline"} size="sm"
                onClick={() => setSide("back")}
              >{t.back}</Button>
            </div>
          </CardHeader>
          <CardContent className="flex justify-center py-6">
            <div className={`relative w-[380px] h-[240px] rounded-xl border-2 bg-gradient-to-br ${tierColor} shadow-lg overflow-hidden`}>
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none">
                <span className="text-5xl font-black text-black/5 tracking-[0.2em] -rotate-12">ZENOVA</span>
              </div>

              {side === "front" ? (
                <div className="relative z-10 p-5 h-full flex flex-col">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="h-8 w-8 rounded-full bg-primary/20 flex items-center justify-center text-xs font-bold text-primary">
                        {schoolLogo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={schoolLogo} alt={t.altSchool} className="h-8 w-8 rounded-full object-cover" />
                        ) : "S"}
                      </div>
                      <span className="text-xs font-semibold opacity-80">{form.school_name}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      {cardTier === "premium" ? (
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 border border-amber-400/40 px-1.5 py-0.5 rounded">DESFire</span>
                      ) : (
                        <span className="text-[10px] font-bold uppercase tracking-wider text-blue-300 border border-blue-400/40 px-1.5 py-0.5 rounded">MIFARE</span>
                      )}
                    </div>
                  </div>
                  <div className="flex-1" />
                  <div className="space-y-0.5">
                    <p className="text-lg font-bold">{form.full_name}</p>
                    <p className="text-xs opacity-75">{form.student_id}</p>
                    <div className="flex gap-4 text-[11px] opacity-70 mt-1">
                      <span>{form.grade}</span>
                      <span>{t.section} {form.section}</span>
                    </div>
                  </div>
                  <div className="mt-auto pt-2 border-t border-white/10 flex items-center justify-between text-[9px] opacity-50">
                    <span>{t.poweredBy}</span>
                    <span className="font-mono">{tierLabel}</span>
                  </div>
                </div>
              ) : (
                <div className="relative z-10 p-5 h-full flex flex-col justify-between">
                  <div className="flex items-center justify-center flex-1">
                    <div className="h-24 w-24 border-2 border-dashed border-current/20 rounded flex items-center justify-center text-[10px] opacity-40">{t.qrCode}</div>
                  </div>
                  <div className="space-y-1 text-[10px] opacity-60 text-center">
                    <p>{form.emergency}</p>
                    <p>{form.address}</p>
                    <p className="font-mono text-[8px]">{form.website}</p>
                    <div className="pt-1 border-t border-white/10 flex items-center justify-center gap-1 text-[8px]">
                      <span className="font-semibold tracking-wider">ZENOVA</span>
                      <span>{t.nfcTech}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t.properties}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>{t.cardType}</Label>
              <Select value={cardType} onValueChange={setCardType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="student">{t.student}</SelectItem>
                  <SelectItem value="staff">{t.staff}</SelectItem>
                  <SelectItem value="parent">{t.parent}</SelectItem>
                  <SelectItem value="employee">{t.employee}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>{t.chipTier}</Label>
              <Select value={cardTier} onValueChange={(v) => setCardTier(v as "standard" | "premium")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="standard">{t.standard}</SelectItem>
                  <SelectItem value="premium">{t.premium}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>{t.schoolLogo}</Label>
              <div className="flex gap-2">
                <Input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
                <Button variant="outline" className="w-full" onClick={() => fileInputRef.current?.click()}>
                  <Upload className="h-4 w-4 mr-2" /> {t.uploadLogo}
                </Button>
                {schoolLogo && (
                  <Button variant="ghost" size="icon" onClick={() => setSchoolLogo(null)}>×</Button>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>{t.fullName}</Label>
              <Input value={form.full_name} onChange={e => handleChange("full_name", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>{t.idLabel}</Label>
              <Input value={form.student_id} onChange={e => handleChange("student_id", e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label>{t.grade}</Label>
                <Input value={form.grade} onChange={e => handleChange("grade", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>{t.section}</Label>
                <Input value={form.section} onChange={e => handleChange("section", e.target.value)} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>{t.schoolName}</Label>
              <Input value={form.school_name} onChange={e => handleChange("school_name", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>{t.emergencyPhone}</Label>
              <Input value={form.emergency} onChange={e => handleChange("emergency", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>{t.address}</Label>
              <Input value={form.address} onChange={e => handleChange("address", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>{t.website}</Label>
              <Input value={form.website} onChange={e => handleChange("website", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>{t.schoolIdForSave}</Label>
              <Input value={schoolId} onChange={e => {
                setSchoolId(e.target.value)
                localStorage.setItem("zenova_school_id", e.target.value)
              }} placeholder={t.schoolIdPlaceholder} />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
