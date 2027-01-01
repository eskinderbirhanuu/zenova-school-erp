"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ImageUpload } from "@/components/ui/image-upload"
import { studentService, parentService } from "@/services/api"
import { useClasses, useSections } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import { ArrowLeft, Save, Search, Plus, Trash2, UserCheck, User, GraduationCap, Heart, IdCard, Users } from "lucide-react"
import Link from "next/link"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "Register Student",
    subheading: "Photo and parent link are mandatory. Parents are created/linked before the student is saved.",
    personal: "Student Identity",
    academic: "Academic Information",
    health: "Health Information",
    parentSection: "Parent / Guardian Link (mandatory)",
    firstName: "First Name", middleName: "Middle Name", lastName: "Last Name", gender: "Gender",
    male: "Male", female: "Female", dob: "Date of Birth", nationality: "Nationality",
    bloodGroup: "Blood Group", emergency: "Emergency Contact", address: "Address",
    grade: "Grade / Class", section: "Section", stream: "Stream",
    natural: "Natural Science", social: "Social Science", language: "Language", vocational: "Vocational",
    medicalNotes: "Medical Notes", medicalHint: "Allergies, chronic conditions, medications, etc.",
    addressHint: "Full address", emergencyHint: "+251 9xx xxx xxx", nationalityHint: "Ethiopian",
    studentPhoto: "Student Photo", photoRequired: "A photo is mandatory",
    nationalId: "National ID Number", nationalIdHint: "Enter the number if the student has a national ID",
    nationalIdPhoto: "National ID Photo", nationalIdPhotoHint: "Required when a national ID number is entered",
    idPhotoRequired: "Upload the national ID photo",
    existingParent: "Registered Parent", newParent: "New Parent",
    searchParents: "Search by name or phone number, then link the parent",
    searchHint: "Search parent by name or phone...", searching: "Searching...",
    noParentsFound: "No parent found. Create a new parent instead.",
    link: "Link", linked: "Linked",
    parentPhoto: "Parent Photo", parentName: "Parent Full Name", parentPhone: "Phone Number",
    parentPhone2: "Second Phone (optional)", parentNationalId: "Parent National ID",
    parentNationalIdPhoto: "Parent National ID Photo", occupation: "Occupation (optional)",
    parentAddress: "Address (optional)", relationship: "Relationship to the student",
    father: "Father", mother: "Mother", brother: "Brother", sister: "Sister", uncle: "Uncle", aunt: "Aunt",
    grandfather: "Grandfather", grandmother: "Grandmother", guardian: "Guardian", other: "Other",
    selectRelationship: "Select relationship", addParent: "Add Parent",
    anotherParent: "Link another parent",
    linkedParents: "Linked Parents", noLinkedParent: "No parent linked yet. Link at least one parent before registration.",
    remove: "Remove",
    parentSaved: "Parent saved and ready to link", parentFailed: "Could not save parent",
    parentRequiredFields: "Photo, full name, phone, national ID, national ID photo and relationship are required",
    parentAlreadyLinked: "This parent is already in the list",
    missingRequired: "Missing required fields",
    missingRequiredBody: "First name, last name, gender, date of birth and student photo are required",
    nationalIdRequired: "National ID number is required for that photo",
    parentRequired: "At least one parent must be linked",
    registering: "Registering...", register: "Register Student",
    registered: "Student registered", failed: "Failed", checkFields: "Check the fields and try again",
    cancel: "Cancel",
  },
  am: {
    heading: "ተማሪ መዝግብ",
    subheading: "ፎቶ እና የወላጅ ማገናኘት ግዴታ ነው። ወላጅ ከተማሪው በፊት ይፈጠራል/ይገናኛል።",
    personal: "የተማሪ ማንነት",
    academic: "የትምህርት መረጃ",
    health: "የጤና መረጃ",
    parentSection: "ወላጅ / አሳዳጊ ማገናኘት (ግዴታ)",
    firstName: "የመጀመሪያ ስም", middleName: "የአባት ስም", lastName: "የአያት ስም", gender: "ጾታ",
    male: "ወንድ", female: "ሴት", dob: "የትውልድ ቀን", nationality: "ዜግነት",
    bloodGroup: "የደም ዓይነት", emergency: "የአደጋ ጊዜ ግንኙነት", address: "አድራሻ",
    grade: "ክፍል / ደረጃ", section: "ምድብ", stream: "የትምህርት ዘርፍ",
    natural: "ተፈጥሮ ሳይንስ", social: "ማህበራዊ ሳይንስ", language: "ቋንቋ", vocational: "ሙያ",
    medicalNotes: "የህክምና ማስታወሻ", medicalHint: "አለርጂ፣ ሥር የሰደዱ በሽታዎች፣ መድኃኒቶች ወዘተ.",
    addressHint: "ሙሉ አድራሻ", emergencyHint: "+251 9xx xxx xxx", nationalityHint: "ኢትዮጵያዊ",
    studentPhoto: "የተማሪ ፎቶ", photoRequired: "ፎቶ የግድ ያስፈልጋል",
    nationalId: "የብሔራዊ መታወቂያ ቁጥር", nationalIdHint: "ተማሪው ናሽናል አይዲ ካለው ቁጥሩን ያስገቡ",
    nationalIdPhoto: "የናሽናል አይዲ ፎቶ", nationalIdPhotoHint: "የአይዲ ቁጥር ከገባ ፎቶው የግድ ነው",
    idPhotoRequired: "የናሽናል አይዲ ፎቶ ያስገቡ",
    existingParent: "የተመዘገበ ወላጅ", newParent: "አዲስ ወላጅ",
    searchParents: "በስም ወይም በስልክ ፈልጎ ለተማሪው ያገናኙ",
    searchHint: "ወላጅን በስም ወይም በስልክ ፈልግ...", searching: "በመፈለግ ላይ...",
    noParentsFound: "ወላጅ አልተገኘም። አዲስ ወላጅ ይፍጠሩ።",
    link: "አገናኝ", linked: "ተገናኝቷል",
    parentPhoto: "የወላጅ ፎቶ", parentName: "የወላጅ ሙሉ ስም", parentPhone: "ስልክ ቁጥር",
    parentPhone2: "ሁለተኛ ስልክ (አማራጭ)", parentNationalId: "የወላጅ ናሽናል አይዲ ቁጥር",
    parentNationalIdPhoto: "የወላጅ ናሽናል አይዲ ፎቶ", occupation: "ሙያ (አማራጭ)",
    parentAddress: "አድራሻ (አማራጭ)", relationship: "ዝምድና ከተማሪው ጋር",
    father: "አባት", mother: "እናት", brother: "ወንድም", sister: "እህት", uncle: "አጎት", aunt: "እናትችን የሆነች አክስት",
    grandfather: "አያት (ወንድ)", grandmother: "አያት (ሴት)", guardian: "አሳዳጊ", other: "ሌላ",
    selectRelationship: "ዝምድና ይምረጡ", addParent: "ወላጅ አክል",
    anotherParent: "ሌላ ወላጅ አገናኝ",
    linkedParents: "የተገናኙ ወላጆች", noLinkedParent: "እስካሁን ወላጅ አልተገናኘም። ከመመዝገብ በፊት ቢያንስ አንድ ወላጅ ያገናኙ።",
    remove: "አስወግድ",
    parentSaved: "ወላጅ ተመዝግቦ ለማገናኘት ዝግጁ ነው", parentFailed: "ወላጅ መመዝገብ አልተቻለም",
    parentRequiredFields: "ፎቶ፣ ሙሉ ስም፣ ስልክ፣ ናሽናል አይዲ፣ የአይዲ ፎቶ እና ዝምድና ያስፈልጋሉ",
    parentAlreadyLinked: "ይህ ወላጅ አስቀድሞ በዝርዝሩ ውስጥ አለ",
    missingRequired: "አስፈላጊ መስኮች ጎድለዋል",
    missingRequiredBody: "የመጀመሪያ ስም፣ የአያት ስም፣ ጾታ፣ የትውልድ ቀን እና የተማሪ ፎቶ ያስፈልጋሉ",
    nationalIdRequired: "ለዚህ ፎቶ የናሽናል አይዲ ቁጥር ያስፈልጋል",
    parentRequired: "ቢያንስ አንድ ወላጅ መገናኘት አለበት",
    registering: "በመመዝገብ ላይ...", register: "ተማሪ መዝግብ",
    registered: "ተማሪ ተመዝግቧል", failed: "አልተሳካም", checkFields: "መስኮቹን አረጋግጠው እንደገና ይሞክሩ",
    cancel: "ሰርዝ",
  },
}

