"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { academicService, teacherService } from "@/services/api"
import { useSetupWizardStatus } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    stepAcademic: "Academic Year", stepClasses: "Classes", stepSections: "Sections",
    stepSubjects: "Subjects", stepTeachers: "Teachers", stepDone: "Done!",
    title: "School Setup Wizard", subtitle: "Let us get your school ready. Follow the steps below.",
    complete: "Setup Complete!",
    completeBody: "Your school is now configured. You can always add more classes, subjects, and teachers later.",
    goDashboard: "Go to Dashboard",
    academicYear: "Academic Year", yearName: "Year Name", startDate: "Start Date", endDate: "End Date",
    classes: "Classes (Grades)", name: "Name", code: "Code", addClass: "+ Add Class",
    sections: "Sections", sectionName: "Section Name", capacity: "Capacity",
    subjects: "Subjects", subjectName: "Subject Name",
    teachers: "Teachers", teacher: "Teacher {n}", fullName: "Full Name", email: "Email", phone: "Phone",
    password: "Password", assignSubject: "Assign Subject", addTeacher: "+ Add Teacher", remove: "✕ Remove",
    back: "Back", next: "Next", saving: "Saving...",
    errAcademic: "Please fill in all academic year fields",
    errClasses: "Please fill in all class fields",
    errSections: "Please fill in all section names",
    errSubjects: "Please fill in all subject fields",
    errTeachers: "Please fill in teacher name, email and phone",
    errGeneric: "Something went wrong",
    hintYear: "e.g. 2025-2026", hintGrade: "Grade 1", hintCode: "G1", hintSection: "A",
    hintSubject: "Mathematics", hintSubjectCode: "MATH", hintName: "John Doe", hintEmail: "john@school.com",
    addSectionFor: "+ Section for {name}", addSubjectFor: "+ Subject for {name}",
    classFallback: "Class {n}", classLabel: "Class",
    emptySections: "Click above to add sections to your classes.",
    emptySubjects: "Click above to add subjects to your classes.",
  },
  am: {
    stepAcademic: "የትምህርት ዓመት", stepClasses: "ክፍሎች", stepSections: "ምድቦች",
    stepSubjects: "ትምህርቶች", stepTeachers: "መምህራን", stepDone: "ተጠናቀቀ!",
    title: "የትምህርት ቤት ማዋቀሪያ", subtitle: "ትምህርት ቤትዎን እናዘጋጅ። ከታች ያሉትን ደረጃዎች ይከተሉ።",
    complete: "ማዋቀር ተጠናቋል!",
    completeBody: "ትምህርት ቤትዎ አሁን ተዋቅሯል። በኋላ ተጨማሪ ክፍሎችን፣ ትምህርቶችንና መምህራንን መጨመር ይችላሉ።",
    goDashboard: "ወደ ዳሽቦርድ ሂድ",
    academicYear: "የትምህርት ዓመት", yearName: "የዓመቱ ስም", startDate: "የመጀመሪያ ቀን", endDate: "የመጨረሻ ቀን",
    classes: "ክፍሎች (ደረጃዎች)", name: "ስም", code: "ኮድ", addClass: "+ ክፍል ጨምር",
    sections: "ምድቦች", sectionName: "የምድብ ስም", capacity: "ብዛት",
    subjects: "ትምህርቶች", subjectName: "የትምህርት ስም",
    teachers: "መምህራን", teacher: "መምህር {n}", fullName: "ሙሉ ስም", email: "ኢሜይል", phone: "ስልክ",
    password: "የይለፍ ቃል", assignSubject: "ትምህርት መድብ", addTeacher: "+ መምህር ጨምር", remove: "✕ አስወግድ",
    back: "ተመለስ", next: "ቀጥል", saving: "በማስቀመጥ ላይ...",
    errAcademic: "እባክዎ ሁሉንም የትምህርት ዓመት መስኮች ይሙሉ",
    errClasses: "እባክዎ ሁሉንም የክፍል መስኮች ይሙሉ",
    errSections: "እባክዎ ሁሉንም የምድብ ስሞች ይሙሉ",
    errSubjects: "እባክዎ ሁሉንም የትምህርት መስኮች ይሙሉ",
    errTeachers: "እባክዎ የመምህር ስም፣ ኢሜይልና ስልክ ይሙሉ",
    errGeneric: "የሆነ ችግር ተፈጥሯል",
    hintYear: "ለምሳሌ 2025-2026", hintGrade: "ደረጃ 1", hintCode: "G1", hintSection: "ሀ",
    hintSubject: "ሒሳብ", hintSubjectCode: "MATH", hintName: "ጆን ዶ", hintEmail: "john@school.com",
    addSectionFor: "+ ለ{name} ምድብ", addSubjectFor: "+ ለ{name} ትምህርት",
    classFallback: "ክፍል {n}", classLabel: "ክፍል",
    emptySections: "ለክፍሎችዎ ምድቦችን ለመጨመር ከላይ ይጫኑ።",
    emptySubjects: "ለክፍሎችዎ ትምህርቶችን ለመጨመር ከላይ ይጫኑ።",
  },
  om: {
    stepAcademic: "Waggaa Barnootaa", stepClasses: "Kutaalee", stepSections: "Ramaddii",
    stepSubjects: "Barnoota", stepTeachers: "Barsitoota", stepDone: "Xumurame!",
    title: "Qindeessaa Mana Barnootaa", subtitle: "Mana barnootaa keessan qopheessinuu haa jalqabnu. Tarkaanfii gadii hordofaa.",
    complete: "Qindaa'inni Xumurame!",
    completeBody: "Mana barnootaan keessan qindeeffameera. Booda kutaalee, barnoota fi barsitoota dabalataa dabaluu dandeessu.",
    goDashboard: "Gara Daashboordii deemi",
    academicYear: "Waggaa Barnootaa", yearName: "Maqaa Waggaa", startDate: "Guyyaa Jalqabaa", endDate: "Guyyaa Dhumaa",
    classes: "Kutaalee (Sadarkaalee)", name: "Maqaa", code: "Koodii", addClass: "+ Kutaa dabali",
    sections: "Ramaddii", sectionName: "Maqaa Ramaddii", capacity: "Baay'ina",
    subjects: "Barnoota", subjectName: "Maqaa Barnootaa",
    teachers: "Barsitoota", teacher: "Barsisaan {n}", fullName: "Maqaa Guutuu", email: "Imeelii", phone: "Bilbila",
    password: "Jecha Darbii", assignSubject: "Barnoota ramadi", addTeacher: "+ Barsiisaa dabali", remove: "✕ Balleessi",
    back: "Deebi'i", next: "Itti fufi", saving: "Olkaa'aa jira...",
    errAcademic: "Maaloo dirreewwan waggaa barnootaa hunda guutaa",
    errClasses: "Maaloo dirreewwan kutaa hunda guutaa",
    errSections: "Maaloo maqaa ramaddii hunda guutaa",
    errSubjects: "Maaloo dirreewwan barnootaa hunda guutaa",
    errTeachers: "Maaloo maqaa barsiisaa, imeelii fi bilbila guutaa",
    errGeneric: "Rakkoon tokko uumameera",
    hintYear: "fkn. 2025-2026", hintGrade: "Kutaa 1", hintCode: "G1", hintSection: "A",
    hintSubject: "Herrega", hintSubjectCode: "MATH", hintName: "John Doe", hintEmail: "john@school.com",
    addSectionFor: "+ Ramaddii {name} tiif", addSubjectFor: "+ Barnoota {name} tiif",
    classFallback: "Kutaa {n}", classLabel: "Kutaa",
    emptySections: "Ramaddii kutaalee keessaniif dabaluuf olitti tuqaa.",
    emptySubjects: "Barnoota kutaalee keessaniif dabaluuf olitti tuqaa.",
  },
  ti: {
    stepAcademic: "ዓመት ትምህርቲ", stepClasses: "ክፍልታት", stepSections: "ምድባት",
    stepSubjects: "ትምህርታት", stepTeachers: "መምህራን", stepDone: "ተወዲኡ!",
    title: "ማዋቀሪ ቤት ትምህርቲ", subtitle: "ንቤት ትምህርትኹም ኣዘጋጅብና። ነዚ ዝስዕቡ ደረጃታት ተከተሉ።",
    complete: "ማዋቀር ተወዲኡ!",
    completeBody: "ቤት ትምህርትኹም ሕጂ ተዋቒሩ ኣሎ። ድሕርዚ ተወሳኺ ክፍልታት፣ ትምህርታትን መምህራንን ክትውስኹ ትኽእሉ።",
    goDashboard: "ናብ ዳሽቦርድ ኪድ",
    academicYear: "ዓመት ትምህርቲ", yearName: "ስም ዓመት", startDate: "ዕለት መጀመርታ", endDate: "ዕለት መወዳእታ",
    classes: "ክፍልታት (ደረጃታት)", name: "ስም", code: "ኮድ", addClass: "+ ክፍሊ ወስኽ",
    sections: "ምድባት", sectionName: "ስም ምድብ", capacity: "ዓቅሚ",
    subjects: "ትምህርታት", subjectName: "ስም ትምህርቲ",
    teachers: "መምህራን", teacher: "መምህር {n}", fullName: "ምሉእ ስም", email: "ኢመይል", phone: "ስልኪ",
    password: "መሕለፊ ቃል", assignSubject: "ትምህርቲ መድብ", addTeacher: "+ መምህር ወስኽ", remove: "✕ ኣልዕል",
    back: "ተመለስ", next: "ቀጽል", saving: "ይቕመጥ ኣሎ...",
    errAcademic: "በጃኹም ኩሎም መስኮታት ዓመት ትምህርቲ ምልኡ",
    errClasses: "በጃኹም ኩሎም መስኮታት ክፍሊ ምልኡ",
    errSections: "በጃኹም ኩሎም ኣስማት ምድብ ምልኡ",
    errSubjects: "በጃኹም ኩሎም መስኮታት ትምህርቲ ምልኡ",
    errTeachers: "በጃኹም ስም፣ ኢመይልን ስልክን መምህር ምልኡ",
    errGeneric: "ገለ ጌጋ ተፈጢሩ",
    hintYear: "ኣብነት 2025-2026", hintGrade: "ደረጃ 1", hintCode: "G1", hintSection: "ሀ",
    hintSubject: "ሒሳብ", hintSubjectCode: "MATH", hintName: "ጆን ዶ", hintEmail: "john@school.com",
    addSectionFor: "+ ምድብ ን{name}", addSubjectFor: "+ ትምህርቲ ን{name}",
    classFallback: "ክፍሊ {n}", classLabel: "ክፍሊ",
    emptySections: "ንክፍልታትኩም ምድባት ንምውሳኽ ኣብ ላዕሊ ጠውቑ።",
    emptySubjects: "ንክፍልታትኩም ትምህርታት ንምውሳኽ ኣብ ላዕሊ ጠውቑ።",
  },
}

