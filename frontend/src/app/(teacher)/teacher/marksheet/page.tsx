"use client"

import { useState } from "react"
import { useClasses, useSections, useSubjects, useMarksheet } from "@/hooks/queries"
import { Loader2, Download } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "Consolidated Mark Sheet",
    subheading: "View all student exam results for a subject across exams.",
    exportCsv: "Export CSV",
    class: "Class",
    subject: "Subject",
    section: "Section",
    selectClass: "Select class",
    selectSubject: "Select subject",
    selectSection: "Select section",
    sectionLabel: "Section:",
    studentsCount: "{count} students",
    examsCount: "{count} exams",
    noExams: "No exams found for this subject.",
    student: "Student",
    avg: "Avg",
    csvStudentId: "Student ID",
    csvName: "Name",
    csvAverage: "Average",
    prompt: "Select a class, subject, and section to view the mark sheet.",
  },
  am: {
    heading: "የተዋሃደ የውጤት ሰነድ",
    subheading: "ለአንድ ትምህርት አይነት በፈተናዎች ላይ የተማሪዎችን ውጤቶች በሙሉ ይመልከቱ።",
    exportCsv: "CSV አውጣ",
    class: "ክፍል",
    subject: "ትምህርት አይነት",
    section: "ክፍልፍል",
    selectClass: "ክፍል ይምረጡ",
    selectSubject: "ትምህርት አይነት ይምረጡ",
    selectSection: "ክፍልፍል ይምረጡ",
    sectionLabel: "ክፍልፍል፦",
    studentsCount: "{count} ተማሪዎች",
    examsCount: "{count} ፈተናዎች",
    noExams: "ለዚህ ትምህርት አይነት ፈተና አልተገኘም።",
    student: "ተማሪ",
    avg: "አማካይ",
    csvStudentId: "የተማሪ መታወቂያ",
    csvName: "ስም",
    csvAverage: "አማካይ",
    prompt: "የውጤት ሰነዱን ለማየት ክፍል፣ ትምህርት አይነት እና ክፍልፍል ይምረጡ።",
  },
  om: {
    heading: "Waraqaa Qabxii Walitti Qabame",
    subheading: "Bu'aa qormaata barattootaa barnoota tokkoof qormaata hunda keessatti ilaali.",
    exportCsv: "CSV Baasi",
    class: "Kutaa",
    subject: "Barnoota",
    section: "Kutaa xiqqaa",
    selectClass: "Kutaa filadhu",
    selectSubject: "Barnoota filadhu",
    selectSection: "Kutaa xiqqaa filadhu",
    sectionLabel: "Kutaa xiqqaa:",
    studentsCount: "barattoota {count}",
    examsCount: "qormaata {count}",
    noExams: "Barnoota kanaaf qormaanni hin argamne.",
    student: "Barataa",
    avg: "Giddugala",
    csvStudentId: "Eenyummaa Barataa",
    csvName: "Maqaa",
    csvAverage: "Giddugala",
    prompt: "Waraqaa qabxii ilaaluuf kutaa, barnoota fi kutaa xiqqaa filadhu.",
  },
  ti: {
    heading: "ዝተዘዋውረ ወረቐት ውጤት",
    subheading: "ናይ ሓደ ትምህርቲ ኩሎም ውጤታት ተማሃሮ ኣብ ፈተናታት ርአ።",
    exportCsv: "CSV ኣውጽእ",
    class: "ክፍሊ",
    subject: "ትምህርቲ",
    section: "ሴክሽን",
    selectClass: "ክፍሊ ምረጽ",
    selectSubject: "ትምህርቲ ምረጽ",
    selectSection: "ሴክሽን ምረጽ",
    sectionLabel: "ሴክሽን:",
    studentsCount: "{count} ተማሃሮ",
    examsCount: "{count} ፈተናታት",
    noExams: "ንዚ ትምህርቲ ፈተና ኣይተረኽበን።",
    student: "ተማሃራይ",
    avg: "ኣማካይ",
    csvStudentId: "መንነት ተማሃራይ",
    csvName: "ስም",
    csvAverage: "ኣማካይ",
    prompt: "ወረቐት ውጤት ንምርኣይ ክፍሊ፣ ትምህርቲን ሴክሽንን ምረጽ።",
  },
}