const RELATIONSHIPS = [
  "father", "mother", "brother", "sister", "uncle", "aunt", "grandfather", "grandmother", "guardian", "other",
] as const

interface LinkedParent {
  id: string
  full_name: string
  phone_1?: string
  relationship: string
}

const emptyNewParent = {
  full_name: "", phone_1: "", phone_2: "", occupation: "", address: "",
  national_id: "", national_id_photo_url: "", photo_url: "", relationship: "",
}

export default function RegisterStudentPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [lang] = useLang()
  const t = pick(COPY, lang) as typeof COPY.en
  const { data: classes } = useClasses()
  const [mounted, setMounted] = useState(false)

  const [form, setForm] = useState<Record<string, string>>({
    first_name: "", middle_name: "", last_name: "", gender: "", date_of_birth: "",
    grade_id: "", section_id: "", stream: "", medical_notes: "", address: "",
    nationality: "", blood_group: "", emergency_contact: "",
    photo_url: "", national_id: "", national_id_photo_url: "",
  })
  const { data: sectionsData } = useSections(
    form.grade_id ? { class_id: form.grade_id } : undefined,
    { enabled: !!form.grade_id },
  )

  const [linkedParents, setLinkedParents] = useState<LinkedParent[]>([])
  const [parentMode, setParentMode] = useState<"existing" | "new">("existing")
  const [parentQuery, setParentQuery] = useState("")
  const [parentResults, setParentResults] = useState<any[]>([])
  const [searching, setSearching] = useState(false)
  const [searchRelationship, setSearchRelationship] = useState("guardian")
  const [newParent, setNewParent] = useState({ ...emptyNewParent })
  const [savingParent, setSavingParent] = useState(false)
  const searchTimer = useRef<any>(null)

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setMounted(true) }, [])

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }))
  }
  const updateForm = (patch: Record<string, string>) => setForm((prev) => ({ ...prev, ...patch }))
  const updateParent = (patch: Record<string, string>) => setNewParent((prev) => ({ ...prev, ...patch }))

  const searchParents = useCallback((q: string) => {
    if (q.trim().length < 2) { setParentResults([]); return }
    setSearching(true)
    parentService.search({ query: q.trim() })
      .then((r: any) => setParentResults(r.data || []))
      .catch(() => setParentResults([]))
      .finally(() => setSearching(false))
  }, [])

  const handleParentQueryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const q = e.target.value
    setParentQuery(q)
    if (searchTimer.current) clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(() => searchParents(q), 300)
  }

  const linkExistingParent = (p: any) => {
    if (linkedParents.find((lp) => lp.id === p.id)) {
      toast({ title: t.parentAlreadyLinked, variant: "destructive" })
      return
    }
    setLinkedParents((prev) => [...prev, {
      id: p.id, full_name: p.full_name, phone_1: p.phone_1, relationship: searchRelationship,
    }])
    setParentQuery("")
    setParentResults([])
  }

  const handleAddNewParent = async () => {
    const p: any = newParent
    if (!p.photo_url || !p.full_name || !p.phone_1 || !p.national_id || !p.national_id_photo_url || !p.relationship) {
      toast({ title: t.missingRequired, description: t.parentRequiredFields, variant: "destructive" })
      return
    }
    setSavingParent(true)
    try {
      const payload: any = {
        full_name: p.full_name, phone_1: p.phone_1, relationship: p.relationship,
        national_id: p.national_id, national_id_photo_url: p.national_id_photo_url,
        photo_url: p.photo_url,
      }
      if (p.phone_2) payload.phone_2 = p.phone_2
      if (p.occupation) payload.occupation = p.occupation
      if (p.address) payload.address = p.address
      const res = await parentService.create(payload)
      setLinkedParents((prev) => [...prev, {
        id: res.data.id, full_name: res.data.full_name, phone_1: res.data.phone_1, relationship: p.relationship,
      }])
      setNewParent({ ...emptyNewParent })
      toast({ title: t.parentSaved, description: res.data.full_name })
    } catch (err: any) {
      toast({ title: t.parentFailed, description: err?.response?.data?.detail || t.checkFields, variant: "destructive" })
    } finally { setSavingParent(false) }
  }

  const removeParent = (id: string) => setLinkedParents((prev) => prev.filter((p) => p.id !== id))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.first_name || !form.last_name || !form.gender || !form.date_of_birth || !form.photo_url) {
      toast({ title: t.missingRequired, description: t.missingRequiredBody, variant: "destructive" })
      return
    }
    if (form.national_id && !form.national_id_photo_url) {
      toast({ title: t.missingRequired, description: t.idPhotoRequired, variant: "destructive" })
      return
    }
    if (form.national_id_photo_url && !form.national_id) {
      toast({ title: t.missingRequired, description: t.nationalIdRequired, variant: "destructive" })
      return
    }
    if (linkedParents.length === 0) {
      toast({ title: t.parentRequired, variant: "destructive" })
      return
    }
    setLoading(true)
    try {
      const payload: any = {}
      Object.entries(form).forEach(([k, v]) => { if (v !== "") payload[k] = v })
      const res = await studentService.create(payload)
      const studentId = res.data.id
      for (const parent of linkedParents) {
        await parentService.link(parent.id, { student_id: studentId, relationship: parent.relationship || "guardian" })
      }
      toast({ title: t.registered, description: `ID: ${res.data.student_id}` })
      router.push("/registrar/students")
    } catch (err: any) {
      toast({ title: t.failed, description: err?.response?.data?.detail || t.checkFields, variant: "destructive" })
    } finally { setLoading(false) }
  }

  if (!mounted) return null

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/registrar/students">
          <Button variant="ghost" size="icon" aria-label={t.cancel}><ArrowLeft className="h-5 w-5" /></Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t.heading}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{t.subheading}</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* ── Student identity ─────────────────────────────────────── */}
        <section className="rounded-xl border border-border/60 bg-card p-5 space-y-4">
          <h2 className="flex items-center gap-2 text-base font-semibold"><User className="h-4 w-4" /> {t.personal}</h2>
          <ImageUpload
            id="student-photo"
            label={t.studentPhoto}
            hint={t.photoRequired}
            required
            value={form.photo_url}
            onChange={(url) => updateForm({ photo_url: url })}
          />
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="first_name">{t.firstName} <span className="text-red-500">*</span></label>
              <Input id="first_name" name="first_name" value={form.first_name} onChange={handleChange} required />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="middle_name">{t.middleName}</label>
              <Input id="middle_name" name="middle_name" value={form.middle_name} onChange={handleChange} />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="last_name">{t.lastName} <span className="text-red-500">*</span></label>
              <Input id="last_name" name="last_name" value={form.last_name} onChange={handleChange} required />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="gender">{t.gender} <span className="text-red-500">*</span></label>
              <select id="gender" name="gender" value={form.gender} onChange={handleChange} required
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                <option value="">—</option>
                <option value="male">{t.male}</option>
                <option value="female">{t.female}</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="date_of_birth">{t.dob} <span className="text-red-500">*</span></label>
              <Input id="date_of_birth" name="date_of_birth" type="date" value={form.date_of_birth} onChange={handleChange} required />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="nationality">{t.nationality}</label>
              <Input id="nationality" name="nationality" placeholder={t.nationalityHint} value={form.nationality} onChange={handleChange} />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="national_id">{t.nationalId}</label>
              <Input id="national_id" name="national_id" value={form.national_id} onChange={handleChange} placeholder={t.nationalIdHint} />
            </div>
            <ImageUpload
              id="student-national-id-photo"
              label={t.nationalIdPhoto}
              hint={t.nationalIdPhotoHint}
              variant="id"
              required={!!form.national_id}
              value={form.national_id_photo_url}
              onChange={(url) => updateForm({ national_id_photo_url: url })}
            />
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="blood_group">{t.bloodGroup}</label>
              <select id="blood_group" name="blood_group" value={form.blood_group} onChange={handleChange}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                <option value="">—</option>
                {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="emergency_contact">{t.emergency}</label>
              <Input id="emergency_contact" name="emergency_contact" placeholder={t.emergencyHint} value={form.emergency_contact} onChange={handleChange} />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-sm font-medium" htmlFor="address">{t.address}</label>
              <Input id="address" name="address" placeholder={t.addressHint} value={form.address} onChange={handleChange} />
            </div>
          </div>
        </section>

        <div className="grid gap-5 md:grid-cols-2">
          <section className="rounded-xl border border-border/60 bg-card p-5 space-y-4">
            <h2 className="flex items-center gap-2 text-base font-semibold"><GraduationCap className="h-4 w-4" /> {t.academic}</h2>
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="grade_id">{t.grade}</label>
              <select id="grade_id" name="grade_id" value={form.grade_id} onChange={handleChange}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                <option value="">—</option>
                {(classes || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="section_id">{t.section}</label>
              <select id="section_id" name="section_id" value={form.section_id} onChange={handleChange}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                <option value="">—</option>
                {(sectionsData || []).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="stream">{t.stream}</label>
              <select id="stream" name="stream" value={form.stream} onChange={handleChange}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                <option value="">—</option>
                <option value="natural">{t.natural}</option>
                <option value="social">{t.social}</option>
                <option value="language">{t.language}</option>
                <option value="vocational">{t.vocational}</option>
              </select>
            </div>
          </section>

          <section className="rounded-xl border border-border/60 bg-card p-5 space-y-4">
            <h2 className="flex items-center gap-2 text-base font-semibold"><Heart className="h-4 w-4" /> {t.health}</h2>
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="medical_notes">{t.medicalNotes}</label>
              <textarea id="medical_notes" name="medical_notes" rows={4} value={form.medical_notes} onChange={handleChange}
                placeholder={t.medicalHint}
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none" />
            </div>
          </section>
        </div>

        {/* ── Parent linking (mandatory) ───────────────────────────── */}
        <section className="rounded-xl border border-border/60 bg-card p-5 space-y-4">
          <h2 className="flex items-center gap-2 text-base font-semibold"><UserCheck className="h-4 w-4" /> {t.parentSection}</h2>

          <div className="flex gap-2">
            <Button type="button" size="sm" variant={parentMode === "existing" ? "default" : "outline"}
              onClick={() => setParentMode("existing")}>
              <Search className="h-3.5 w-3.5 mr-1.5" /> {t.existingParent}
            </Button>
            <Button type="button" size="sm" variant={parentMode === "new" ? "default" : "outline"}
              onClick={() => setParentMode("new")}>
              <Plus className="h-3.5 w-3.5 mr-1.5" /> {t.newParent}
            </Button>
          </div>

          {parentMode === "existing" ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">{t.searchParents}</p>
              <div className="grid gap-3 md:grid-cols-3">
                <div className="md:col-span-2">
                  <Input aria-label={t.searchHint} value={parentQuery} onChange={handleParentQueryChange} placeholder={t.searchHint} />
                </div>
                <select aria-label={t.relationship} value={searchRelationship} onChange={(e) => setSearchRelationship(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                  {RELATIONSHIPS.map((r) => <option key={r} value={r}>{(t as any)[r] || r}</option>)}
                </select>
              </div>
              {searching && <p className="text-xs text-muted-foreground">{t.searching}</p>}
              {!searching && parentQuery.trim().length >= 2 && parentResults.length === 0 && (
                <p className="text-sm text-muted-foreground">{t.noParentsFound}</p>
              )}
              {parentResults.length > 0 && (
                <ul className="divide-y rounded-lg border">
                  {parentResults.map((p: any) => {
                    const already = linkedParents.some((lp) => lp.id === p.id)
                    return (
                      <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                        <div>
                          <span className="font-medium">{p.full_name}</span>
                          <span className="ml-2 text-muted-foreground">{p.phone_1}</span>
                        </div>
                        <Button type="button" size="sm" variant="outline" disabled={already} onClick={() => linkExistingParent(p)}>
                          {already ? t.linked : t.link}
                        </Button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <ImageUpload
                id="parent-photo"
                label={t.parentPhoto}
                required
                value={newParent.photo_url}
                onChange={(url) => updateParent({ photo_url: url })}
              />
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium" htmlFor="parent-full-name">{t.parentName} <span className="text-red-500">*</span></label>
                  <Input id="parent-full-name" value={newParent.full_name} onChange={(e) => updateParent({ full_name: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium" htmlFor="parent-phone">{t.parentPhone} <span className="text-red-500">*</span></label>
                  <Input id="parent-phone" value={newParent.phone_1} onChange={(e) => updateParent({ phone_1: e.target.value })} placeholder="+251..." />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium" htmlFor="parent-phone2">{t.parentPhone2}</label>
                  <Input id="parent-phone2" value={newParent.phone_2} onChange={(e) => updateParent({ phone_2: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium" htmlFor="parent-relationship">{t.relationship} <span className="text-red-500">*</span></label>
                  <select id="parent-relationship" value={newParent.relationship} onChange={(e) => updateParent({ relationship: e.target.value })}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                    <option value="">{t.selectRelationship}</option>
                    {RELATIONSHIPS.map((r) => <option key={r} value={r}>{(t as any)[r] || r}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium" htmlFor="parent-national-id">{t.parentNationalId} <span className="text-red-500">*</span></label>
                  <Input id="parent-national-id" value={newParent.national_id} onChange={(e) => updateParent({ national_id: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium" htmlFor="parent-occupation">{t.occupation}</label>
                  <Input id="parent-occupation" value={newParent.occupation} onChange={(e) => updateParent({ occupation: e.target.value })} />
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-sm font-medium" htmlFor="parent-address">{t.parentAddress}</label>
                  <Input id="parent-address" value={newParent.address} onChange={(e) => updateParent({ address: e.target.value })} />
                </div>
                <div className="md:col-span-2">
                  <ImageUpload
                    id="parent-national-id-photo"
                    label={t.parentNationalIdPhoto}
                    required
                    variant="id"
                    value={newParent.national_id_photo_url}
                    onChange={(url) => updateParent({ national_id_photo_url: url })}
                  />
                </div>
              </div>
              <Button type="button" onClick={handleAddNewParent} disabled={savingParent}>
                <Plus className="h-4 w-4 mr-1.5" /> {t.addParent}
              </Button>
            </div>
          )}

          {/* Linked parents */}
          <div className="space-y-2 border-t pt-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold"><Users className="h-4 w-4" /> {t.linkedParents} ({linkedParents.length})</h3>
            {linkedParents.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.noLinkedParent}</p>
            ) : (
              <ul className="space-y-2">
                {linkedParents.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium">{p.full_name}</span>
                      {p.phone_1 && <span className="text-muted-foreground">{p.phone_1}</span>}
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                        <IdCard className="h-3 w-3" /> {(t as any)[p.relationship] || p.relationship}
                      </span>
                    </div>
                    <Button type="button" size="sm" variant="ghost" className="text-red-600" onClick={() => removeParent(p.id)} aria-label={t.remove}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            {linkedParents.length > 0 && (
              <Button type="button" size="sm" variant="outline" onClick={() => setParentMode(parentMode === "new" ? "existing" : "new")}>
                <Plus className="h-3.5 w-3.5 mr-1.5" /> {t.anotherParent}
              </Button>
            )}
          </div>
        </section>

        <div className="flex items-center justify-end gap-3 pt-2">
          <Link href="/registrar/students">
            <Button type="button" variant="outline">{t.cancel}</Button>
          </Link>
          <Button type="submit" disabled={loading} className="min-w-40">
            {loading ? t.registering : (<><Save className="h-4 w-4 mr-2" /> {t.register}</>)}
          </Button>
        </div>
      </form>
    </div>
  )
}
