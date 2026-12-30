"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { studentService, parentService } from "@/services/api"
import { useClasses, useSections } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import { ArrowLeft, Save, Search, X, Plus, UserCheck, User, GraduationCap, Heart } from "lucide-react"
import Link from "next/link"
import { motion, AnimatePresence } from "framer-motion"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "Register Student", subheading: "Fill in the student information below",
    personal: "Personal Information", academic: "Academic Information", health: "Health Information",
    parentSection: "Parent / Guardian",
    firstName: "First Name", middleName: "Middle Name", lastName: "Last Name", gender: "Gender",
    male: "Male", female: "Female", dob: "Date of Birth", nationality: "Nationality",
    bloodGroup: "Blood Group", emergency: "Emergency Contact", address: "Address",
    grade: "Grade / Class", section: "Section", stream: "Stream",
    natural: "Natural Science", social: "Social Science", language: "Language", vocational: "Vocational",
    medicalNotes: "Medical Notes", medicalHint: "Allergies, chronic conditions, medications, etc.",
    addressHint: "Full address", emergencyHint: "+251 9xx xxx xxx", nationalityHint: "Ethiopian",
    searchExisting: "Search Existing", newParent: "New Parent",
    searchParents: "Search parents by name or phone number",
    searchHint: "Search by name or phone number...",
    noParent: "No parent linked yet. Search or create a parent to link.",
    parentNameHint: "Full Name", parentPhoneHint: "Phone Number",
    parentNameLabel: "New parent full name", parentPhoneLabel: "New parent phone number",
    relationshipLabel: "New parent relationship to student", relationship: "Relationship",
    father: "Father", mother: "Mother", guardian: "Guardian", other: "Other",
    cancel: "Cancel", done: "Done", registering: "Registering...", register: "Register Student",
    missingFields: "Missing fields", namePhoneRequired: "Name and phone are required",
    parentCreated: "Parent created", parentFailed: "Failed", parentFailedBody: "Could not create parent",
    missingRequired: "Missing required fields",
    missingRequiredBody: "First name, last name, gender, and DOB are required",
    registered: "Student registered", failed: "Failed", checkFields: "Check fields and try again",
    select: "Select {label}", noParentsFound: "No parents found",
    createNew: "Create New", createAndLink: "Create & Link",
  },
  am: {
    heading: "ተማሪ መዝግብ", subheading: "ከታች የተማሪውን መረጃ ይሙሉ",
    personal: "የግል መረጃ", academic: "የትምህርት መረጃ", health: "የጤና መረጃ",
    parentSection: "ወላጅ / አሳዳጊ",
    firstName: "የመጀመሪያ ስም", middleName: "የአባት ስም", lastName: "የአያት ስም", gender: "ጾታ",
    male: "ወንድ", female: "ሴት", dob: "የትውልድ ቀን", nationality: "ዜግነት",
    bloodGroup: "የደም ዓይነት", emergency: "የአደጋ ጊዜ ግንኙነት", address: "አድራሻ",
    grade: "ክፍል / ደረጃ", section: "ምድብ", stream: "የትምህርት ዘርፍ",
    natural: "ተፈጥሮ ሳይንስ", social: "ማህበራዊ ሳይንስ", language: "ቋንቋ", vocational: "ሙያ",
    medicalNotes: "የህክምና ማስታወሻ", medicalHint: "አለርጂ፣ ሥር የሰደዱ በሽታዎች፣ መድኃኒቶች ወዘተ.",
    addressHint: "ሙሉ አድራሻ", emergencyHint: "+251 9xx xxx xxx", nationalityHint: "ኢትዮጵያዊ",
    searchExisting: "ያለውን ፈልግ", newParent: "አዲስ ወላጅ",
    searchParents: "ወላጆችን በስም ወይም በስልክ ቁጥር ፈልግ",
    searchHint: "በስም ወይም በስልክ ቁጥር ፈልግ...",
    noParent: "እስካሁን ወላጅ አልተገናኘም። ለማገናኘት ወላጅ ይፈልጉ ወይም ይፍጠሩ።",
    parentNameHint: "ሙሉ ስም", parentPhoneHint: "የስልክ ቁጥር",
    parentNameLabel: "የአዲሱ ወላጅ ሙሉ ስም", parentPhoneLabel: "የአዲሱ ወላጅ የስልክ ቁጥር",
    relationshipLabel: "የአዲሱ ወላጅ ዝምድና ከተማሪው ጋር", relationship: "ዝምድና",
    father: "አባት", mother: "እናት", guardian: "አሳዳጊ", other: "ሌላ",
    cancel: "ተወው", done: "ተጠናቀቀ", registering: "በመመዝገብ ላይ...", register: "ተማሪ መዝግብ",
    missingFields: "የጎደሉ መስኮች", namePhoneRequired: "ስምና ስልክ ያስፈልጋሉ",
    parentCreated: "ወላጅ ተፈጥሯል", parentFailed: "አልተሳካም", parentFailedBody: "ወላጅ መፍጠር አልተሳካም",
    missingRequired: "አስፈላጊ መስኮች ጎድለዋል",
    missingRequiredBody: "የመጀመሪያ ስም፣ የአያት ስም፣ ጾታ እና የትውልድ ቀን ያስፈልጋሉ",
    registered: "ተማሪ ተመዝግቧል", failed: "አልተሳካም", checkFields: "መስኮቹን አረጋግጠው እንደገና ይሞክሩ",
    select: "{label} ይምረጡ", noParentsFound: "ወላጆች አልተገኙም",
    createNew: "አዲስ ፍጠር", createAndLink: "ፍጠርና አገናኝ",
  },
  om: {
    heading: "Barataa Galmeessi", subheading: "Odeeffannoo barataa gadii guutaa",
    personal: "Odeeffannoo Dhuunfaa", academic: "Odeeffannoo Barnootaa", health: "Odeeffannoo Fayyaa",
    parentSection: "Maatii / Eegduu",
    firstName: "Maqaa Jalqabaa", middleName: "Maqaa Abbaa", lastName: "Maqaa Akaakayyuu", gender: "Saala",
    male: "Dhiira", female: "Dubartii", dob: "Guyyaa Dhalootaa", nationality: "Lammummaa",
    bloodGroup: "Gosa Dhiigaa", emergency: "Quunnamtii Balaa", address: "Teessoo",
    grade: "Kutaa / Sadarkaa", section: "Ramaddii", stream: "Damee Barnootaa",
    natural: "Saayinsii Uumamaa", social: "Saayinsii Hawaasaa", language: "Afaan", vocational: "Ogummaa",
    medicalNotes: "Yaadannoo Fayyaa", medicalHint: "Alarjii, dhukkuba dheeraa, qoricha, fi kkf.",
    addressHint: "Teessoo guutuu", emergencyHint: "+251 9xx xxx xxx", nationalityHint: "Itoophiyaa",
    searchExisting: "Jiru barbaadi", newParent: "Maatii Haaraa",
    searchParents: "Maatii maqaa yookaan lakkoofsa bilbilaan barbaadi",
    searchHint: "Maqaa yookaan lakkoofsa bilbilaan barbaadi...",
    noParent: "Ammaaf maatiin hin hidhamne. Hidhuuf maatii barbaadi yookaan uumi.",
    parentNameHint: "Maqaa Guutuu", parentPhoneHint: "Lakkoofsa Bilbilaa",
    parentNameLabel: "Maqaa guutuu maatii haaraa", parentPhoneLabel: "Lakkoofsa bilbila maatii haaraa",
    relationshipLabel: "Hariiroo maatii haaraa fi barataa", relationship: "Hariiroo",
    father: "Abbaa", mother: "Haadha", guardian: "Eegduu", other: "Kan biraa",
    cancel: "Dhiisi", done: "Xumurame", registering: "Galmeessaa jira...", register: "Barataa Galmeessi",
    missingFields: "Dirreewwan hin guutamne", namePhoneRequired: "Maqaa fi bilbilli barbaachisu",
    parentCreated: "Maatiin uumameera", parentFailed: "Hin milkoofne", parentFailedBody: "Maatii uumuu hin dandeenye",
    missingRequired: "Dirreewwan barbaachisoo hin guutamne",
    missingRequiredBody: "Maqaa jalqabaa, maqaa akaakayyuu, saala fi guyyaa dhalootaa barbaachisu",
    registered: "Barataan galmaa'eera", failed: "Hin milkoofne", checkFields: "Dirreewwan ilaalaatii irra deebi'ii yaalaa",
    select: "{label} filadhu", noParentsFound: "Maatiin hin argamne",
    createNew: "Haaraa uumi", createAndLink: "Uumiitii hidhi",
  },
  ti: {
    heading: "ተማሪ መዝግብ", subheading: "ኣብ ታሕቲ ሓበሬታ ተማሪ ምልኡ",
    personal: "ውልቃዊ ሓበሬታ", academic: "ትምህርታዊ ሓበሬታ", health: "ጥዕናዊ ሓበሬታ",
    parentSection: "ወላዲ / ሓላፊ",
    firstName: "ቀዳማይ ስም", middleName: "ኣቦ ስም", lastName: "ኣቦ ኣቦ ስም", gender: "ጾታ",
    male: "ተባዕታይ", female: "ኣንስታይ", dob: "ዕለት ልደት", nationality: "ዜግነት",
    bloodGroup: "ዓይነት ደም", emergency: "ናይ ህጹጽ ኩነታት መራኸቢ", address: "ኣድራሻ",
    grade: "ደረጃ / ክፍሊ", section: "ምድብ", stream: "ዓይነት ትምህርቲ",
    natural: "ተፈጥሮ ሳይንስ", social: "ማሕበራዊ ሳይንስ", language: "ቋንቋ", vocational: "ሞያዊ",
    medicalNotes: "ሕክምናዊ መዝገብ", medicalHint: "ኣለርጂ፡ ሕዱና ሕማማት፡ መድሃኒታት እወቕ.",
    addressHint: "ምሉእ ኣድራሻ", emergencyHint: "+251 9xx xxx xxx", nationalityHint: "ኢትዮጵያዊ",
    searchExisting: "ዝርከብ ድለ", newParent: "ሓድሽ ወላዲ",
    searchParents: "ወላድታት ብስም ወይ ብቁጽሪ ተሌፎን ድለ",
    searchHint: "ብስም ወይ ብቁጽሪ ተሌፎን ድለ...",
    noParent: "ክሳብ ሕጂ ወላዲ ኣይተኣሰረን። ንምሕሳስ ወላዲ ድለ ወይ ፍጠር።",
    parentNameHint: "ምሉእ ስም", parentPhoneHint: "ቁጽሪ ተሌፎን",
    parentNameLabel: "ምሉእ ስም ሓድሽ ወላዲ", parentPhoneLabel: "ቁጽሪ ተሌፎን ሓድሽ ወላዲ",
    relationshipLabel: "ዝምድና ሓድሽ ወላዲ ምስ ተማሪ", relationship: "ዝምድና",
    father: "ኣቦ", mother: "ኣደ", guardian: "ሓላፊ", other: "ካልእ",
    cancel: "ሰርዝ", done: "ተዛዚሙ", registering: "ይመዝግብ ኣሎ...", register: "ተማሪ መዝግብ",
    missingFields: "ዝጎደሉ መስኮች", namePhoneRequired: "ስምን ቁጽሪ ተሌፎንን ኣድለዩ",
    parentCreated: "ወላዲ ተፈጢሩ", parentFailed: "ኣይተዓወተን", parentFailedBody: "ወላዲ ምፍጣር ኣይተኻእለን",
    missingRequired: "ኣድለይቲ መስኮች ጎዲሎም",
    missingRequiredBody: "ቀዳማይ ስም፡ ኣቦ ኣቦ ስም፡ ጾታን ዕለት ልደትን ኣድለዩ",
    registered: "ተማሪ ተመዝጊቡ", failed: "ኣይተዓወተን", checkFields: "መስኮች ተመልከት እሞ ደግምካ ፈትን",
    select: "{label} ምረጽ", noParentsFound: "ወላድታት ኣይተረኽቡን",
    createNew: "ሓድሽ ፍጠር", createAndLink: "ፍጠር እሞ ኣራኽብ",
  },
}

