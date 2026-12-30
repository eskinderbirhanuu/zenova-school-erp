"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useClasses, useSections, useAcademicYears } from "@/hooks/queries"
import { useCreateStudent, useCreateParent, useLinkParent, useSearchParents } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Register New Student", subtitle: "Enroll a new student in the school.",
    stepDetails: "Student Details", stepClass: "Class Assignment", stepParent: "Parent & Review",
    firstName: "First Name", middleName: "Middle Name", lastName: "Last Name", gender: "Gender",
    male: "Male", female: "Female", dob: "Date of Birth", bloodGroup: "Blood Group",
    address: "Address", nationality: "Nationality", emergency: "Emergency Contact",
    medical: "Medical Notes", classGrade: "Class (Grade)", section: "Section",
    academicYear: "Academic Year", select: "Select", selectClass: "Select class",
    noSection: "No section", selectYear: "Select year",
    parentSection: "Parent / Guardian", linkExisting: "Link Existing Parent",
    createNew: "Create New Parent", skip: "Skip",
    searchParents: "Search existing parents by name or phone", searchHint: "Search by name or phone...",
    search: "Search", noParentLater: "Parent can be linked later from the student profile.",
    relationship: "Relationship", fullName: "Full Name", phone: "Phone", phone2: "Phone 2",
    occupation: "Occupation",
    father: "Father", mother: "Mother", guardian: "Guardian", other: "Other",
    back: "Back", next: "Next", register: "Register", saving: "Saving...",
    needNameDob: "First name, last name, and date of birth are required",
    needClass: "Please select a class",
    needParent: "Parent name and phone are required to create a new parent",
    failed: "Registration failed",
  },
  am: {
    title: "አዲስ ተማሪ መዝግብ", subtitle: "አዲስ ተማሪ በትምህርት ቤቱ ያስመዝግቡ።",
    stepDetails: "የተማሪ ዝርዝር", stepClass: "የክፍል ምደባ", stepParent: "ወላጅና ማረጋገጫ",
    firstName: "የመጀመሪያ ስም", middleName: "የአባት ስም", lastName: "የአያት ስም", gender: "ጾታ",
    male: "ወንድ", female: "ሴት", dob: "የትውልድ ቀን", bloodGroup: "የደም ዓይነት",
    address: "አድራሻ", nationality: "ዜግነት", emergency: "የአደጋ ጊዜ ግንኙነት",
    medical: "የህክምና ማስታወሻ", classGrade: "ክፍል (ደረጃ)", section: "ምድብ",
    academicYear: "የትምህርት ዓመት", select: "ምረጥ", selectClass: "ክፍል ምረጥ",
    noSection: "ምድብ የለም", selectYear: "ዓመት ምረጥ",
    parentSection: "ወላጅ / አሳዳጊ", linkExisting: "ያለውን ወላጅ አገናኝ",
    createNew: "አዲስ ወላጅ ፍጠር", skip: "ዝለል",
    searchParents: "ያሉ ወላጆችን በስም ወይም በስልክ ፈልግ", searchHint: "በስም ወይም በስልክ ፈልግ...",
    search: "ፈልግ", noParentLater: "ወላጅ በኋላ ከተማሪው መገለጫ ሊገናኝ ይችላል።",
    relationship: "ዝምድና", fullName: "ሙሉ ስም", phone: "ስልክ", phone2: "ስልክ 2",
    occupation: "ሙያ",
    father: "አባት", mother: "እናት", guardian: "አሳዳጊ", other: "ሌላ",
    back: "ተመለስ", next: "ቀጥል", register: "መዝግብ", saving: "በማስቀመጥ ላይ...",
    needNameDob: "የመጀመሪያ ስም፣ የአያት ስምና የትውልድ ቀን ያስፈልጋሉ",
    needClass: "እባክዎ ክፍል ይምረጡ",
    needParent: "አዲስ ወላጅ ለመፍጠር የወላጅ ስምና ስልክ ያስፈልጋሉ",
    failed: "ምዝገባ አልተሳካም",
  },
  om: {
    title: "Barataa Haaraa Galmeessi", subtitle: "Barataa haaraa mana barnootaa keessatti galmeessi.",
    stepDetails: "Bal'ina Barataa", stepClass: "Ramaddii Kutaa", stepParent: "Maatii fi Mirkaneessa",
    firstName: "Maqaa Jalqabaa", middleName: "Maqaa Abbaa", lastName: "Maqaa Akaakayyuu", gender: "Saala",
    male: "Dhiira", female: "Dubartii", dob: "Guyyaa Dhalootaa", bloodGroup: "Gosa Dhiigaa",
    address: "Teessoo", nationality: "Lammummaa", emergency: "Quunnamtii Balaa",
    medical: "Yaadannoo Fayyaa", classGrade: "Kutaa (Sadarkaa)", section: "Ramaddii",
    academicYear: "Waggaa Barnootaa", select: "Filadhu", selectClass: "Kutaa filadhu",
    noSection: "Ramaddiin hin jiru", selectYear: "Waggaa filadhu",
    parentSection: "Maatii / Eegduu", linkExisting: "Maatii jiru hidhi",
    createNew: "Maatii haaraa uumi", skip: "Darbi",
    searchParents: "Maatii jiran maqaa yookaan bilbilaan barbaadi", searchHint: "Maqaa yookaan bilbilaan barbaadi...",
    search: "Barbaadi", noParentLater: "Maatiin booda suuraa barataa irraa hidhamuu danda'a.",
    relationship: "Hariiroo", fullName: "Maqaa Guutuu", phone: "Bilbila", phone2: "Bilbila 2",
    occupation: "Hojii",
    father: "Abbaa", mother: "Haadha", guardian: "Eegduu", other: "Kan biraa",
    back: "Deebi'i", next: "Itti fufi", register: "Galmeessi", saving: "Olkaa'aa jira...",
    needNameDob: "Maqaa jalqabaa, maqaa akaakayyuu fi guyyaa dhalootaa barbaachisu",
    needClass: "Maaloo kutaa filadhaa",
    needParent: "Maatii haaraa uumuuf maqaa fi bilbilli maatii barbaachisu",
    failed: "Galmeessuun hin milkoofne",
  },
  ti: {
    title: "ኣዲስ ተምሃራይ ምዝጋብ", subtitle: "ኣዲስ ተምሃራይ ኣብዚ ቤት ትምህርቲ ኣመዝግቡ።",
    stepDetails: "ዝርዝር ተምሃራይ", stepClass: "ምምዳብ ክፍሊ", stepParent: "ወላዲን ምርግጋጽን",
    firstName: "ቀዳማይ ስም", middleName: "ስም ኣቦ", lastName: "ስም ኣያት", gender: "ጾታ",
    male: "ተባዕታይ", female: "ኣንስተይቲ", dob: "ዕለት ልደት", bloodGroup: "ዓይነት ደም",
    address: "ኣድራሻ", nationality: "ዜግነት", emergency: "ቅድመ-ሓደጋ ርክብ",
    medical: "ሕክምናዊ መተዳደሪያ", classGrade: "ክፍሊ (ደረጃ)", section: "ምድብ",
    academicYear: "ዓመት ትምህርቲ", select: "ምረጹ", selectClass: "ክፍሊ ምረጹ",
    noSection: "ምድብ የለን", selectYear: "ዓመት ምረጹ",
    parentSection: "ወላዲ / ሓላፊ", linkExisting: "ዘሎ ወላዲ ኣራኽቡ",
    createNew: "ሓድሽ ወላዲ ፍጠሩ", skip: "ዘልሉ",
    searchParents: "ዘለዉ ወላዲታት ብስም ወይ ብተሌፎን ድለዩ", searchHint: "ብስም ወይ ብተሌፎን ድለዩ...",
    search: "ድለዩ", noParentLater: "ወላዲ ድሕሪኡ ካብ መግለጺ ተምሃራይ ክኣስር ይኽእል።",
    relationship: "ዝምድና", fullName: "ምሉእ ስም", phone: "ተሌፎን", phone2: "ተሌፎን 2",
    occupation: "ሞያ",
    father: "ኣቦ", mother: "ኣደ", guardian: "ሓላፊ", other: "ካልእ",
    back: "ተመለሱ", next: "ቀጽሉ", register: "ኣመዝግቡ", saving: "ይዕቅብ ኣሎ...",
    needNameDob: "ቀዳማይ ስም፣ ስም ኣያትን ዕለት ልደትን ኣድለዩ",
    needClass: "በጃኹም ክፍሊ ምረጹ",
    needParent: "ሓድሽ ወላዲ ንምፍጣር ስምን ተሌፎን ወላድን ኣድለዩ",
    failed: "ምዝጋብ ኣይተዓወተን",
  },
}

