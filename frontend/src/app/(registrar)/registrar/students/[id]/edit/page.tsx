"use client"

import { useState, useEffect, useRef } from "react"
import { useRouter, useParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useStudent, useClasses, useSections } from "@/hooks/queries"
import { studentService } from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { ArrowLeft, Save, User, GraduationCap, Heart, Loader2 } from "lucide-react"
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
          <option value="">Select {label}</option>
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
      toast({ title: "Missing required fields", description: "First name, last name, and gender are required", variant: "destructive" })
      return
    }
    setLoading(true)
    try {
      const payload: any = { ...form }
      // Backend StudentUpdate treats "" as "clear field" (empty→None), so blank
      // optional fields are safe to send as-is.
      await studentService.update(id, payload)
      toast({ title: "Student updated" })
      router.push(`/registrar/students/${id}`)
    } catch (err: any) {
      toast({ title: "Failed", description: err.response?.data?.detail || "Check fields and try again", variant: "destructive" })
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
            <h1 className="text-2xl font-bold tracking-tight">Edit Student</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              {student ? `${student.first_name} ${student.last_name} · ${student.student_id}` : "Loading…"}
            </p>
          </div>
        </div>
      </div>

      {studentLoading ? (
        <div className="flex items-center justify-center py-24"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : !student ? (
        <div className="text-center py-16 text-muted-foreground">Student not found.</div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid gap-5 md:grid-cols-2">
            <SectionCard icon={User} title="Personal Information">
              <FieldGroup>
                <Field label="First Name" name="first_name" required placeholder="Abebe" form={form} handleChange={handleChange} />
                <Field label="Middle Name" name="middle_name" placeholder="Kebede" form={form} handleChange={handleChange} />
                <Field label="Last Name" name="last_name" required placeholder="Girma" form={form} handleChange={handleChange} />
                <Field label="Gender" name="gender" type="select" required options={[{value:"male",label:"Male"},{value:"female",label:"Female"}]} form={form} handleChange={handleChange} />
                <Field label="Date of Birth" name="date_of_birth" type="date" required form={form} handleChange={handleChange} />
                <Field label="Nationality" name="nationality" placeholder="Ethiopian" form={form} handleChange={handleChange} />
                <Field label="Blood Group" name="blood_group" type="select" options={["A+","A-","B+","B-","AB+","AB-","O+","O-"].map(b=>({value:b,label:b}))} form={form} handleChange={handleChange} />
                <Field label="Emergency Contact" name="emergency_contact" placeholder="+251 9xx xxx xxx" form={form} handleChange={handleChange} />
              </FieldGroup>
              <div className="mt-4">
                <Field label="Address" name="address" placeholder="Full address" form={form} handleChange={handleChange} />
              </div>
            </SectionCard>

            <div className="space-y-5">
              <SectionCard icon={GraduationCap} title="Academic Information">
                <div className="space-y-4">
                  <Field label="Grade / Class" name="grade_id" type="select"
                    options={(classes || []).map((c: any) => ({value: c.id, label: c.name}))}
                    form={form} handleChange={handleChange} />
                  <Field label="Section" name="section_id" type="select"
                    options={(sectionsData || []).map((s: any) => ({value: s.id, label: s.name}))}
                    form={form} handleChange={handleChange} />
                  <Field label="Stream" name="stream" type="select"
                    options={[{value:"natural",label:"Natural Science"},{value:"social",label:"Social Science"},{value:"language",label:"Language"},{value:"vocational",label:"Vocational"}]}
                    form={form} handleChange={handleChange} />
                </div>
              </SectionCard>

              <SectionCard icon={Heart} title="Health Information">
                <Field label="Medical Notes" name="medical_notes" type="textarea" placeholder="Allergies, chronic conditions, medications, etc." form={form} handleChange={handleChange} />
              </SectionCard>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <Link href={`/registrar/students/${id}`}>
              <Button type="button" variant="outline" className="rounded-xl h-11 px-6">Cancel</Button>
            </Link>
            <Button type="submit" disabled={loading} className="rounded-xl h-11 px-8 shadow-lg shadow-primary/20">
              {loading ? (
                <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Saving…</span>
              ) : (
                <span className="flex items-center gap-2"><Save className="h-4 w-4" /> Save Changes</span>
              )}
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
