"use client"

import { useParams } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { StatusBadge } from "@/components/ui/status-badge"
import { Button } from "@/components/ui/button"
import { Printer, Download, Loader2 } from "lucide-react"
import { useStudentTranscript } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    noData: "No transcript data available for this student.",
    title: "Academic Transcript",
    print: "Print",
    semester: "Semester",
    subject: "Subject",
    average: "Average",
    grade: "Grade",
    studentName: "Student Name",
    studentId: "Student ID",
    currentClass: "Current Class",
    gradeHistory: "Grade History",
    cumulativeAverage: "Cumulative Average",
    cumulativeGrade: "Cumulative Grade",
    noSemesters: "No graded semesters on record.",
    averageLabel: "Average:",
    percentage: "Percentage",
  },
  am: {
    noData: "ለዚህ ተማሪ የውጤት ካርድ መረጃ የለም።",
    title: "የትምህርት ውጤት ካርድ",
    print: "አትም",
    semester: "ሴምስተር",
    subject: "ትምህርት አይነት",
    average: "አማካይ",
    grade: "ውጤት",
    studentName: "የተማሪ ስም",
    studentId: "የተማሪ መታወቂያ",
    currentClass: "አሁን ያለው ክፍል",
    gradeHistory: "የውጤት ታሪክ",
    cumulativeAverage: "አጠቃላይ አማካይ",
    cumulativeGrade: "አጠቃላይ ውጤት",
    noSemesters: "በመዝገብ ውስጥ ውጤት ያለው ሴምስተር የለም።",
    averageLabel: "አማካይ፡",
    percentage: "መቶኛ",
  },
  om: {
    noData: "Barataa kanaaf daataan kaardii bu'aa hin jiru.",
    title: "Kaardii Bu'aa Barnootaa",
    print: "Maxxansi",
    semester: "Simistira",
    subject: "Barnoota",
    average: "Giddu-galeessa",
    grade: "Qabxii",
    studentName: "Maqaa Barataa",
    studentId: "ID Barataa",
    currentClass: "Kutaa Ammaa",
    gradeHistory: "Seenaa Qabxii",
    cumulativeAverage: "Giddu-galeessa Waliigalaa",
    cumulativeGrade: "Qabxii Waliigalaa",
    noSemesters: "Galmee keessatti simistira qabxii qabu hin jiru.",
    averageLabel: "Giddu-galeessa:",
    percentage: "Dhibbeentaa",
  },
  ti: {
    noData: "ንዚ ተማሃራይ ዝርዝር ውጤት የለን።",
    title: "ዝርዝር ውጤት ትምህርቲ",
    print: "ሕተም",
    semester: "ሴሜስተር",
    subject: "ትምህርቲ",
    average: "ማእከላይ",
    grade: "ውጤት",
    studentName: "ስም ተማሃራይ",
    studentId: "መለለዪ ተማሃራይ",
    currentClass: "ክፍሊ ሕጂ",
    gradeHistory: "ታሪኽ ውጤት",
    cumulativeAverage: "ማእከላይ ጠቕላላ",
    cumulativeGrade: "ውጤት ጠቕላላ",
    noSemesters: "ኣብ መዝገብ ውጤት ዘለዎ ሴሜስተር የለን።",
    averageLabel: "ማእከላይ:",
    percentage: "መቶኛ",
  },
}

export default function StudentTranscriptPage() {
  const params = useParams()
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: transcript, isLoading: loading } = useStudentTranscript(params.studentId as string)

  if (loading) {
    return <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin" /></div>
  }

  if (!transcript) {
    return (
      <Card><CardContent className="py-12 text-center text-gray-500">
        {t.noData}
      </CardContent></Card>
    )
  }

  const gradeColor = (pct: number) =>
    pct >= 80 ? "text-green-600" : pct >= 60 ? "text-blue-600" : pct >= 50 ? "text-amber-600" : "text-red-600"

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t.title}</h1>
          <p className="text-gray-600">{transcript.student_name} — {transcript.student_id}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="h-4 w-4 mr-1" /> {t.print}
          </Button>
          <Button variant="outline" onClick={() => {
            const rows = [[t.semester, t.subject, t.average, t.grade]]
            transcript.semesters.forEach((s: any) =>
              s.subjects.forEach((sub: any) =>
                rows.push([s.semester_name, sub.subject, String(sub.average), sub.grade])
              )
            )
            const csv = rows.map((r: any) => r.join(",")).join("\n")
            const blob = new Blob([csv], { type: "text/csv" })
            const url = URL.createObjectURL(blob)
            const a = document.createElement("a")
            a.href = url; a.download = `transcript_${transcript.student_id}.csv`; a.click()
            URL.revokeObjectURL(url)
          }}>
            <Download className="h-4 w-4 mr-1" /> CSV
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-6 space-y-2">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-gray-500">{t.studentName}</p>
              <p className="font-medium">{transcript.student_name}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500">{t.studentId}</p>
              <p className="font-medium">{transcript.student_id}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500">{t.currentClass}</p>
              <p className="font-medium">{transcript.class}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500">{t.gradeHistory}</p>
              <p className="font-medium">{transcript.grade_history?.join(" → ") || transcript.class}</p>
            </div>
          </div>
          <div className="flex gap-4 pt-4 border-t mt-4">
            <div className="text-center px-6 py-3 bg-indigo-50 rounded-lg">
              <p className="text-sm text-gray-500">{t.cumulativeAverage}</p>
              <p className={`text-2xl font-bold ${gradeColor(transcript.cumulative_average)}`}>
                {transcript.cumulative_average}%
              </p>
            </div>
            <div className="text-center px-6 py-3 bg-indigo-50 rounded-lg">
              <p className="text-sm text-gray-500">{t.cumulativeGrade}</p>
              <p className="text-2xl font-bold text-indigo-600">{transcript.cumulative_grade}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {transcript.semesters.length === 0 ? (
        <Card><CardContent className="py-8 text-center text-gray-500">{t.noSemesters}</CardContent></Card>
      ) : (
        transcript.semesters.map((sem: any, si: number) => (
          <Card key={si}>
            <CardHeader className="pb-2">
              <CardTitle className="text-lg flex items-center justify-between">
                <span>{sem.semester_name}</span>
                <span className="text-sm font-normal flex items-center gap-2">
                  {t.averageLabel} <span className={`font-bold ${gradeColor(sem.overall_percentage)}`}>{sem.overall_percentage}%</span>
                  <StatusBadge status={sem.overall_grade} />
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-gray-500">
                    <th className="text-left py-2 font-medium">{t.subject}</th>
                    <th className="text-center py-2 font-medium">{t.average}</th>
                    <th className="text-center py-2 font-medium">{t.percentage}</th>
                    <th className="text-center py-2 font-medium">{t.grade}</th>
                  </tr>
                </thead>
                <tbody>
                  {sem.subjects.map((sub: any, i: number) => (
                    <tr key={i} className="border-b last:border-0">
                      <td className="py-2 font-medium">{sub.subject}</td>
                      <td className="py-2 text-center">{sub.average}</td>
                      <td className={`py-2 text-center font-semibold ${gradeColor(sub.percentage)}`}>{sub.percentage}%</td>
                      <td className="py-2 text-center"><StatusBadge status={sub.grade} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  )
}