export default function MarkSheetPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [selectedClass, setSelectedClass] = useState("")
  const [selectedSubject, setSelectedSubject] = useState("")
  const [selectedSection, setSelectedSection] = useState("")
  const { data: classesData, isLoading: loadingClasses } = useClasses()
  const { data: sectionsData, isLoading: loadingSections } = useSections({})
  const { data: subjectsData } = useSubjects(selectedClass ? { class_id: selectedClass } : {})
  const { data: marksheet, isLoading: fetching } = useMarksheet(selectedSubject, selectedSection)
  const marksheetData = marksheet as any

  const classes = classesData || []
  const sections = sectionsData || []
  const subjects = subjectsData || []
  const loading = loadingClasses || loadingSections

  const exportCSV = () => {
    if (!marksheetData) return
    const headers = [t.csvStudentId, t.csvName, ...marksheetData.exams.map((e: any) => e.name), t.csvAverage]
    const rows = marksheetData.students.map((s: any) => [
      s.student_id,
      s.full_name,
      ...marksheetData.exams.map((e: any) => s.results[e.id] ?? ""),
      s.average ?? "",
    ])
    const csv = [headers.join(","), ...rows.map((r: any) => r.join(","))].join("\n")
    const blob = new Blob([csv], { type: "text/csv" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url; a.download = "marksheet.csv"; a.click()
    URL.revokeObjectURL(url)
  }

  if (loading) {
    return <div className="flex items-center justify-center min-h-[60vh]"><Loader2 className="h-8 w-8 animate-spin" /></div>
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t.heading}</h1>
          <p className="text-gray-600">{t.subheading}</p>
        </div>
        {marksheetData && (
          <button onClick={exportCSV} className="flex items-center gap-2 px-4 py-2 bg-gray-100 rounded-lg text-sm hover:bg-gray-200">
            <Download className="h-4 w-4" /> {t.exportCsv}
          </button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t.class}</label>
          <select value={selectedClass} onChange={(e) => { setSelectedClass(e.target.value); setSelectedSubject("") }}
            className="w-full px-3 py-2 border rounded-lg text-sm">
            <option value="">{t.selectClass}</option>
            {classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t.subject}</label>
          <select value={selectedSubject} onChange={(e) => setSelectedSubject(e.target.value)}
            className="w-full px-3 py-2 border rounded-lg text-sm">
            <option value="">{t.selectSubject}</option>
            {subjects.map((s: any) => <option key={s.id} value={s.id}>{s.name} ({s.code})</option>)}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t.section}</label>
          <select value={selectedSection} onChange={(e) => setSelectedSection(e.target.value)}
            className="w-full px-3 py-2 border rounded-lg text-sm">
            <option value="">{t.selectSection}</option>
            {sections.filter((s: any) => !selectedClass || s.class_id === selectedClass).map((s: any) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
      </div>

      {fetching && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
        </div>
      )}

      {marksheetData && !fetching && (
        <>
          <p className="text-sm text-gray-500">
            {t.sectionLabel} <strong>{marksheetData.section_name}</strong> — {t.studentsCount.replace("{count}", String(marksheetData.students.length))}, {t.examsCount.replace("{count}", String(marksheetData.exams.length))}
          </p>

          {marksheetData.exams.length === 0 ? (
            <div className="text-center py-12 text-gray-500">{t.noExams}</div>
          ) : (
            <div className="overflow-x-auto border rounded-lg">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-gray-50">
                    <th className="p-2 border-b text-left text-gray-600 sticky left-0 bg-gray-50 w-10">#</th>
                    <th className="p-2 border-b text-left text-gray-600 sticky left-10 bg-gray-50 min-w-[180px]">{t.student}</th>
                    {marksheetData.exams.map((e: any) => (
                      <th key={e.id} className="p-2 border-b text-center text-gray-600 min-w-[80px]">
                        <div className="text-xs font-medium">{e.name}</div>
                        <div className="text-[10px] text-gray-400">/{e.max_score}</div>
                      </th>
                    ))}
                    <th className="p-2 border-b text-center text-gray-600 min-w-[60px]">{t.avg}</th>
                  </tr>
                </thead>
                <tbody>
                  {marksheetData.students.map((s: any, i: number) => (
                    <tr key={s.id} className={i % 2 === 0 ? "bg-white" : "bg-gray-50/50"}>
                      <td className="p-2 border-b text-gray-500 text-xs sticky left-0 bg-inherit">{i + 1}</td>
                      <td className="p-2 border-b font-medium sticky left-10 bg-inherit">{s.full_name}</td>
                      {marksheetData.exams.map((e: any) => {
                        const score = s.results[e.id]
                        return (
                          <td key={e.id} className={`p-2 border-b text-center ${score === null || score === undefined ? "text-gray-300" : ""}`}>
                            {score !== null && score !== undefined ? score : "—"}
                          </td>
                        )
                      })}
                      <td className={`p-2 border-b text-center font-semibold ${
                        s.average !== null ? (s.average >= 50 ? "text-green-600" : "text-red-600") : "text-gray-300"
                      }`}>
                        {s.average !== null ? s.average : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {!selectedSubject && !selectedSection && !fetching && !marksheetData && (
        <div className="text-center py-16 text-gray-500">{t.prompt}</div>
      )}
    </div>
  )
}
