"use client"

import { useParams } from "next/navigation"
import { StatusBadge } from "@/components/ui/status-badge"
import { GenericDetailCard } from "@/components/ui/generic-detail-card"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { useStudent } from "@/hooks/queries"
import { FileText, DownloadCloud } from "lucide-react"
import Link from "next/link"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    qrGenerated: "QR code generated",
    qrFailed: "Failed to generate QR",
    enterNfc: "Enter NFC card UID",
    nfcAssignedStatus: "Assigned: {uid} ({status})",
    nfcAssigned: "NFC card assigned",
    nfcFailed: "Failed to assign NFC",
    student: "Student",
    studentId: "Student ID",
    firstName: "First Name",
    middleName: "Middle Name",
    lastName: "Last Name",
    gender: "Gender",
    dob: "Date of Birth",
    nationality: "Nationality",
    bloodGroup: "Blood Group",
    emergencyContact: "Emergency Contact",
    status: "Status",
    academicInfo: "Academic Info",
    grade: "Grade",
    notAssigned: "Not assigned",
    section: "Section",
    stream: "Stream",
    medicalNotes: "Medical Notes",
    transcript: "Transcript",
    viewTranscript: "View Transcript",
    qrCode: "QR Code",
    generate: "Generate",
    nfcCard: "NFC Card",
    nfcUidPlaceholder: "NFC UID",
    assign: "Assign",
  },
  am: {
    qrGenerated: "QR ኮድ ተፈጥሯል",
    qrFailed: "QR መፍጠር አልተሳካም",
    enterNfc: "የNFC ካርድ UID ያስገቡ",
    nfcAssignedStatus: "ተመድቧል: {uid} ({status})",
    nfcAssigned: "የNFC ካርድ ተመድቧል",
    nfcFailed: "NFC መመደብ አልተሳካም",
    student: "ተማሪ",
    studentId: "የተማሪ መታወቂያ",
    firstName: "የመጀመሪያ ስም",
    middleName: "የአባት ስም",
    lastName: "የአያት ስም",
    gender: "ጾታ",
    dob: "የትውልድ ቀን",
    nationality: "ዜግነት",
    bloodGroup: "የደም ዓይነት",
    emergencyContact: "የአደጋ ጊዜ ግንኙነት",
    status: "ሁኔታ",
    academicInfo: "የትምህርት መረጃ",
    grade: "ክፍል",
    notAssigned: "አልተመደበም",
    section: "ክፍልፍል",
    stream: "የትምህርት ዘርፍ",
    medicalNotes: "የህክምና ማስታወሻ",
    transcript: "የውጤት ዝርዝር",
    viewTranscript: "የውጤት ዝርዝር ይመልከቱ",
    qrCode: "QR ኮድ",
    generate: "ፍጠር",
    nfcCard: "NFC ካርድ",
    nfcUidPlaceholder: "NFC UID",
    assign: "መድብ",
  },
  om: {
    qrGenerated: "Koodiin QR uumameera",
    qrFailed: "QR uumuu hin milkoofne",
    enterNfc: "UID kaardii NFC galchi",
    nfcAssignedStatus: "Ramadameera: {uid} ({status})",
    nfcAssigned: "Kaardiin NFC ramadameera",
    nfcFailed: "NFC ramaduu hin milkoofne",
    student: "Barataa",
    studentId: "Eenyummaa Barataa",
    firstName: "Maqaa Jalqabaa",
    middleName: "Maqaa Abbaa",
    lastName: "Maqaa Akaakayyuu",
    gender: "Saala",
    dob: "Guyyaa Dhalootaa",
    nationality: "Lammummaa",
    bloodGroup: "Gosa Dhiigaa",
    emergencyContact: "Quunnamtii Balaa",
    status: "Haala",
    academicInfo: "Odeeffannoo Barnootaa",
    grade: "Kutaa",
    notAssigned: "Hin ramadamne",
    section: "Kutaa xiqqaa",
    stream: "Damee Barnootaa",
    medicalNotes: "Yaadannoo Fayyaa",
    transcript: "Waraqaa Qabxii",
    viewTranscript: "Waraqaa Qabxii Ilaali",
    qrCode: "Koodii QR",
    generate: "Uumi",
    nfcCard: "Kaardii NFC",
    nfcUidPlaceholder: "NFC UID",
    assign: "Ramadi",
  },
  ti: {
    qrGenerated: "ኮድ QR ተፈጢሩ",
    qrFailed: "QR ምፍጣር ኣይተኻእለን",
    enterNfc: "UID ናይ ካርድ NFC ኣእቱ",
    nfcAssignedStatus: "ተመዲቡ: {uid} ({status})",
    nfcAssigned: "ካርድ NFC ተመዲቡ",
    nfcFailed: "NFC ምምዳብ ኣይተኻእለን",
    student: "ተማሃራይ",
    studentId: "መለለዪ ተማሃራይ",
    firstName: "ቀዳማይ ስም",
    middleName: "ስም ኣቦ",
    lastName: "ስም ስድራቤት",
    gender: "ጾታ",
    dob: "ዕለት ልደት",
    nationality: "ዜግነት",
    bloodGroup: "ዓይነት ደም",
    emergencyContact: "ርክብ ኣደጋ ግዜ",
    status: "ኩነታት",
    academicInfo: "መረዳእታ ትምህርቲ",
    grade: "ደረጃ",
    notAssigned: "ኣይተመዲበን",
    section: "ምድብ",
    stream: "ዘርፍ ትምህርቲ",
    medicalNotes: "ማስታወሻ ሕክምና",
    transcript: "ዝርዝር ውጤት",
    viewTranscript: "ዝርዝር ውጤት ርአ",
    qrCode: "ኮድ QR",
    generate: "ፍጠር",
    nfcCard: "ካርድ NFC",
    nfcUidPlaceholder: "NFC UID",
    assign: "መድብ",
  },
}