export default function StudentRegistrationPage() {
  const router = useRouter()
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [lang] = useLang()
  const t = pick(COPY, lang)

  const [form, setForm] = useState({
    first_name: "", middle_name: "", last_name: "",
    gender: "male", date_of_birth: "", address: "",
    nationality: "", medical_notes: "", blood_group: "",
    emergency_contact: "",
    class_id: "", section_id: "", academic_year_id: "",
  })

  const [parentForm, setParentForm] = useState({
    mode: "search", full_name: "", relationship: "father",
    phone_1: "", phone_2: "", occupation: "", address: "",
  })

  const { data: classes } = useClasses()
  const { data: sections } = useSections(form.class_id ? { class_id: form.class_id } : undefined, { enabled: !!form.class_id })
  const { data: academicYears } = useAcademicYears()
  const { mutateAsync: createStudent } = useCreateStudent()
  const { mutateAsync: createParent } = useCreateParent()
  const { mutateAsync: linkParent } = useLinkParent()
  const { mutateAsync: searchParents } = useSearchParents()

  const [parentResults, setParentResults] = useState<any[]>([])
  const [parentQuery, setParentQuery] = useState("")
  const [searchingParent, setSearchingParent] = useState(false)

  const searchParent = async () => {
    if (!parentQuery.trim()) return
    setSearchingParent(true)
    try {
      const res = await searchParents({ query: parentQuery })
      setParentResults((res as any) || [])
    } catch { setParentResults([]) }
    setSearchingParent(false)
  }

  const handleNext = async () => {
    setSaving(true)
    setError("")
    try {
      if (step === 0) {
        if (!form.first_name || !form.last_name || !form.date_of_birth) {
          setError(t.needNameDob)
          setSaving(false)
          return
        }
      } else if (step === 1) {
        if (!form.class_id) {
          setError(t.needClass)
          setSaving(false)
          return
        }
      } else if (step === 2) {
        const studentPayload: any = {
          first_name: form.first_name,
          middle_name: form.middle_name || undefined,
          last_name: form.last_name,
          gender: form.gender,
          date_of_birth: form.date_of_birth,
          grade_id: form.class_id,
          section_id: form.section_id || undefined,
          academic_year_id: form.academic_year_id || undefined,
          address: form.address || undefined,
          nationality: form.nationality || undefined,
          medical_notes: form.medical_notes || undefined,
          blood_group: form.blood_group || undefined,
          emergency_contact: form.emergency_contact || undefined,
          admission_date: new Date().toISOString().split("T")[0],
        }

        const studentRes = await createStudent(studentPayload)
        const studentId = (studentRes as any).id

        if (parentForm.mode === "search" && parentForm.relationship) {
          const selectedParent = parentResults[0]
          if (selectedParent) {
            await linkParent({
              id: selectedParent.id,
              student_id: studentId,
              relationship: parentForm.relationship,
            })
          }
        } else if (parentForm.mode === "create") {
          if (!parentForm.full_name || !parentForm.phone_1) {
            setError(t.needParent)
            setSaving(false)
            return
          }
          const parentRes = await createParent({
            full_name: parentForm.full_name,
            relationship: parentForm.relationship,
            phone_1: parentForm.phone_1,
            phone_2: parentForm.phone_2 || undefined,
            occupation: parentForm.occupation || undefined,
            address: parentForm.address || undefined,
          })
          await linkParent({
            id: (parentRes as any).id,
            student_id: studentId,
            relationship: parentForm.relationship,
          })
        }

        router.push(`/admin/students/${studentId}`)
        return
      }
      setStep(step + 1)
    } catch (e: any) {
      setError(e?.response?.data?.detail || e?.message || t.failed)
    }
    setSaving(false)
  }

  const STEPS = [t.stepDetails, t.stepClass, t.stepParent]

  return (
    <div className="max-w-2xl mx-auto py-8 px-4">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-2">{t.title}</h1>
      <p className="text-gray-600 dark:text-gray-400 mb-6">{t.subtitle}</p>

      <div className="flex items-center gap-2 mb-8">
        {STEPS.map((s, i) => (
          <div key={s} className="flex items-center gap-2">
            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
              i < step ? "bg-green-500 text-white" : i === step ? "bg-indigo-600 text-white" : "bg-gray-200 text-gray-500 dark:bg-gray-800 dark:text-gray-400"
            }`}>
              {i < step ? "\u2713" : i + 1}
            </div>
            <span className={`text-sm ${i === step ? "font-semibold text-indigo-600 dark:text-indigo-400" : "text-gray-500 dark:text-gray-400"}`}>{s}</span>
            {i < 2 && <span className="text-gray-300 dark:text-gray-600" aria-hidden="true">{'\u2014'}</span>}
          </div>
        ))}
      </div>

      <div className="bg-white dark:bg-card rounded-lg shadow-sm border p-6 mb-6">
        {error && (
          <div className="mb-4 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded text-sm text-red-700 dark:text-red-300">{error}</div>
        )}

        {step === 0 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold mb-4">{t.stepDetails}</h2>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="reg-first-name" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t.firstName} *</label>
                <input id="reg-first-name" type="text" value={form.first_name}
                  onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg text-sm" />
              </div>
              <div>
                <label htmlFor="reg-middle-name" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t.middleName}</label>
                <input id="reg-middle-name" type="text" value={form.middle_name}
                  onChange={(e) => setForm({ ...form, middle_name: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg text-sm" />
              </div>
              <div>
                <label htmlFor="reg-last-name" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t.lastName} *</label>
                <input id="reg-last-name" type="text" value={form.last_name}
                  onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg text-sm" />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="reg-gender" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t.gender}</label>
                <select id="reg-gender" value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg text-sm">
                  <option value="male">{t.male}</option>
                  <option value="female">{t.female}</option>
                </select>
              </div>
              <div>
                <label htmlFor="reg-date-of-birth" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t.dob} *</label>
                <input id="reg-date-of-birth" type="date" value={form.date_of_birth}
                  onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg text-sm" />
              </div>
              <div>
                <label htmlFor="reg-blood-group" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t.bloodGroup}</label>
                <select id="reg-blood-group" value={form.blood_group}
                  onChange={(e) => setForm({ ...form, blood_group: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg text-sm">
                  <option value="">{t.select}</option>
                  {["A+","A-","B+","B-","AB+","AB-","O+","O-"].map((bg) => (
                    <option key={bg} value={bg}>{bg}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="reg-address" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t.address}</label>
              <input id="reg-address" type="text" value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="reg-nationality" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t.nationality}</label>
                <input id="reg-nationality" type="text" value={form.nationality}
                  onChange={(e) => setForm({ ...form, nationality: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg text-sm" />
              </div>
              <div>
                <label htmlFor="reg-emergency-contact" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t.emergency}</label>
                <input id="reg-emergency-contact" type="text" value={form.emergency_contact}
                  onChange={(e) => setForm({ ...form, emergency_contact: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg text-sm" />
              </div>
            </div>
            <div>
              <label htmlFor="reg-medical-notes" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t.medical}</label>
              <textarea id="reg-medical-notes" value={form.medical_notes}
                onChange={(e) => setForm({ ...form, medical_notes: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg text-sm" rows={2} />
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold mb-4">{t.stepClass}</h2>
            <div>
              <label htmlFor="reg-class-grade" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t.classGrade} *</label>
              <select id="reg-class-grade" value={form.class_id}
                onChange={(e) => setForm({ ...form, class_id: e.target.value, section_id: "" })}
                className="w-full px-3 py-2 border rounded-lg text-sm">
                <option value="">{t.selectClass}</option>
                {(classes || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            {(sections || []).length > 0 && (
              <div>
                <label htmlFor="reg-section" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t.section}</label>
                <select id="reg-section" value={form.section_id}
                  onChange={(e) => setForm({ ...form, section_id: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg text-sm">
                  <option value="">{t.noSection}</option>
                  {(sections || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            )}
            <div>
              <label htmlFor="reg-academic-year" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t.academicYear}</label>
              <select id="reg-academic-year" value={form.academic_year_id}
                onChange={(e) => setForm({ ...form, academic_year_id: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg text-sm">
                <option value="">{t.selectYear}</option>
                {(academicYears || []).map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
              </select>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-6">
            <h2 className="text-lg font-semibold mb-4">{t.parentSection}</h2>

            <div className="flex gap-2">
              <button
                onClick={() => setParentForm({ ...parentForm, mode: "search" })}
                className={`px-4 py-2 rounded-lg text-sm font-medium ${parentForm.mode === "search" ? "bg-indigo-600 text-white" : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"}`}
              >
                {t.linkExisting}
              </button>
              <button
                onClick={() => setParentForm({ ...parentForm, mode: "create" })}
                className={`px-4 py-2 rounded-lg text-sm font-medium ${parentForm.mode === "create" ? "bg-indigo-600 text-white" : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"}`}
              >
                {t.createNew}
              </button>
              <button
                onClick={() => setParentForm({ ...parentForm, mode: "skip" })}
                className={`px-4 py-2 rounded-lg text-sm font-medium ${parentForm.mode === "skip" ? "bg-indigo-600 text-white" : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"}`}
              >
                {t.skip}
              </button>
            </div>

            {parentForm.mode === "search" && (
              <div className="space-y-3">
                <div className="flex gap-2">
                  <input
                    type="text"
                    aria-label={t.searchParents}
                    value={parentQuery}
                    onChange={(e) => setParentQuery(e.target.value)}
                    placeholder={t.searchHint}
                    className="flex-1 px-3 py-2 border rounded-lg text-sm"
                  />
                  <button onClick={searchParent} disabled={searchingParent}
                    className="px-4 py-2 bg-gray-100 dark:bg-gray-800 rounded-lg text-sm hover:bg-gray-200 dark:hover:bg-gray-700">
                    {searchingParent ? "..." : t.search}
                  </button>
                </div>
                {parentResults.length > 0 && (
                  <div className="space-y-2">
                    {parentResults.slice(0, 5).map((p: any) => (
                      <label key={p.id} htmlFor={`reg-parent-${p.id}`} className="flex items-center gap-3 p-3 border rounded-lg cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800/50">
                        <input type="radio" id={`reg-parent-${p.id}`} name="parent" value={p.id}
                          onChange={() => {
                            setParentForm({ ...parentForm, full_name: p.full_name || p.name || "" })
                          }}
                          className="h-4 w-4" />
                        <div>
                          <p className="font-medium text-sm">{p.full_name || p.name}</p>
                          <p className="text-xs text-gray-500 dark:text-gray-400">{p.phone_1 || p.phone}</p>
                        </div>
                      </label>
                    ))}
                  </div>
                )}
                {parentForm.full_name && (
                  <div>
                    <label htmlFor="reg-relationship" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t.relationship}</label>
                    <select id="reg-relationship" value={parentForm.relationship}
                      onChange={(e) => setParentForm({ ...parentForm, relationship: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg text-sm">
                      <option value="father">{t.father}</option>
                      <option value="mother">{t.mother}</option>
                      <option value="guardian">{t.guardian}</option>
                      <option value="other">{t.other}</option>
                    </select>
                  </div>
                )}
              </div>
            )}

            {parentForm.mode === "create" && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="reg-full-name" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t.fullName} *</label>
                    <input id="reg-full-name" type="text" value={parentForm.full_name}
                      onChange={(e) => setParentForm({ ...parentForm, full_name: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg text-sm" />
                  </div>
                  <div>
                    <label htmlFor="reg-relationship-2" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t.relationship}</label>
                    <select id="reg-relationship-2" value={parentForm.relationship}
                      onChange={(e) => setParentForm({ ...parentForm, relationship: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg text-sm">
                      <option value="father">{t.father}</option>
                      <option value="mother">{t.mother}</option>
                      <option value="guardian">{t.guardian}</option>
                      <option value="other">{t.other}</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="reg-phone" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t.phone} *</label>
                    <input id="reg-phone" type="text" value={parentForm.phone_1}
                      onChange={(e) => setParentForm({ ...parentForm, phone_1: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg text-sm" />
                  </div>
                  <div>
                    <label htmlFor="reg-phone-2" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t.phone2}</label>
                    <input id="reg-phone-2" type="text" value={parentForm.phone_2}
                      onChange={(e) => setParentForm({ ...parentForm, phone_2: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg text-sm" />
                  </div>
                </div>
                <div>
                  <label htmlFor="reg-occupation" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t.occupation}</label>
                  <input id="reg-occupation" type="text" value={parentForm.occupation}
                    onChange={(e) => setParentForm({ ...parentForm, occupation: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg text-sm" />
                </div>
              </div>
            )}

            {parentForm.mode === "skip" && (
              <p className="text-sm text-gray-500 dark:text-gray-400">{t.noParentLater}</p>
            )}
          </div>
        )}
      </div>

      <div className="flex justify-between">
        <button onClick={() => setStep(Math.max(0, step - 1))}
          disabled={step === 0}
          className="px-4 py-2 text-gray-600 dark:text-gray-400 border rounded-lg disabled:opacity-50 text-sm">
          {t.back}
        </button>
        <button onClick={handleNext} disabled={saving}
          className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 text-sm">
          {saving ? t.saving : step === 2 ? t.register : t.next}
        </button>
      </div>
    </div>
  )
}
