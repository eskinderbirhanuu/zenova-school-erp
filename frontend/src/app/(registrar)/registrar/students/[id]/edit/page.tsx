"use client"

import { useState, useEffect, useRef } from "react"
import { useRouter, useParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useStudent, useClasses, useSections } from "@/hooks/queries"
import { studentService } from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { ArrowLeft, Save, User, GraduationCap, Heart, Loader2 } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "Edit Student", loading: "Loading…", notFound: "Student not found.",
    personal: "Personal Information", academic: "Academic Information", health: "Health Information",
    firstName: "First Name", middleName: "Middle Name", lastName: "Last Name", gender: "Gender",
    male: "Male", female: "Female", dob: "Date of Birth", nationality: "Nationality",
    bloodGroup: "Blood Group", emergency: "Emergency Contact", address: "Address",
    grade: "Grade / Class", section: "Section", stream: "Stream",
    natural: "Natural Science", social: "Social Science", language: "Language", vocational: "Vocational",
    medical: "Medical Notes", medicalHint: "Allergies, chronic conditions, medications, etc.",
    addressHint: "Full address", emergencyHint: "+251 9xx xxx xxx", nationalityHint: "Ethiopian",
    cancel: "Cancel", saving: "Saving…", save: "Save Changes",
    missingRequired: "Missing required fields",
    missingRequiredBody: "First name, last name, and gender are required",
    updated: "Student updated", failed: "Failed", checkFields: "Check fields and try again",
    select: "Select {label}",
  },
  am: {
    heading: "ተማሪ አስተካክል", loading: "በመጫን ላይ…", notFound: "ተማሪው አልተገኘም።",
    personal: "የግል መረጃ", academic: "የትምህርት መረጃ", health: "የጤና መረጃ",
    firstName: "የመጀመሪያ ስም", middleName: "የአባት ስም", lastName: "የአያት ስም", gender: "ጾታ",
    male: "ወንድ", female: "ሴት", dob: "የትውልድ ቀን", nationality: "ዜግነት",
    bloodGroup: "የደም ዓይነት", emergency: "የአደጋ ጊዜ ግንኙነት", address: "አድራሻ",
    grade: "ክፍል / ደረጃ", section: "ምድብ", stream: "የትምህርት ዘርፍ",
    natural: "ተፈጥሮ ሳይንስ", social: "ማህበራዊ ሳይንስ", language: "ቋንቋ", vocational: "ሙያ",
    medical: "የህክምና ማስታወሻ", medicalHint: "አለርጂ፣ ሥር የሰደዱ በሽታዎች፣ መድኃኒቶች ወዘተ.",
    addressHint: "ሙሉ አድራሻ", emergencyHint: "+251 9xx xxx xxx", nationalityHint: "ኢትዮጵያዊ",
    cancel: "ተወው", saving: "በማስቀመጥ ላይ…", save: "ለውጦችን አስቀምጥ",
    missingRequired: "አስፈላጊ መስኮች ጎድለዋል",
    missingRequiredBody: "የመጀመሪያ ስም፣ የአያት ስምና ጾታ ያስፈልጋሉ",
    updated: "ተማሪው ተዘምኗል", failed: "አልተሳካም", checkFields: "መስኮቹን አረጋግጠው እንደገና ይሞክሩ",
    select: "{label} ይምረጡ",
  },
  om: {
    heading: "Barataa Gulaali", loading: "Fe'aa jira…", notFound: "Barataan hin argamne.",
    personal: "Odeeffannoo Dhuunfaa", academic: "Odeeffannoo Barnootaa", health: "Odeeffannoo Fayyaa",
    firstName: "Maqaa Jalqabaa", middleName: "Maqaa Abbaa", lastName: "Maqaa Akaakayyuu", gender: "Saala",
    male: "Dhiira", female: "Dubartii", dob: "Guyyaa Dhalootaa", nationality: "Lammummaa",
    bloodGroup: "Gosa Dhiigaa", emergency: "Quunnamtii Balaa", address: "Teessoo",
    grade: "Kutaa / Sadarkaa", section: "Ramaddii", stream: "Damee Barnootaa",
    natural: "Saayinsii Uumamaa", social: "Saayinsii Hawaasaa", language: "Afaan", vocational: "Ogummaa",
    medical: "Yaadannoo Fayyaa", medicalHint: "Alarjii, dhukkuba dheeraa, qoricha, fi kkf.",
    addressHint: "Teessoo guutuu", emergencyHint: "+251 9xx xxx xxx", nationalityHint: "Itoophiyaa",
    cancel: "Dhiisi", saving: "Olkaa'aa jira…", save: "Jijjiirama olkaa'i",
    missingRequired: "Dirreewwan barbaachisoo hin guutamne",
    missingRequiredBody: "Maqaa jalqabaa, maqaa akaakayyuu fi saala barbaachisu",
    updated: "Barataan haaromfameera", failed: "Hin milkoofne", checkFields: "Dirreewwan ilaalaatii irra deebi'ii yaalaa",
    select: "{label} filadhu",
  },
  ti: {
    heading: "ተማሪ ኣስተካክል", loading: "ይጽዓን ኣሎ…", notFound: "ተማሪ ኣይተረኽበን።",
    personal: "ውልቃዊ ሓበሬታ", academic: "ትምህርታዊ ሓበሬታ", health: "ጥዕናዊ ሓበሬታ",
    firstName: "ቀዳማይ ስም", middleName: "ኣቦ ስም", lastName: "ኣቦ ኣቦ ስም", gender: "ጾታ",
    male: "ተባዕታይ", female: "ኣንስታይ", dob: "ዕለት ልደት", nationality: "ዜግነት",
    bloodGroup: "ዓይነት ደም", emergency: "ናይ ህጹጽ ኩነታት መራኸቢ", address: "ኣድራሻ",
    grade: "ደረጃ / ክፍሊ", section: "ምድብ", stream: "ዓይነት ትምህርቲ",
    natural: "ተፈጥሮ ሳይንስ", social: "ማሕበራዊ ሳይንስ", language: "ቋንቋ", vocational: "ሞያዊ",
    medical: "ሕክምናዊ መዝገብ", medicalHint: "ኣለርጂ፡ ሕዱና ሕማማት፡ መድሃኒታት እወቕ.",
    addressHint: "ምሉእ ኣድራሻ", emergencyHint: "+251 9xx xxx xxx", nationalityHint: "ኢትዮጵያዊ",
    cancel: "ሰርዝ", saving: "ይዓቕብ ኣሎ…", save: "ለውጥታት ዓቅብ",
    missingRequired: "ኣድለይቲ መስኮች ጎዲሎም",
    missingRequiredBody: "ቀዳማይ ስም፡ ኣቦ ኣቦ ስምን ጾታን ኣድለዩ",
    updated: "ተማሪ ተሓዲሱ", failed: "ኣይተዓወተን", checkFields: "መስኮች ተመልከት እሞ ደግምካ ፈትን",
    select: "{label} ምረጽ",
  },
}
import Link from "next/link"