export default function AdminStudentDetailPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const params = useParams()
  const id = params.studentId as string
  const { data: student, isLoading, error: fetchError } = useStudent(id)
  const requestNote = lang === "am"
    ? "የQR ማተምና የNFC ካርድ መመደብ የሚደረገው በZENOVA ኮንትሮል ሴንተር ማተሚያ ቡድን ብቻ ነው።"
    : "QR printing and NFC card assignment are done only by the ZENOVA Control Center print desk."

  if (!student) {
    return <GenericDetailCard title={t.student} backHref="/admin/students" loading={isLoading} error={fetchError?.toString() || ""} fields={[]} />
  }

  return (
    <div className="space-y-6">
      <GenericDetailCard
        title={`${student.first_name} ${student.last_name}`}
        backHref="/admin/students"
        loading={isLoading}
        fields={[
          { label: t.studentId, value: <span className="font-mono text-xs text-muted-foreground">{student.student_id}</span> },
          { label: t.firstName, value: student.first_name },
          { label: t.middleName, value: student.middle_name },
          { label: t.lastName, value: student.last_name },
          { label: t.gender, value: student.gender },
          { label: t.dob, value: student.date_of_birth },
          { label: t.nationality, value: student.nationality },
          { label: t.bloodGroup, value: student.blood_group },
          { label: t.emergencyContact, value: student.emergency_contact },
          { label: t.status, value: <StatusBadge status={student.status} /> },
        ]}
        sections={[
          {
            title: t.academicInfo,
            fields: [
              { label: t.grade, value: student.grade_id || t.notAssigned },
              { label: t.section, value: student.section_id || "\u2014" },
              { label: t.stream, value: (student as any).stream || "\u2014" },
              { label: t.medicalNotes, value: student.medical_notes || "\u2014" },
            ],
          },
        ]}
      />

      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">{requestNote}</p>
          <div className="flex gap-2">
            <Link href="/registrar/qr"><Button variant="outline" size="sm">{lang === "am" ? "QR ማተም ይጠይቁ" : "Request QR print"}</Button></Link>
            <Link href="/registrar/nfc"><Button variant="outline" size="sm">{lang === "am" ? "NFC ካርድ ይጠይቁ" : "Request NFC card"}</Button></Link>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2"><FileText className="h-4 w-4" />{t.transcript}</CardTitle>
          </CardHeader>
          <CardContent>
            <Link href={`/admin/students/${id}/transcript`}>
              <Button variant="outline" size="sm" className="w-full"><DownloadCloud className="mr-2 h-4 w-4" />{t.viewTranscript}</Button>
            </Link>
          </CardContent>
        </Card>

      </div>
    </div>
  )
}
