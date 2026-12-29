"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useMyProfile, useMe } from "@/hooks/queries"
import { teacherService } from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { User, Mail, Phone, Building2, BookOpen, Calendar, Loader2, Save } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "My Profile",
    couldNotLoad: "Could not load profile",
    cancel: "Cancel",
    editProfile: "Edit Profile",
    teacher: "Teacher",
    joined: "Joined",
    professionalInfo: "Professional Info",
    professionalSub: "Your teaching and departmental details",
    firstName: "First Name",
    lastName: "Last Name",
    email: "Email",
    phone: "Phone",
    department: "Department",
    specialization: "Specialization",
    qualifications: "Qualifications",
    address: "Address",
    saving: "Saving...",
    saveChanges: "Save Changes",
    notSet: "Not set",
    teaching: "Teaching",
    teachingSub: "Subjects and classes assigned",
    teachingHintPrefix: "View your assigned subjects and classes in the",
    timetable: "Timetable",
    teachingHintSuffix: "section.",
    profileUpdated: "Profile updated",
    profileUpdateFailed: "Failed to update profile",
  },
  am: {
    heading: "የእኔ መገለጫ",
    couldNotLoad: "መገለጫውን መጫን አልተቻለም",
    cancel: "ሰርዝ",
    editProfile: "መገለጫ አስተካክል",
    teacher: "መምህር",
    joined: "የተቀላቀሉት",
    professionalInfo: "የሙያ መረጃ",
    professionalSub: "የማስተማርና የሥራ ክፍል ዝርዝር መረጃዎ",
    firstName: "የመጀመሪያ ስም",
    lastName: "የአያት ስም",
    email: "ኢሜይል",
    phone: "ስልክ",
    department: "የሥራ ክፍል",
    specialization: "ስፔሻላይዜሽን",
    qualifications: "ብቃቶች",
    address: "አድራሻ",
    saving: "በማስቀመጥ ላይ...",
    saveChanges: "ለውጦችን አስቀምጥ",
    notSet: "አልተዘጋጀም",
    teaching: "ማስተማር",
    teachingSub: "የተመደቡ ትምህርት አይነቶችና ክፍሎች",
    teachingHintPrefix: "ለእርስዎ የተመደቡትን ትምህርት አይነቶችና ክፍሎች በ",
    timetable: "የጊዜ ሰሌዳ",
    teachingHintSuffix: " ክፍል ውስጥ ይመልከቱ።",
    profileUpdated: "መገለጫው ተሻሽሏል",
    profileUpdateFailed: "መገለጫውን ማሻሻል አልተሳካም",
  },
  om: {
    heading: "Eenyummeessa Koo",
    couldNotLoad: "Eenyummeessa fe'uu hin dandeenye",
    cancel: "Haqi",
    editProfile: "Eenyummeessa Gulaali",
    teacher: "Barsiisaa",
    joined: "Seene",
    professionalInfo: "Odeeffannoo Ogummaa",
    professionalSub: "Bal'ina barnootaa fi kutaa hojii kee",
    firstName: "Maqaa Jalqabaa",
    lastName: "Maqaa Akaakayyuu",
    email: "Imeelii",
    phone: "Bilbila",
    department: "Kutaa Hojii",
    specialization: "Ogummaa Addaa",
    qualifications: "Gahumsa",
    address: "Teessoo",
    saving: "Olkaa'aa jira...",
    saveChanges: "Jijjiirama Olkaa'i",
    notSet: "Hin qindaa'amne",
    teaching: "Barsiisuu",
    teachingSub: "Barnoota fi kutaa ramadaman",
    teachingHintPrefix: "Barnoota fi kutaa siif ramadaman",
    timetable: "Sagantaa Yeroo",
    teachingHintSuffix: " keessatti ilaali.",
    profileUpdated: "Eenyummeessaan haaromfameera",
    profileUpdateFailed: "Eenyummeessa haaromsuun hin milkoofne",
  },
  ti: {
    heading: "መግለጺየ",
    couldNotLoad: "መግለጺ ምጽዓን ኣይተኻእለን",
    cancel: "ሰርዝ",
    editProfile: "መግለጺ ኣስተኻኽል",
    teacher: "መምህር",
    joined: "ዝተቀላቀለሉ",
    professionalInfo: "ሓበሬታ ሞያ",
    professionalSub: "ዝርዝር ሓበሬታ ምህሮን ክፍሊ ስራሕን",
    firstName: "ቀዳማይ ስም",
    lastName: "ናይ ኣቦ ስም",
    email: "ኢመይል",
    phone: "ስልኪ",
    department: "ክፍሊ ስራሕ",
    specialization: "ፍሉይ ሞያ",
    qualifications: "ብቕዓት",
    address: "ኣድራሻ",
    saving: "ይዕቅብ ኣሎ...",
    saveChanges: "ለውጥታት ዓቅብ",
    notSet: "ኣይተዘርገሐን",
    teaching: "ምህሮ",
    teachingSub: "ዝተመደቡ ትምህርትታትን ክፍልታትን",
    teachingHintPrefix: "እቶም ዝተመደቡልካ ትምህርትታትን ክፍልታትን ኣብ",
    timetable: "ሰዓት መደብ",
    teachingHintSuffix: " ክፍሊ ርአ።",
    profileUpdated: "መግለጺ ተሓዲሱ",
    profileUpdateFailed: "መግለጺ ምሓድስ ኣይተኻእለን",
  },
}