function SectionCard({ icon: Icon, title, children, className = "" }: { icon: any, title: string, children: React.ReactNode, className?: string }) {
  return (
    <div className={`relative rounded-2xl border border-border/40 bg-card/60 backdrop-blur-sm shadow-sm overflow-hidden ${className}`}>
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
    </div>
  )
}

function Field({ label, name, type = "text", required, placeholder, options, form, handleChange }: any) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{label} {required && <span className="text-red-400">*</span>}</label>
      {type === "select" ? (
        <select
          name={name}
          value={form[name] ?? ""}
          onChange={handleChange}
          className="flex h-11 w-full rounded-xl border border-border/60 bg-background/80 px-4 py-2 text-sm backdrop-blur-sm
            focus:ring-2 focus:ring-primary/40 focus:border-primary/50 transition-all duration-200 cursor-pointer"
          required={required}
        >
          <option value="">{t.select.replace("{label}", label)}</option>
          {options?.map((o: any) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ) : type === "textarea" ? (
        <textarea
          name={name}
          rows={3}
          value={form[name] ?? ""}
          onChange={handleChange}
          className="flex w-full rounded-xl border border-border/60 bg-background/80 px-4 py-3 text-sm backdrop-blur-sm resize-none
            focus:ring-2 focus:ring-primary/40 focus:border-primary/50 transition-all duration-200"
          placeholder={placeholder}
        />
      ) : (
        <Input name={name} type={type} required={required} placeholder={placeholder}
          value={form[name] ?? ""}
          onChange={handleChange}
          className="h-11 rounded-xl border-border/60 bg-background/80 backdrop-blur-sm
            focus:ring-2 focus:ring-primary/40 focus:border-primary/50 transition-all duration-200" />
      )}
    </div>
  )
}