function SectionCard({ icon: Icon, title, children, className = "" }: { icon: any, title: string, children: React.ReactNode, className?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className={`relative rounded-2xl border border-border/40 bg-card/60 backdrop-blur-sm shadow-sm overflow-hidden ${className}`}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-primary/[0.03] via-transparent to-primary/[0.01]" />
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-primary/20 to-transparent" />
      <div className="relative p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-primary/10 text-primary shadow-sm">
            <Icon className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-semibold">{title}</h2>
        </div>
        {children}
      </div>
    </motion.div>
  )
}

function Field({ label, name, type = "text", required, placeholder, options, className = "", form = {}, handleChange = () => {} }: any) {
  // ZEN-009: the label was not associated with its control, so screen readers
  // announced an unnamed combobox/textbox. The id is derived from `name`, which
  // is unique within the form.
  const [flang] = useLang()
  const ft = pick(COPY, flang)
  const id = `field-${name}`
  const shared = {
    id,
    name,
    required,
    value: (form as any)[name] ?? "",
    onChange: handleChange,
    "aria-invalid": Boolean((form as any).errors?.[name]),
  }
  return (
    <div className={`space-y-1.5 ${className}`}>
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{label} {required && <span className="text-red-400">*</span>}</label>
      {type === "select" ? (
        <select
          {...shared}
          className="flex h-11 w-full rounded-xl border border-border/60 bg-background/80 px-4 py-2 text-sm backdrop-blur-sm
            focus:ring-2 focus:ring-primary/40 focus:border-primary/50 transition-all duration-200 cursor-pointer"
        >
          <option value="">{ft.select.replace("{label}", label)}</option>
          {options?.map((o: any) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ) : type === "textarea" ? (
        <textarea
          {...shared}
          rows={3}
          placeholder={placeholder}
          className="flex w-full rounded-xl border border-border/60 bg-background/80 px-4 py-3 text-sm backdrop-blur-sm resize-none
            focus:ring-2 focus:ring-primary/40 focus:border-primary/50 transition-all duration-200"
        />
      ) : (
        <div className="relative">
          <Input {...shared} type={type} placeholder={placeholder}
            className="h-11 rounded-xl border-border/60 bg-background/80 backdrop-blur-sm
              focus:ring-2 focus:ring-primary/40 focus:border-primary/50 transition-all duration-200" />
        </div>
      )}
    </div>
  )
}

const FieldGroup = ({ children }: { children: React.ReactNode }) => (
  <div className="grid gap-4 md:grid-cols-2">{children}</div>
)

export default function RegisterStudentPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: classes } = useClasses()
  const [mounted, setMounted] = useState(false)

  const [form, setForm] = useState({
    first_name: "", middle_name: "", last_name: "",
    gender: "", date_of_birth: "",
    grade_id: "", section_id: "",
    stream: "", medical_notes: "",
    address: "", nationality: "", blood_group: "",
    emergency_contact: "",
  })
  const { data: sectionsData } = useSections(
    form.grade_id ? { class_id: form.grade_id } : undefined,
    { enabled: !!form.grade_id },
  )

  const [parentQuery, setParentQuery] = useState("")
  const [parentResults, setParentResults] = useState<any[]>([])
  const [selectedParents, setSelectedParents] = useState<any[]>([])
  const [showParentSearch, setShowParentSearch] = useState(false)
  const [showNewParentForm, setShowNewParentForm] = useState(false)
  const [newParent, setNewParent] = useState({ full_name: "", phone_1: "", relationship: "" })
  const searchTimer = useRef<any>(null)

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setMounted(true) }, [])

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setForm((prev: any) => ({ ...prev, [e.target.name]: e.target.value }))
  }

  const searchParents = useCallback((q: string) => {
    if (q.length < 2) { setParentResults([]); return }
    parentService.search({ query: q }).then((r: any) => setParentResults(r.data)).catch(() => {})
  }, [])

  const handleParentQueryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const q = e.target.value
    setParentQuery(q)
    if (searchTimer.current) clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(() => searchParents(q), 300)
  }

  const addParent = (p: any) => {
    if (!selectedParents.find((sp: any) => sp.id === p.id)) {
      setSelectedParents([...selectedParents, p])
    }
    setParentQuery("")
    setParentResults([])
    setShowParentSearch(false)
  }

  const removeParent = (id: string) => {
    setSelectedParents(selectedParents.filter((p: any) => p.id !== id))
  }

  const handleCreateNewParent = async () => {
    if (!newParent.full_name || !newParent.phone_1) {
      toast({ title: t.missingFields, description: t.namePhoneRequired, variant: "destructive" })
      return
    }
    try {
      const res = await parentService.create(newParent)
      addParent({ id: res.data.id, full_name: res.data.full_name, phone_1: res.data.phone_1 })
      setShowNewParentForm(false)
      setNewParent({ full_name: "", phone_1: "", relationship: "" })
      toast({ title: t.parentCreated, description: res.data.full_name })
    } catch {
      toast({ title: t.parentFailed, description: t.parentFailedBody, variant: "destructive" })
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.first_name || !form.last_name || !form.gender || !form.date_of_birth) {
      toast({ title: t.missingRequired, description: t.missingRequiredBody, variant: "destructive" })
      return
    }
    setLoading(true)
    try {
      const payload: any = { ...form }
      if (!payload.middle_name) delete payload.middle_name
      if (!payload.grade_id) delete payload.grade_id
      if (!payload.section_id) delete payload.section_id
      const res = await studentService.create(payload)
      const studentId = res.data.id
      for (const parent of selectedParents) {
        await parentService.link(parent.id, { student_id: studentId, relationship: parent.relationship || "guardian" })
      }
      toast({ title: t.registered, description: `ID: ${res.data.student_id}` })
      router.push("/registrar/students")
    } catch (err: any) {
      toast({ title: t.failed, description: err.response?.data?.detail || t.checkFields, variant: "destructive" })
    } finally { setLoading(false) }
  }

  if (!mounted) return null

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative rounded-2xl border border-border/40 bg-gradient-to-br from-background via-background to-primary/5 p-6 shadow-sm overflow-hidden"
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,var(--primary)/4%,transparent_60%)] pointer-events-none" />
        <div className="relative flex items-center gap-4">
          <Link href="/registrar/students">
            <Button variant="ghost" size="icon" className="rounded-xl hover:bg-primary/10 hover:text-primary transition-colors">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{t.heading}</h1>
            <p className="text-sm text-muted-foreground mt-0.5">{t.subheading}</p>
          </div>
        </div>
      </motion.div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid gap-5 md:grid-cols-2">
          <SectionCard icon={User} title={t.personal}>
            <FieldGroup>
              <Field label={t.firstName} name="first_name" required placeholder="Abebe" form={form} handleChange={handleChange} />
              <Field label={t.middleName} name="middle_name" placeholder="Kebede" form={form} handleChange={handleChange} />
              <Field label={t.lastName} name="last_name" required placeholder="Girma" form={form} handleChange={handleChange} />
              <Field label={t.gender} name="gender" type="select" required options={[{value:"male",label:t.male},{value:"female",label:t.female}]} form={form} handleChange={handleChange} />
              <Field label={t.dob} name="date_of_birth" type="date" required form={form} handleChange={handleChange} />
              <Field label={t.nationality} name="nationality" placeholder={t.nationalityHint} form={form} handleChange={handleChange} />
              <Field label={t.bloodGroup} name="blood_group" type="select" options={["A+","A-","B+","B-","AB+","AB-","O+","O-"].map(b=>({value:b,label:b}))} form={form} handleChange={handleChange} />
              <Field label={t.emergency} name="emergency_contact" placeholder={t.emergencyHint} form={form} handleChange={handleChange} />
            </FieldGroup>
            <div className="mt-4">
              <Field label={t.address} name="address" placeholder={t.addressHint} form={form} handleChange={handleChange} />
            </div>
          </SectionCard>

          <div className="space-y-5">
            <SectionCard icon={GraduationCap} title={t.academic}>
              <div className="space-y-4">
                <Field label={t.grade} name="grade_id" type="select"
                  options={(classes || []).map((c: any) => ({value: c.id, label: c.name}))}
                  form={form} handleChange={handleChange} />
                <Field label={t.section} name="section_id" type="select"
                  options={(sectionsData || []).map((s: any) => ({value: s.id, label: s.name}))}
                  form={form} handleChange={handleChange} />
                <Field label={t.stream} name="stream" type="select"
                  options={[{value:"natural",label:t.natural},{value:"social",label:t.social},{value:"language",label:t.language},{value:"vocational",label:t.vocational}]}
                  form={form} handleChange={handleChange} />
              </div>
            </SectionCard>

            <SectionCard icon={Heart} title={t.health}>
              <Field label={t.medicalNotes} name="medical_notes" type="textarea" placeholder={t.medicalHint} form={form} handleChange={handleChange} />
            </SectionCard>
          </div>

          <SectionCard icon={UserCheck} title={t.parentSection} className="md:col-span-2">
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <AnimatePresence>
                  {selectedParents.map((p: any) => (
                    <motion.div key={p.id} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}>
                      <Badge className="flex items-center gap-2 px-3 py-1.5 text-sm rounded-xl bg-primary/10 text-primary border-primary/20 hover:bg-primary/15 transition-colors">
                        <UserCheck className="h-3.5 w-3.5" />
                        <span className="font-medium">{p.full_name}</span>
                        <span className="text-primary/60">· {p.phone_1}</span>
                        <button type="button" onClick={() => removeParent(p.id)} className="ml-1 rounded-full hover:bg-primary/20 p-0.5 transition-colors">
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>

              {!showParentSearch ? (
                <div className="flex gap-2">
                  <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={() => setShowParentSearch(true)}>
                    <Search className="mr-1.5 h-3.5 w-3.5" /> {t.searchExisting}
                  </Button>
                  <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={() => setShowNewParentForm(true)}>
                    <Plus className="mr-1.5 h-3.5 w-3.5" /> {t.newParent}
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="relative">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="parent-search"
                      aria-label={t.searchParents}
                      className="pl-10 h-11 rounded-xl border-border/60 bg-background/80 backdrop-blur-sm
                        focus:ring-2 focus:ring-primary/40 focus:border-primary/50"
                      placeholder={t.searchHint}
                      value={parentQuery}
                      onChange={handleParentQueryChange}
                      autoFocus
                    />
                  </div>
                  <AnimatePresence>
                    {parentResults.length > 0 && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="border rounded-xl overflow-hidden bg-card/80 backdrop-blur-sm"
                      >
                        {parentResults.map((p: any) => (
                          <button
                            key={p.id} type="button"
                            className="w-full text-left px-4 py-3.5 hover:bg-primary/5 flex items-center justify-between group transition-colors border-b border-border/20 last:border-0"
                            onClick={() => addParent(p)}
                          >
                            <div>
                              <div className="font-medium text-sm">{p.full_name}</div>
                              <div className="text-xs text-muted-foreground">{p.phone_1}</div>
                            </div>
                            <Plus className="h-4 w-4 text-primary opacity-0 group-hover:opacity-100 transition-opacity" />
                          </button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                  {parentQuery.length >= 2 && parentResults.length === 0 && (
                    <div className="text-center py-4 space-y-3">
                      <p className="text-sm text-muted-foreground">{t.noParentsFound}</p>
                      <div className="flex gap-2 justify-center">
                        <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={() => { setShowParentSearch(false); setShowNewParentForm(true); }}>
                          <Plus className="mr-1.5 h-3.5 w-3.5" /> {t.createNew}
                        </Button>
                        <Button type="button" variant="ghost" size="sm" onClick={() => setShowParentSearch(false)}>{t.cancel}</Button>
                      </div>
                    </div>
                  )}
                  <Button type="button" variant="ghost" size="sm" onClick={() => { setShowParentSearch(false); setParentQuery(""); setParentResults([]); }}>{t.done}</Button>
                </div>
              )}

              <AnimatePresence>
                {showNewParentForm && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="space-y-3 overflow-hidden"
                  >
                    <div className="h-px bg-gradient-to-r from-transparent via-border to-transparent" />
                    <h4 className="text-sm font-medium text-muted-foreground">{t.newParent}</h4>
                    <div className="grid gap-3 md:grid-cols-3">
                      <Input id="new-parent-name" aria-label={t.parentNameLabel} placeholder={t.parentNameHint} value={newParent.full_name}
                        onChange={e => setNewParent({...newParent, full_name: e.target.value})}
                        className="rounded-xl h-11" />
                      <Input id="new-parent-phone" aria-label={t.parentPhoneLabel} placeholder={t.parentPhoneHint} value={newParent.phone_1}
                        onChange={e => setNewParent({...newParent, phone_1: e.target.value})}
                        className="rounded-xl h-11" />
                      <select id="new-parent-relationship" aria-label={t.relationshipLabel} value={newParent.relationship}
                        onChange={e => setNewParent({...newParent, relationship: e.target.value})}
                        className="flex h-11 w-full rounded-xl border border-border/60 bg-background/80 px-4 py-2 text-sm">
                        <option value="">{t.relationship}</option>
                        <option value="father">{t.father}</option>
                        <option value="mother">{t.mother}</option>
                        <option value="guardian">{t.guardian}</option>
                        <option value="other">{t.other}</option>
                      </select>
                    </div>
                    <div className="flex gap-2">
                      <Button type="button" size="sm" className="rounded-xl" onClick={handleCreateNewParent}>
                        <Plus className="mr-1.5 h-3.5 w-3.5" /> {t.createAndLink}
                      </Button>
                      <Button type="button" variant="ghost" size="sm" onClick={() => setShowNewParentForm(false)}>{t.cancel}</Button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {!showParentSearch && selectedParents.length === 0 && !showNewParentForm && (
                <p className="text-sm text-muted-foreground/70 italic">{t.noParent}</p>
              )}
            </div>
          </SectionCard>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="flex items-center justify-end gap-3 pt-2"
        >
          <Link href="/registrar/students">
            <Button type="button" variant="outline" className="rounded-xl h-11 px-6">{t.cancel}</Button>
          </Link>
          <Button type="submit" disabled={loading} className="rounded-xl h-11 px-8 shadow-lg shadow-primary/20">
            {loading ? (
              <span className="flex items-center gap-2"><span className="h-4 w-4 rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground animate-spin" /> {t.registering}</span>
            ) : (
              <span className="flex items-center gap-2"><Save className="h-4 w-4" /> {t.register}</span>
            )}
          </Button>
        </motion.div>
      </form>
    </div>
  )
}
