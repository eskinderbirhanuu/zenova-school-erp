"use client"

import { useEffect, useState } from "react"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useParentPortalProfile, useUpdateParentPortalProfile } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import {
  User,
  Mail,
  Phone,
  Loader2,
  Save,
  Users,
} from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    profileUpdated: "Profile updated",
    updateFailed: "Failed to update profile",
    title: "My Profile",
    loading: "Loading...",
    notLinked: "Your account is not linked to a parent profile. Please contact the school registrar.",
    loadFailed: "Could not load profile",
    cancel: "Cancel",
    editProfile: "Edit Profile",
    parentGuardian: "Parent / Guardian",
    personalInfo: "Personal Information",
    personalInfoDesc: "Your contact and personal details",
    firstName: "First Name",
    lastName: "Last Name",
    email: "Email",
    phone: "Phone",
    occupation: "Occupation",
    relationship: "Relationship",
    address: "Address",
    contactHint: "Contact the school office to change name, email or relationship.",
    saving: "Saving...",
    saveChanges: "Save Changes",
    notSet: "Not set",
  },
  am: {
    profileUpdated: "መገለጫ ተዘምኗል",
    updateFailed: "መገለጫ ማዘመን አልተሳካም",
    title: "የእኔ መገለጫ",
    loading: "በመጫን ላይ...",
    notLinked: "መለያዎ ከወላጅ መገለጫ ጋር አልተገናኘም። እባክዎ የትምህርት ቤቱን ሬጅስትራር ያግኙ።",
    loadFailed: "መገለጫ ማስጫን አልተቻለም",
    cancel: "ሰርዝ",
    editProfile: "መገለጫ አስተካክል",
    parentGuardian: "ወላጅ / አሳዳጊ",
    personalInfo: "የግል መረጃ",
    personalInfoDesc: "የእርስዎ የመገናኛና የግል ዝርዝሮች",
    firstName: "የመጀመሪያ ስም",
    lastName: "የአያት ስም",
    email: "ኢሜይል",
    phone: "ስልክ",
    occupation: "ሙያ",
    relationship: "ዝምድና",
    address: "አድራሻ",
    contactHint: "ስም፣ ኢሜይል ወይም ዝምድና ለመቀየር የትምህርት ቤቱን ቢሮ ያግኙ።",
    saving: "በማስቀመጥ ላይ...",
    saveChanges: "ለውጦችን አስቀምጥ",
    notSet: "አልተመዘገበም",
  },
  om: {
    profileUpdated: "Eenyummeessi haaromfameera",
    updateFailed: "Eenyummeessa haaromsuun hin milkoofne",
    title: "Eenyummeessa Koo",
    loading: "Fe'aa jira...",
    notLinked: "Herregni keessan eenyummeessa maatiitti hin hidhamne. Maaloo galmeessaa mana barumsaa quunnamaa.",
    loadFailed: "Eenyummeessa fe'uun hin danda'amne",
    cancel: "Haqi",
    editProfile: "Eenyummeessa Gulaali",
    parentGuardian: "Maatii / Eegduu",
    personalInfo: "Odeeffannoo Dhuunfaa",
    personalInfoDesc: "Bilbila fi odeeffannoo dhuunfaa keessan",
    firstName: "Maqaa Jalqabaa",
    lastName: "Maqaa Akaakayyuu",
    email: "Imeelii",
    phone: "Bilbila",
    occupation: "Ogummaa",
    relationship: "Hariiroo",
    address: "Teessoo",
    contactHint: "Maqaa, imeelii yookaan hariiroo jijjiiruuf waajjira mana barumsaa quunnamaa.",
    saving: "Olkaa'aa jira...",
    saveChanges: "Jijjiirama Olkaa'i",
    notSet: "Hin kaa'amne",
  },
  ti: {
    profileUpdated: "መግለጺ ተሓዲሱ",
    updateFailed: "መግለጺ ምሓድሳ ኣይተዓወተን",
    title: "መግለጺየ",
    loading: "ይጽዕን ኣሎ...",
    notLinked: "ኣካውንትኻ ምስ መግለጺ ወላዲ ኣይተራኸበን። በጃኻ ንምዝገባዊ ቤት ትምህርቲ ርኸብ።",
    loadFailed: "መግለጺ ምጽዓን ኣይተኻእለን",
    cancel: "ሰርዝ",
    editProfile: "መግለጺ ኣተዓራሪ",
    parentGuardian: "ወላዲ / ሓላፊ",
    personalInfo: "ብሕታዊ ሓበሬታ",
    personalInfoDesc: "ናይ ርክብን ብሕታዊን ዝርዝራትካ",
    firstName: "ቀዳማይ ስም",
    lastName: "ናይ ስድራቤት ስም",
    email: "ኢመይል",
    phone: "ስልኪ",
    occupation: "ሞያ",
    relationship: "ዝምድና",
    address: "ኣድራሻ",
    contactHint: "ስም፣ ኢመይል ወይ ዝምድና ንምቕያር ንቤት ትምህርቲ ርኸብ።",
    saving: "ይዕቀብ ኣሎ...",
    saveChanges: "ለውጢ ዓቅብ",
    notSet: "ኣይተቐምጠን",
  },
}

