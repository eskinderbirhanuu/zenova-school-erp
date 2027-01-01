"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PageHeader } from "@/components/ui/page-header"
import { toast } from "@/hooks/use-toast"
import { Building2, Save, MapPin, Phone, Mail, Globe, Hash, Calendar, Loader2 } from "lucide-react"
import api from "@/services/api"
import { useMySchool } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"
import { ImageUpload } from "@/components/ui/image-upload"
import { fetchSchoolBranding } from "@/hooks/use-school-branding"

const COPY = {
  en: {
    saved: "School settings saved successfully",
    saveFailed: "Failed to save school settings",
    profile: "School Profile",
    profileDesc: "Manage your school's identity and contact information",
    saving: "Saving...",
    saveChanges: "Save Changes",
    schoolInfo: "School Information",
    schoolInfoDesc: "Basic information about the school",
    schoolName: "School Name",
    schoolCode: "School Code",
    foundedYear: "Founded Year",
    motto: "School Motto",
    contactLocation: "Contact and Location",
    contactDesc: "School address and contact details",
    address: "Address",
    phone: "Phone",
    email: "Email",
    website: "Website",
    regional: "Regional Settings",
    regionalDesc: "Timezone, language, and localization preferences",
    timezone: "Timezone",
    defaultLanguage: "Default Language",
    branding: "Branding & Social Media",
    brandingDesc: "Logo, website and social links shown on the login page and sidebar",
    logo: "School Logo",
    logoHint: "Upload the school logo",
    description: "Short description",
    telegram: "Telegram",
    instagram: "Instagram",
    facebook: "Facebook",
    tiktok: "TikTok",
    youtube: "YouTube",
  },
  am: {
    saved: "የትምህርት ቤቱ ቅንብሮች በተሳካ ሁኔታ ተቀምጠዋል",
    saveFailed: "የትምህርት ቤቱን ቅንብሮች ማስቀመጥ አልተሳካም",
    profile: "የትምህርት ቤት መገለጫ",
    profileDesc: "የትምህርት ቤትዎን ማንነትና የመገናኛ መረጃ ያስተዳድሩ",
    saving: "በማስቀመጥ ላይ...",
    saveChanges: "ለውጦችን አስቀምጥ",
    schoolInfo: "የትምህርት ቤት መረጃ",
    schoolInfoDesc: "ስለ ትምህርት ቤቱ መሠረታዊ መረጃ",
    schoolName: "የትምህርት ቤት ስም",
    schoolCode: "የትምህርት ቤት ኮድ",
    foundedYear: "የተመሠረተበት ዓመት",
    motto: "የትምህርት ቤት መሪ ቃል",
    contactLocation: "መገናኛና አድራሻ",
    contactDesc: "የትምህርት ቤቱ አድራሻና የመገናኛ ዝርዝሮች",
    address: "አድራሻ",
    phone: "ስልክ",
    email: "ኢሜይል",
    website: "ድረ-ገጽ",
    regional: "የክልል ቅንብሮች",
    regionalDesc: "የሰዓት ሰቅ፣ ቋንቋ እና የአካባቢ ምርጫዎች",
    timezone: "የሰዓት ሰቅ",
    defaultLanguage: "ነባሪ ቋንቋ",
    branding: "ብራንዲንግና ሶሻል ሚዲያ",
    brandingDesc: "በመግቢያ ገጽና በጎን አሞሌ የሚታዩ ሎጎ፣ ዌብሳይትና ሶሻል ሊንኮች",
    logo: "የትምህርት ቤት ሎጎ",
    logoHint: "የትምህርት ቤቱን ሎጎ ይስቀሉ",
    description: "አጭር መግለጫ",
    telegram: "ቴሌግራም",
    instagram: "ኢንስታግራም",
    facebook: "ፌስቡክ",
    tiktok: "ቲክቶክ",
    youtube: "ዩቲውብ",
  },
  om: {
    saved: "Qindaa'inni mana barumsaa milkaa'inaan olkaa'ameera",
    saveFailed: "Qindaa'ina mana barumsaa olkaa'uun hin milkoofne",
    profile: "Eenyummeessa Mana Barumsaa",
    profileDesc: "Eenyummeessa fi odeeffannoo quunnamtii mana barumsaa keessan bulchaa",
    saving: "Olkaa'aa jira...",
    saveChanges: "Jijjiirama Olkaa'i",
    schoolInfo: "Odeeffannoo Mana Barumsaa",
    schoolInfoDesc: "Odeeffannoo ijoo waa'ee mana barumsaa",
    schoolName: "Maqaa Mana Barumsaa",
    schoolCode: "Koodii Mana Barumsaa",
    foundedYear: "Waggaa Hundeeffame",
    motto: "Jecha Madaalawaa Mana Barumsaa",
    contactLocation: "Quunnamtii fi Teessoo",
    contactDesc: "Teessoo fi bal'ina quunnamtii mana barumsaa",
    address: "Teessoo",
    phone: "Bilbila",
    email: "Imeelii",
    website: "Weebsaayitii",
    regional: "Qindaa'ina Naannoo",
    regionalDesc: "Naannoo yeroo, afaan fi filannoo naannoo",
    timezone: "Naannoo Yeroo",
    defaultLanguage: "Afaan Durti",
    branding: "Branding fi Miidiyaa Hawaasaa",
    brandingDesc: "Logo, weebsaayitii fi liinkii hawaasummaa fuula seensaa fi cinaa irratti mul'atan",
    logo: "Logo Mana Barumsaa",
    logoHint: "Logo mana barumsaa olkaa'i",
    description: "Ibsa gabaabaa",
    telegram: "Telegram",
    instagram: "Instagram",
    facebook: "Facebook",
    tiktok: "TikTok",
    youtube: "YouTube",
  },
  ti: {
    saved: "ቅንብራት ቤት ትምህርቲ ብዓወት ተቐሚጡ",
    saveFailed: "ቅንብራት ቤት ትምህርቲ ምቕማጥ ኣይተኻእለን",
    profile: "መግለጺ ቤት ትምህርቲ",
    profileDesc: "ማንነትን ትሕዝቶ ርክብን ቤት ትምህርትኹም ኣማሓድሩ",
    saving: "ይቕመጥ ኣሎ...",
    saveChanges: "ለውጥታት ኣቐምጥ",
    schoolInfo: "መረዳእታ ቤት ትምህርቲ",
    schoolInfoDesc: "መሰረታዊ መረዳእታ ብዛዕባ ቤት ትምህርቲ",
    schoolName: "ስም ቤት ትምህርቲ",
    schoolCode: "ኮድ ቤት ትምህርቲ",
    foundedYear: "ዓመት መስረቲ",
    motto: "መሪሕ ቃል ቤት ትምህርቲ",
    contactLocation: "ርክብን ኣድራሻን",
    contactDesc: "ኣድራሻን ዝርዝር ርክብን ቤት ትምህርቲ",
    address: "ኣድራሻ",
    phone: "ስልኪ",
    email: "ኢመይል",
    website: "ወብሳይት",
    regional: "ቅንብራት ዞባዊ",
    regionalDesc: "ዞባ ሰዓት፣ ቋንቋን ምርጫታት ከባቢን",
    timezone: "ዞባ ሰዓት",
    defaultLanguage: "ነባሪ ቋንቋ",
    branding: "ብራንዲንግን ሶሻል ሚዲያን",
    brandingDesc: "ኣብ ገጽ መእተዊን ጎናዊ መስርዕን ዝረኣዩ ሎጎ፣ ወብሳይትን ሊንክ ሶሻልን",
    logo: "ሎጎ ቤት ትምህርቲ",
    logoHint: "ሎጎ ቤት ትምህርቲ ጸዓን",
    description: "ጸብጻብ ሓጺር",
    telegram: "ቴለግራም",
    instagram: "ኢንስታግራም",
    facebook: "ፌስቡክ",
    tiktok: "ቲክቶክ",
    youtube: "ዩቱብ",
  },
}