const FieldGroup = ({ children }: { children: React.ReactNode }) => (
  <div className="grid gap-4 md:grid-cols-2">{children}</div>
)

export default function EditStudentPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const router = useRouter()
  const params = useParams()
  const id = params.id as string
  const { data: student, isLoading: studentLoading } = useStudent(id)
  const { data: classes } = useClasses()
  const [loading, setLoading] = useState(false)
  const initialised = useRef(false)

  const [form, setForm] = useState<any>({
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

  useEffect(() => {
    if (student && !initialised.current) {
      initialised.current = true
      setForm({
        first_name: student.first_name || "",
        middle_name: student.middle_name || "",
        last_name: student.last_name || "",
        gender: student.gender || "",
        date_of_birth: student.date_of_birth || "",
        grade_id: student.grade_id || "",
        section_id: student.section_id || "",
        stream: student.stream || "",
        medical_notes: student.medical_notes || "",
        address: student.address || "",
        nationality: student.nationality || "",
        blood_group: student.blood_group || "",
        emergency_contact: student.emergency_contact || "",
      })
    }
  }, [student])

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setForm((prev: any) => ({ ...prev, [e.target.name]: e.target.value }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.first_name || !form.last_name || !form.gender) {
      toast({ title: t.missingRequired, description: t.missingRequiredBody, variant: "destructive" })
      return
    }
    setLoading(true)
    try {
      const payload: any = { ...form }
      // Backend StudentUpdate treats "" as "clear field" (empty→None), so blank
      // optional fields are safe to send as-is.
      await studentService.update(id, payload)
      toast({ title: t.updated })
      router.push(`/registrar/students/${id}`)
    } catch (err: any) {
      toast({ title: t.failed, description: err.response?.data?.detail || t.checkFields, variant: "destructive" })
    } finally { setLoading(false) }
  }

  return (
    <div className="space-y-6">
      <div className="relative rounded-2xl border border-border/40 bg-gradient-to-br from-background via-background to-primary/5 p-6 shadow-sm overflow-hidden">
        <div className="relative flex items-center gap-4">
          <Link href={`/registrar/students/${id}`}>
            <Button variant="ghost" size="icon" className="rounded-xl hover:bg-primary/10 hover:text-primary transition-colors">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{t.heading}</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              {student ? `${student.first_name} ${student.last_name} · ${student.student_id}` : t.loading}
            </p>
          </div>
        </div>
      </div>

      {studentLoading ? (
        <div className="flex items-center justify-center py-24"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : !student ? (
        <div className="text-center py-16 text-muted-foreground">{t.notFound}</div>
      ) : (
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
                <Field label={t.medical} name="medical_notes" type="textarea" placeholder={t.medicalHint} form={form} handleChange={handleChange} />
              </SectionCard>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <Link href={`/registrar/students/${id}`}>
              <Button type="button" variant="outline" className="rounded-xl h-11 px-6">{t.cancel}</Button>
            </Link>
            <Button type="submit" disabled={loading} className="rounded-xl h-11 px-8 shadow-lg shadow-primary/20">
              {loading ? (
                <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> {t.saving}</span>
              ) : (
                <span className="flex items-center gap-2"><Save className="h-4 w-4" /> {t.save}</span>
              )}
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
