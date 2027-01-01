"use client"

import { useParams } from "next/navigation"
import Link from "next/link"
import { StatusBadge } from "@/components/ui/status-badge"
import { GenericDetailCard } from "@/components/ui/generic-detail-card"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { useStudent } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    qrGenerated: "QR code generated",
    qrFailed: "Failed to generate QR",
    enterNfc: "Enter NFC card UID",
    nfcStatus: "Assigned: {uid} ({status})",
    nfcAssigned: "NFC card assigned",
    nfcFailed: "Failed to assign NFC",
    student: "Student",
    notFound: "Student not found",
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
    qrTitle: "QR Code",
    generateQr: "Generate QR",
    nfcTitle: "NFC Card",
    assign: "Assign",
  },
  am: {
    qrGenerated: "QR ኮድ ተፈጥሯል",
    qrFailed: "QR መፍጠር አልተሳካም",
    enterNfc: "የNFC ካርድ UID ያስገቡ",
    nfcStatus: "ተመድቧል: {uid} ({status})",
    nfcAssigned: "NFC ካርድ ተመድቧል",
    nfcFailed: "NFC መመደብ አልተሳካም",
    student: "ተማሪ",
    notFound: "ተማሪ አልተገኘም",
    studentId: "የተማሪ መለያ",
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
    section: "ምድብ",
    stream: "የትምህርት ዘርፍ",
    medicalNotes: "የህክምና ማስታወሻ",
    qrTitle: "QR ኮድ",
    generateQr: "QR ፍጠር",
    nfcTitle: "NFC ካርድ",
    assign: "መድብ",
  },
  om: {
    qrGenerated: "Koodiin QR uumameera",
    qrFailed: "QR uumuu hin dandeenye",
    enterNfc: "UID kaardii NFC galchi",
    nfcStatus: "Ramadameera: {uid} ({status})",
    nfcAssigned: "Kaardii NFC ramadameera",
    nfcFailed: "NFC ramaduu hin dandeenye",
    student: "Barataa",
    notFound: "Barataan hin argamne",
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
    section: "Ramaddii",
    stream: "Damee Barnootaa",
    medicalNotes: "Yaadannoo Fayyaa",
    qrTitle: "Koodii QR",
    generateQr: "QR Uumi",
    nfcTitle: "Kaardii NFC",
    assign: "Ramadi",
  },
  ti: {
    qrGenerated: "QR ኮድ ተፈጢሩ",
    qrFailed: "QR ምፍጣር ኣይተዓወተን",
    enterNfc: "UID ካርድ NFC ኣእቱ",
    nfcStatus: "ተመዲቡ: {uid} ({status})",
    nfcAssigned: "ካርድ NFC ተመዲቡ",
    nfcFailed: "NFC ምምዳብ ኣይተዓወተን",
    student: "ተማሪ",
    notFound: "ተማሪ ኣይተረኽበን",
    studentId: "መለያ ተማሪ",
    firstName: "ቀዳማይ ስም",
    middleName: "ኣቦ ስም",
    lastName: "ኣቦ ኣቦ ስም",
    gender: "ጾታ",
    dob: "ዕለት ልደት",
    nationality: "ዜግነት",
    bloodGroup: "ዓይነት ደም",
    emergencyContact: "ናይ ህጹጽ ኩነታት መራኸቢ",
    status: "ኩነታት",
    academicInfo: "ትምህርታዊ ሓበሬታ",
    grade: "ደረጃ",
    notAssigned: "ኣይተመደበን",
    section: "ምድብ",
    stream: "ዓይነት ትምህርቲ",
    medicalNotes: "ሕክምናዊ መዝገብ",
    qrTitle: "QR ኮድ",
    generateQr: "QR ፍጠር",
    nfcTitle: "ካርድ NFC",
    assign: "ምደብ",
  },
}

export default function StudentDetailPage() {
  const params = useParams()
  const id = params.id as string
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: student, isLoading, error } = useStudent(id)
  const requestNote = lang === "am"
    ? "የQR ማተምና የNFC ካርድ መመደብ የሚደረገው በZENOVA ኮንትሮል ሴንተር ማተሚያ ቡድን ብቻ ነው።"
    : "QR printing and NFC card assignment are done only by the ZENOVA Control Center print desk."

  if (!student) {
    return <GenericDetailCard title={t.student} backHref="/registrar/students" loading={isLoading} error={error ? t.notFound : ""} fields={[]} />
  }

  return (
    <div className="space-y-6">
      <GenericDetailCard
        title={`${student.first_name} ${student.last_name}`}
        backHref="/registrar/students"
        editHref={`/registrar/students/${id}/edit`}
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
              { label: t.grade, value: student.grade_name || t.notAssigned },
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
    </div>
  )
}