interface ParentProfile {
  id: string
  first_name: string
  last_name: string
  email: string
  phone?: string
  address?: string
  occupation?: string
  relationship?: string
}

export default function ParentProfile() {
  const { data, isLoading, error } = useParentPortalProfile()
  const updateProfile = useUpdateParentPortalProfile()
  const [profile, setProfile] = useState<ParentProfile | null>(null)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    address: "",
    occupation: "",
    relationship: "",
  })

  const loading = isLoading

  useEffect(() => {
    if (data && !profile) {
      const p = data as Record<string, string>
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setProfile(p as unknown as ParentProfile)
      setForm({
        first_name: p.first_name || "",
        last_name: p.last_name || "",
        email: p.email || "",
        phone: p.phone || "",
        address: p.address || "",
        occupation: p.occupation || "",
        relationship: p.relationship || "",
      })
    }
  }, [data, profile])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      await updateProfile.mutateAsync({
        phone: form.phone,
        address: form.address,
        occupation: form.occupation,
      })
      toast({ title: t.profileUpdated })
      setEditing(false)
    } catch {
      toast({ title: t.updateFailed, variant: "destructive" })
    }
    setSaving(false)
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          <span className="ml-2 text-muted-foreground">{t.loading}</span>
        </div>
      </div>
    )
  }

  if (!profile) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <Card>
          <CardContent className="flex flex-col items-center py-12">
            <User className="h-10 w-10 text-muted-foreground mb-3" />
            <p className="text-muted-foreground">
              {error
                ? t.notLinked
                : t.loadFailed}
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <Button variant={editing ? "outline" : "default"} onClick={() => setEditing(!editing)}>
          {editing ? t.cancel : t.editProfile}
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="md:col-span-1">
          <CardContent className="flex flex-col items-center pt-6">
            <div className="flex h-24 w-24 items-center justify-center rounded-full bg-primary/10 mb-4">
              <User className="h-12 w-12 text-primary" />
            </div>
            <h2 className="text-xl font-bold">
              {profile.first_name} {profile.last_name}
            </h2>
            <p className="text-sm text-muted-foreground">{t.parentGuardian}</p>
            <div className="mt-4 w-full space-y-2 text-sm">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-muted-foreground" />
                <span>{profile.email}</span>
              </div>
              {profile.phone && (
                <div className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-muted-foreground" />
                  <span>{profile.phone}</span>
                </div>
              )}
              {profile.relationship && (
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-muted-foreground" />
                  <span>{profile.relationship}</span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="md:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-5 w-5" />
                {t.personalInfo}
              </CardTitle>
              <CardDescription>{t.personalInfoDesc}</CardDescription>
            </CardHeader>
            <CardContent>
              {editing ? (
                <form onSubmit={handleSave} className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-sm font-medium" htmlFor="parent-profile-first-name">{t.firstName}</label>
                      <Input id="parent-profile-first-name"
                        value={form.first_name}
                        onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                        disabled
                        required
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-sm font-medium" htmlFor="parent-profile-last-name">{t.lastName}</label>
                      <Input id="parent-profile-last-name"
                        value={form.last_name}
                        onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                        disabled
                        required
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-sm font-medium" htmlFor="parent-profile-email">{t.email}</label>
                      <Input id="parent-profile-email"
                        type="email"
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        disabled
                        required
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-sm font-medium" htmlFor="parent-profile-phone">{t.phone}</label>
                      <Input id="parent-profile-phone"
                        value={form.phone}
                        onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-sm font-medium" htmlFor="parent-profile-occupation">{t.occupation}</label>
                      <Input id="parent-profile-occupation"
                        value={form.occupation}
                        onChange={(e) => setForm({ ...form, occupation: e.target.value })}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-sm font-medium" htmlFor="parent-profile-relationship">{t.relationship}</label>
                      <Input id="parent-profile-relationship"
                        value={form.relationship}
                        onChange={(e) => setForm({ ...form, relationship: e.target.value })}
                        disabled
                      />
                      <p className="text-xs text-muted-foreground">{t.contactHint}</p>
                    </div>
                    <div className="flex flex-col gap-1.5 md:col-span-2">
                      <label className="text-sm font-medium" htmlFor="parent-profile-address">{t.address}</label>
                      <Input id="parent-profile-address"
                        value={form.address}
                        onChange={(e) => setForm({ ...form, address: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <Button type="submit" disabled={saving}>
                      <Save className="mr-2 h-4 w-4" />
                      {saving ? t.saving : t.saveChanges}
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 text-sm">
                  <div>
                    <span className="text-muted-foreground">{t.firstName}</span>
                    <p className="font-medium">{profile.first_name}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">{t.lastName}</span>
                    <p className="font-medium">{profile.last_name}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">{t.email}</span>
                    <p className="font-medium">{profile.email}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">{t.phone}</span>
                    <p className="font-medium">{profile.phone || t.notSet}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">{t.occupation}</span>
                    <p className="font-medium">{profile.occupation || t.notSet}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">{t.relationship}</span>
                    <p className="font-medium">{profile.relationship || t.notSet}</p>
                  </div>
                  <div className="md:col-span-2">
                    <span className="text-muted-foreground">{t.address}</span>
                    <p className="font-medium">{profile.address || t.notSet}</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