interface TeacherProfile {
  id: string
  first_name: string
  last_name: string
  email: string
  phone?: string
  employee_id?: string
  department?: string
  specialization?: string
  qualifications?: string
  join_date?: string
  address?: string
}

export default function TeacherProfile() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [profile, setProfile] = useState<TeacherProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    department: "",
    specialization: "",
    qualifications: "",
    address: "",
  })
  const { data: meData } = useMe()
  const { data: tp } = useMyProfile()

  useEffect(() => {
    if (!meData || !tp) return
    const me = meData
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setProfile({
      id: tp.id || (me as any).id,
      first_name: (me as any).full_name?.split(" ")[0] || "",
      last_name: (me as any).full_name?.split(" ").slice(1).join(" ") || "",
      email: (me as any).email,
      phone: (me as any).phone || "",
      employee_id: (tp as any).teacher_id || (me as any).employee_id || (me as any).id,
      department: (me as any).department || "",
      specialization: (me as any).specialization || "",
      qualifications: (me as any).qualifications || "",
      join_date: (me as any).created_at,
      address: (me as any).address || "",
    })
    setForm({
      first_name: (me as any).full_name?.split(" ")[0] || "",
      last_name: (me as any).full_name?.split(" ").slice(1).join(" ") || "",
      email: (me as any).email,
      phone: (me as any).phone || "",
      department: (me as any).department || "",
      specialization: (me as any).specialization || "",
      qualifications: (me as any).qualifications || "",
      address: (me as any).address || "",
    })
    setLoading(false)
  }, [meData, tp])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      await teacherService.updateMe({
        full_name: `${form.first_name} ${form.last_name}`,
        email: form.email,
        phone: form.phone,
        department: form.department,
        qualification: form.qualifications,
      } as any)
      toast({ title: t.profileUpdated })
      setEditing(false)
    } catch {
      toast({ title: t.profileUpdateFailed, variant: "destructive" })
    }
    setSaving(false)
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold">{t.heading}</h1>
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </div>
    )
  }

  if (!profile) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold">{t.heading}</h1>
        <Card>
          <CardContent className="flex flex-col items-center py-12">
            <User className="h-10 w-10 text-muted-foreground mb-3" />
            <p className="text-muted-foreground">{t.couldNotLoad}</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">{t.heading}</h1>
        <Button
          variant={editing ? "outline" : "default"}
          onClick={() => setEditing(!editing)}
        >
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
            <p className="text-sm text-muted-foreground">
              {profile.employee_id ? `ID: ${profile.employee_id}` : t.teacher}
            </p>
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
              {profile.join_date && (
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span>{t.joined} {new Date(profile.join_date).toLocaleDateString()}</span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="md:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="h-5 w-5" />
                {t.professionalInfo}
              </CardTitle>
              <CardDescription>{t.professionalSub}</CardDescription>
            </CardHeader>
            <CardContent>
              {editing ? (
                <form onSubmit={handleSave} className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-sm font-medium" htmlFor="teacher-profile-first-name">{t.firstName}</label>
                      <Input id="teacher-profile-first-name"
                        value={form.first_name}
                        onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                        required
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-sm font-medium" htmlFor="teacher-profile-last-name">{t.lastName}</label>
                      <Input id="teacher-profile-last-name"
                        value={form.last_name}
                        onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                        required
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-sm font-medium" htmlFor="teacher-profile-email">{t.email}</label>
                      <Input id="teacher-profile-email"
                        type="email"
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        required
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-sm font-medium" htmlFor="teacher-profile-phone">{t.phone}</label>
                      <Input id="teacher-profile-phone"
                        value={form.phone}
                        onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-sm font-medium" htmlFor="teacher-profile-department">{t.department}</label>
                      <Input id="teacher-profile-department"
                        value={form.department}
                        onChange={(e) => setForm({ ...form, department: e.target.value })}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-sm font-medium" htmlFor="teacher-profile-specialization">{t.specialization}</label>
                      <Input id="teacher-profile-specialization"
                        value={form.specialization}
                        onChange={(e) => setForm({ ...form, specialization: e.target.value })}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5 md:col-span-2">
                      <label className="text-sm font-medium" htmlFor="teacher-profile-qualifications">{t.qualifications}</label>
                      <Input id="teacher-profile-qualifications"
                        value={form.qualifications}
                        onChange={(e) => setForm({ ...form, qualifications: e.target.value })}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5 md:col-span-2">
                      <label className="text-sm font-medium" htmlFor="teacher-profile-address">{t.address}</label>
                      <Input id="teacher-profile-address"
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
                    <span className="text-muted-foreground">{t.department}</span>
                    <p className="font-medium">{profile.department || t.notSet}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">{t.specialization}</span>
                    <p className="font-medium">{profile.specialization || t.notSet}</p>
                  </div>
                  <div className="md:col-span-2">
                    <span className="text-muted-foreground">{t.qualifications}</span>
                    <p className="font-medium">{profile.qualifications || t.notSet}</p>
                  </div>
                  <div className="md:col-span-2">
                    <span className="text-muted-foreground">{t.address}</span>
                    <p className="font-medium">{profile.address || t.notSet}</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BookOpen className="h-5 w-5" />
                {t.teaching}
              </CardTitle>
              <CardDescription>{t.teachingSub}</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                {t.teachingHintPrefix}{" "}
                <a href="/teacher/timetable" className="text-primary underline underline-offset-4">
                  {t.timetable}
                </a>{" "}
                {t.teachingHintSuffix}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