const STEPS = [
  { id: "academic_year", key: "stepAcademic" as const },
  { id: "classes", key: "stepClasses" as const },
  { id: "sections", key: "stepSections" as const },
  { id: "subjects", key: "stepSubjects" as const },
  { id: "teachers", key: "stepTeachers" as const },
  { id: "done", key: "stepDone" as const },
]

export default function SetupWizardPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const router = useRouter()
  const { data: wizardStatus, isLoading: statusLoading } = useSetupWizardStatus()
  const [step, setStep] = useState(0)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  const [academicYear, setAcademicYear] = useState({ name: "", start_date: "", end_date: "" })
  const [classes, setClasses] = useState([{ name: "", code: "" }])
  const [sections, setSections] = useState<{ classIndex: number; name: string; capacity: number }[]>([])
  const [subjects, setSubjects] = useState<{ classIndex: number; name: string; code: string }[]>([])
  const [teachers, setTeachers] = useState<{ full_name: string; email: string; phone: string; password: string; subjectIndex: number }[]>([])

  const [createdClassIds, setCreatedClassIds] = useState<string[]>([])
  const [createdSubjectIds, setCreatedSubjectIds] = useState<string[]>([])

  useEffect(() => {
    if (!statusLoading) {
      if (wizardStatus?.all_done) {
        router.replace("/admin/dashboard")
      } else {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setLoading(false)
      }
    }
  }, [wizardStatus, statusLoading, router])

  const addClass = () => setClasses([...classes, { name: "", code: "" }])
  const removeClass = (i: number) => {
    if (classes.length > 1) setClasses(classes.filter((_, idx) => idx !== i))
  }
  const updateClass = (i: number, field: string, value: string) => {
    const updated = [...classes]
    updated[i] = { ...updated[i], [field]: value }
    setClasses(updated)
  }

  const addSection = (classIndex: number) =>
    setSections([...sections, { classIndex, name: "", capacity: 40 }])
  const removeSection = (i: number) =>
    setSections(sections.filter((_, idx) => idx !== i))
  const updateSection = (i: number, field: string, value: any) => {
    const updated = [...sections]
    updated[i] = { ...updated[i], [field]: value }
    setSections(updated)
  }

  const addSubject = (classIndex: number) =>
    setSubjects([...subjects, { classIndex, name: "", code: "" }])
  const removeSubject = (i: number) =>
    setSubjects(subjects.filter((_, idx) => idx !== i))
  const updateSubject = (i: number, field: string, value: string) => {
    const updated = [...subjects]
    updated[i] = { ...updated[i], [field]: value }
    setSubjects(updated)
  }

  const addTeacher = () =>
    setTeachers([...teachers, { full_name: "", email: "", phone: "", password: "changeme123", subjectIndex: 0 }])
  const removeTeacher = (i: number) => {
    if (teachers.length > 1) setTeachers(teachers.filter((_, idx) => idx !== i))
  }
  const updateTeacher = (i: number, field: string, value: any) => {
    const updated = [...teachers]
    updated[i] = { ...updated[i], [field]: value }
    setTeachers(updated)
  }

  const handleNext = async () => {
    setSaving(true)
    setError("")
    try {
      if (step === 0) {
        if (!academicYear.name || !academicYear.start_date || !academicYear.end_date) {
          setError(t.errAcademic)
          setSaving(false)
          return
        }
        await academicService.academicYears.create(academicYear)
      } else if (step === 1) {
        const invalid = classes.find((c: any) => !c.name || !c.code)
        if (invalid) { setError(t.errClasses); setSaving(false); return }
        const ids: string[] = []
        for (const c of classes) {
          const res = await academicService.classes.create(c)
          ids.push(res.data.id)
        }
        setCreatedClassIds(ids)
        setSections(ids.map((_, i) => ({ classIndex: i, name: "A", capacity: 40 })))
        setSubjects(ids.map((_, i) => ({ classIndex: i, name: "", code: "" })))
      } else if (step === 2) {
        const invalid = sections.find((s: any) => !s.name)
        if (invalid) { setError(t.errSections); setSaving(false); return }
        for (const s of sections) {
          await academicService.sections.create({
            name: s.name,
            class_id: createdClassIds[s.classIndex],
            capacity: s.capacity,
          } as any)
        }
      } else if (step === 3) {
        const invalid = subjects.find((s: any) => !s.name || !s.code)
        if (invalid) { setError(t.errSubjects); setSaving(false); return }
        const ids: string[] = []
        for (const s of subjects) {
          const res = await academicService.subjects.create({
            name: s.name,
            code: s.code,
            class_id: createdClassIds[s.classIndex],
          } as any)
          ids.push(res.data.id)
        }
        setCreatedSubjectIds(ids)
        setTeachers(ids.length > 0 ? [{ full_name: "", email: "", phone: "", password: "changeme123", subjectIndex: 0 }] : [])
      } else if (step === 4) {
        const invalid = teachers.find((teacher: any) => !teacher.full_name || !teacher.email || !teacher.phone)
        if (invalid) { setError(t.errTeachers); setSaving(false); return }
        for (const teacher of teachers) {
          const res = await teacherService.create({
            full_name: teacher.full_name,
            email: teacher.email,
            phone: teacher.phone,
            password: teacher.password,
          } as any)
          const teacherId = res.data.id
          const subjectId = createdSubjectIds[teacher.subjectIndex]
          if (subjectId) {
            await teacherService.assignSubjects(teacherId, [subjectId])
          }
        }
      }
      setStep(step + 1)
    } catch (e: any) {
      setError(e?.response?.data?.detail || e?.message || t.errGeneric)
    }
    setSaving(false)
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-3xl mx-auto px-4">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">{t.title}</h1>
        <p className="text-gray-600 mb-6">{t.subtitle}</p>

        <div className="flex items-center gap-2 mb-8 overflow-x-auto pb-2">
          {STEPS.map((s, i) => (
            <div key={s.id} className="flex items-center gap-2 shrink-0">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                  i < step
                    ? "bg-green-500 text-white"
                    : i === step
                    ? "bg-indigo-600 text-white"
                    : "bg-gray-200 text-gray-500"
                }`}
              >
                {i < step ? "✓" : i + 1}
              </div>
              <span className={`text-sm ${i === step ? "font-semibold text-indigo-600" : "text-gray-500"}`}>
                {t[s.key]}
              </span>
              {i < STEPS.length - 1 && <span className="text-gray-300">—</span>}
            </div>
          ))}
        </div>

        <div className="bg-white rounded-lg shadow-sm border p-6 mb-6">
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded text-red-700 text-sm">{error}</div>
          )}

          {step === 5 && (
            <div className="text-center py-8">
              <div className="text-5xl mb-4">🎉</div>
              <h2 className="text-2xl font-bold text-gray-900 mb-2">{t.complete}</h2>
              <p className="text-gray-600 mb-6">
                {t.completeBody}
              </p>
              <button
                onClick={() => router.push("/admin/dashboard")}
                className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
              >
                {t.goDashboard}
              </button>
            </div>
          )}

          {step === 0 && (
            <div>
              <h2 className="text-lg font-semibold mb-4">{t.academicYear}</h2>
              <div className="space-y-4">
                <div>
                  <label htmlFor="setup-year-name" className="block text-sm font-medium text-gray-700 mb-1">{t.yearName}</label>
                  <input
                    id="setup-year-name"
                    type="text"
                    value={academicYear.name}
                    onChange={(e) => setAcademicYear({ ...academicYear, name: e.target.value })}
                    placeholder={t.hintYear}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="setup-start-date" className="block text-sm font-medium text-gray-700 mb-1">{t.startDate}</label>
                    <input
                      id="setup-start-date"
                      type="date"
                      value={academicYear.start_date}
                      onChange={(e) => setAcademicYear({ ...academicYear, start_date: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="setup-end-date" className="block text-sm font-medium text-gray-700 mb-1">{t.endDate}</label>
                    <input
                      id="setup-end-date"
                      type="date"
                      value={academicYear.end_date}
                      onChange={(e) => setAcademicYear({ ...academicYear, end_date: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold">{t.classes}</h2>
                <button onClick={addClass} className="text-sm text-indigo-600 hover:text-indigo-800 font-medium">
                  {t.addClass}
                </button>
              </div>
              <div className="space-y-3">
                {classes.map((c, i) => (
                  <div key={i} className="flex gap-3 items-end border-b pb-3">
                    <div className="flex-1">
                      <label htmlFor={`setup-class-${i}-name`} className="block text-xs text-gray-500 mb-1">{t.name}</label>
                      <input
                        id={`setup-class-${i}-name`}
                        type="text"
                        value={c.name}
                        onChange={(e) => updateClass(i, "name", e.target.value)}
                        placeholder={t.hintGrade}
                        className="w-full px-3 py-2 border rounded-lg text-sm"
                      />
                    </div>
                    <div className="w-24">
                      <label htmlFor={`setup-class-${i}-code`} className="block text-xs text-gray-500 mb-1">{t.code}</label>
                      <input
                        id={`setup-class-${i}-code`}
                        type="text"
                        value={c.code}
                        onChange={(e) => updateClass(i, "code", e.target.value)}
                        placeholder={t.hintCode}
                        className="w-full px-3 py-2 border rounded-lg text-sm"
                      />
                    </div>
                    <button
                      onClick={() => removeClass(i)}
                      className="text-red-500 hover:text-red-700 text-sm pb-2"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold">{t.sections}</h2>
                <div className="flex gap-2">
                  {createdClassIds.map((_, ci) => (
                    <button
                      key={ci}
                      onClick={() => addSection(ci)}
                      className="text-sm text-indigo-600 hover:text-indigo-800 font-medium"
                    >
                      {t.addSectionFor.replace("{name}", classes[ci]?.name || t.classFallback.replace("{n}", String(ci + 1)))}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-3">
                {sections.length === 0 && (
                  <p className="text-gray-500 text-sm">{t.emptySections}</p>
                )}
                {sections.map((s, i) => (
                  <div key={i} className="flex gap-3 items-end border-b pb-3">
                    <div className="w-40">
                      <span className="block text-xs text-gray-500 mb-1">{t.classLabel}</span>
                      <p className="text-sm text-gray-800 py-2">{classes[s.classIndex]?.name}</p>
                    </div>
                    <div className="flex-1">
                      <label htmlFor={`setup-section-${i}-name`} className="block text-xs text-gray-500 mb-1">{t.sectionName}</label>
                      <input
                        id={`setup-section-${i}-name`}
                        type="text"
                        value={s.name}
                        onChange={(e) => updateSection(i, "name", e.target.value)}
                        placeholder={t.hintSection}
                        className="w-full px-3 py-2 border rounded-lg text-sm"
                      />
                    </div>
                    <div className="w-24">
                      <label htmlFor={`setup-section-${i}-capacity`} className="block text-xs text-gray-500 mb-1">{t.capacity}</label>
                      <input
                        id={`setup-section-${i}-capacity`}
                        type="number"
                        value={s.capacity}
                        onChange={(e) => updateSection(i, "capacity", parseInt(e.target.value) || 0)}
                        className="w-full px-3 py-2 border rounded-lg text-sm"
                      />
                    </div>
                    <button
                      onClick={() => removeSection(i)}
                      className="text-red-500 hover:text-red-700 text-sm pb-2"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 3 && (
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold">{t.subjects}</h2>
                <div className="flex gap-2">
                  {createdClassIds.map((_, ci) => (
                    <button
                      key={ci}
                      onClick={() => addSubject(ci)}
                      className="text-sm text-indigo-600 hover:text-indigo-800 font-medium"
                    >
                      {t.addSubjectFor.replace("{name}", classes[ci]?.name || t.classFallback.replace("{n}", String(ci + 1)))}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-3">
                {subjects.length === 0 && (
                  <p className="text-gray-500 text-sm">{t.emptySubjects}</p>
                )}
                {subjects.map((s, i) => (
                  <div key={i} className="flex gap-3 items-end border-b pb-3">
                    <div className="w-36">
                      <span className="block text-xs text-gray-500 mb-1">{t.classLabel}</span>
                      <p className="text-sm text-gray-800 py-2">{classes[s.classIndex]?.name}</p>
                    </div>
                    <div className="flex-1">
                      <label htmlFor={`setup-subject-${i}-name`} className="block text-xs text-gray-500 mb-1">{t.subjectName}</label>
                      <input
                        id={`setup-subject-${i}-name`}
                        type="text"
                        value={s.name}
                        onChange={(e) => updateSubject(i, "name", e.target.value)}
                        placeholder={t.hintSubject}
                        className="w-full px-3 py-2 border rounded-lg text-sm"
                      />
                    </div>
                    <div className="w-24">
                      <label htmlFor={`setup-subject-${i}-code`} className="block text-xs text-gray-500 mb-1">{t.code}</label>
                      <input
                        id={`setup-subject-${i}-code`}
                        type="text"
                        value={s.code}
                        onChange={(e) => updateSubject(i, "code", e.target.value)}
                        placeholder={t.hintSubjectCode}
                        className="w-full px-3 py-2 border rounded-lg text-sm"
                      />
                    </div>
                    <button
                      onClick={() => removeSubject(i)}
                      className="text-red-500 hover:text-red-700 text-sm pb-2"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 4 && (
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold">{t.teachers}</h2>
                <button onClick={addTeacher} className="text-sm text-indigo-600 hover:text-indigo-800 font-medium">
                  {t.addTeacher}
                </button>
              </div>
              <div className="space-y-4">
                {teachers.map((tc, i) => (
                  <div key={i} className="border rounded-lg p-4">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-sm font-medium text-gray-700">{t.teacher.replace("{n}", String(i + 1))}</h3>
                      {teachers.length > 1 && (
                        <button onClick={() => removeTeacher(i)} className="text-red-500 hover:text-red-700 text-sm">
                          {t.remove}
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor={`setup-teacher-${i}-name`} className="block text-xs text-gray-500 mb-1">{t.fullName}</label>
                        <input
                          id={`setup-teacher-${i}-name`}
                          type="text"
                          value={tc.full_name}
                          onChange={(e) => updateTeacher(i, "full_name", e.target.value)}
                          placeholder={t.hintName}
                          className="w-full px-3 py-2 border rounded-lg text-sm"
                        />
                      </div>
                      <div>
                        <label htmlFor={`setup-teacher-${i}-email`} className="block text-xs text-gray-500 mb-1">{t.email}</label>
                        <input
                          id={`setup-teacher-${i}-email`}
                          type="email"
                          value={tc.email}
                          onChange={(e) => updateTeacher(i, "email", e.target.value)}
                          placeholder={t.hintEmail}
                          className="w-full px-3 py-2 border rounded-lg text-sm"
                        />
                      </div>
                      <div>
                        <label htmlFor={`setup-teacher-${i}-phone`} className="block text-xs text-gray-500 mb-1">{t.phone}</label>
                        <input
                          id={`setup-teacher-${i}-phone`}
                          type="tel"
                          value={tc.phone}
                          onChange={(e) => updateTeacher(i, "phone", e.target.value)}
                          placeholder="+251911234567"
                          className="w-full px-3 py-2 border rounded-lg text-sm"
                        />
                      </div>
                      <div>
                        <label htmlFor={`setup-teacher-${i}-password`} className="block text-xs text-gray-500 mb-1">{t.password}</label>
                        <input
                          id={`setup-teacher-${i}-password`}
                          type="text"
                          value={tc.password}
                          onChange={(e) => updateTeacher(i, "password", e.target.value)}
                          className="w-full px-3 py-2 border rounded-lg text-sm"
                        />
                      </div>
                    </div>
                    <div className="mt-3">
                      <label htmlFor={`setup-teacher-${i}-subject`} className="block text-xs text-gray-500 mb-1">{t.assignSubject}</label>
                      <select
                        id={`setup-teacher-${i}-subject`}
                        value={tc.subjectIndex}
                        onChange={(e) => updateTeacher(i, "subjectIndex", parseInt(e.target.value))}
                        className="w-full px-3 py-2 border rounded-lg text-sm"
                      >
                        {subjects.map((s, si) => (
                          <option key={si} value={si}>
                            {s.name} ({classes[s.classIndex]?.name})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {step < 5 && (
          <div className="flex justify-between">
            <button
              onClick={() => setStep(Math.max(0, step - 1))}
              disabled={step === 0}
              className="px-4 py-2 text-gray-600 border rounded-lg disabled:opacity-50"
            >
              {t.back}
            </button>
            <button
              onClick={handleNext}
              disabled={saving}
              className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? t.saving : t.next}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