export default function AdminSchool() {
  const { data: schoolData, isLoading: loading } = useMySchool()
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    name: "",
    code: "",
    address: "",
    phone: "",
    email: "",
    website: "",
    founded: "",
    motto: "",
    timezone: "",
    language: "",
    logoUrl: "",
    description: "",
    telegram: "",
    instagram: "",
    facebook: "",
    tiktok: "",
    youtube: "",
  })

  useEffect(() => {
    if (schoolData) {
      const s = (schoolData as any)?.data || schoolData || {}
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setForm({
        name: s.name || "",
        code: s.code || "",
        address: s.address || "",
        phone: s.phone || "",
        email: s.email || "",
        website: s.website || "",
        founded: s.founded || s.founded_year?.toString() || "",
        motto: s.motto || "",
        timezone: s.timezone || "",
        language: s.language || "",
        logoUrl: s.logo_url || "",
        description: s.description || "",
        telegram: s.telegram_url || "",
        instagram: s.instagram_url || "",
        facebook: s.facebook_url || "",
        tiktok: s.tiktok_url || "",
        youtube: s.youtube_url || "",
      })
    }
  }, [schoolData])

  const update = (p: Partial<typeof form>) => setForm(prev => ({ ...prev, ...p }))

  const handleSave = async () => {
    setSaving(true)
    try {
      await api.patch("/schools/me", {
        name: form.name,
        address: form.address,
        phone: form.phone,
        email: form.email,
        website: form.website,
        logo_url: form.logoUrl,
        description: form.description,
        telegram_url: form.telegram,
        instagram_url: form.instagram,
        facebook_url: form.facebook,
        tiktok_url: form.tiktok,
        youtube_url: form.youtube,
      })
      await fetchSchoolBranding(true)
      toast({ title: t.saved })
    } catch (err: any) {
      toast({ title: t.saveFailed, description: err?.response?.data?.detail || err.message, variant: "destructive" })
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title={t.profile}
        description={t.profileDesc}
        actions={
          <Button onClick={handleSave} disabled={saving}>
            <Save className="h-4 w-4 mr-2" /> {saving ? t.saving : t.saveChanges}
          </Button>
        }
      />

      <Card shadow="default">
        <CardHeader className="flex flex-row items-start gap-4">
          <div className="rounded-lg bg-primary/10 p-2"><Building2 className="h-5 w-5 text-primary" /></div>
          <div className="flex-1">
            <CardTitle className="text-lg">{t.schoolInfo}</CardTitle>
            <CardDescription>{t.schoolInfoDesc}</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <label htmlFor="school-name" className="text-sm font-medium">{t.schoolName}</label>
              <Input id="school-name" value={form.name} onChange={e => update({ name: e.target.value })} />
            </div>
            <div className="space-y-2">
              <label htmlFor="school-code" className="text-sm font-medium flex items-center gap-2"><Hash className="h-3 w-3" /> {t.schoolCode}</label>
              <Input id="school-code" value={form.code} onChange={e => update({ code: e.target.value })} />
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <label htmlFor="school-founded" className="text-sm font-medium flex items-center gap-2"><Calendar className="h-3 w-3" /> {t.foundedYear}</label>
              <Input id="school-founded" value={form.founded} onChange={e => update({ founded: e.target.value })} />
            </div>
            <div className="space-y-2">
              <label htmlFor="school-motto" className="text-sm font-medium">{t.motto}</label>
              <Input id="school-motto" value={form.motto} onChange={e => update({ motto: e.target.value })} />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card shadow="default">
        <CardHeader className="flex flex-row items-start gap-4">
          <div className="rounded-lg bg-primary/10 p-2"><MapPin className="h-5 w-5 text-primary" /></div>
          <div className="flex-1">
            <CardTitle className="text-lg">{t.contactLocation}</CardTitle>
            <CardDescription>{t.contactDesc}</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="school-address" className="text-sm font-medium flex items-center gap-2"><MapPin className="h-3 w-3" /> {t.address}</label>
            <Input id="school-address" value={form.address} onChange={e => update({ address: e.target.value })} />
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <label htmlFor="school-phone" className="text-sm font-medium flex items-center gap-2"><Phone className="h-3 w-3" /> {t.phone}</label>
              <Input id="school-phone" value={form.phone} onChange={e => update({ phone: e.target.value })} />
            </div>
            <div className="space-y-2">
              <label htmlFor="school-email" className="text-sm font-medium flex items-center gap-2"><Mail className="h-3 w-3" /> {t.email}</label>
              <Input id="school-email" type="email" value={form.email} onChange={e => update({ email: e.target.value })} />
            </div>
            <div className="space-y-2">
              <label htmlFor="school-website" className="text-sm font-medium flex items-center gap-2"><Globe className="h-3 w-3" /> {t.website}</label>
              <Input id="school-website" value={form.website} onChange={e => update({ website: e.target.value })} />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card shadow="default">
        <CardHeader className="flex flex-row items-start gap-4">
          <div className="rounded-lg bg-primary/10 p-2"><Globe className="h-5 w-5 text-primary" /></div>
          <div className="flex-1">
            <CardTitle className="text-lg">{t.branding}</CardTitle>
            <CardDescription>{t.brandingDesc}</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <ImageUpload
            label={t.logo}
            hint={t.logoHint}
            variant="logo"
            value={form.logoUrl}
            onChange={(url) => update({ logoUrl: url })}
          />
          <div className="space-y-2">
            <label htmlFor="school-description" className="text-sm font-medium">{t.description}</label>
            <Input id="school-description" value={form.description} onChange={e => update({ description: e.target.value })} />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <label htmlFor="school-telegram" className="text-sm font-medium">{t.telegram}</label>
              <Input id="school-telegram" value={form.telegram} onChange={e => update({ telegram: e.target.value })} placeholder="https://t.me/..." />
            </div>
            <div className="space-y-2">
              <label htmlFor="school-instagram" className="text-sm font-medium">{t.instagram}</label>
              <Input id="school-instagram" value={form.instagram} onChange={e => update({ instagram: e.target.value })} placeholder="https://instagram.com/..." />
            </div>
            <div className="space-y-2">
              <label htmlFor="school-facebook" className="text-sm font-medium">{t.facebook}</label>
              <Input id="school-facebook" value={form.facebook} onChange={e => update({ facebook: e.target.value })} placeholder="https://facebook.com/..." />
            </div>
            <div className="space-y-2">
              <label htmlFor="school-tiktok" className="text-sm font-medium">{t.tiktok}</label>
              <Input id="school-tiktok" value={form.tiktok} onChange={e => update({ tiktok: e.target.value })} placeholder="https://tiktok.com/@..." />
            </div>
            <div className="space-y-2">
              <label htmlFor="school-youtube" className="text-sm font-medium">{t.youtube}</label>
              <Input id="school-youtube" value={form.youtube} onChange={e => update({ youtube: e.target.value })} placeholder="https://youtube.com/..." />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card shadow="default">
        <CardHeader className="flex flex-row items-start gap-4">
          <div className="rounded-lg bg-primary/10 p-2"><Globe className="h-5 w-5 text-primary" /></div>
          <div className="flex-1">
            <CardTitle className="text-lg">{t.regional}</CardTitle>
            <CardDescription>{t.regionalDesc}</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <label htmlFor="school-timezone" className="text-sm font-medium">{t.timezone}</label>
              <Input id="school-timezone" value={form.timezone} onChange={e => update({ timezone: e.target.value })} />
            </div>
            <div className="space-y-2">
              <label htmlFor="school-language" className="text-sm font-medium">{t.defaultLanguage}</label>
              <Input id="school-language" value={form.language} onChange={e => update({ language: e.target.value })} />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}