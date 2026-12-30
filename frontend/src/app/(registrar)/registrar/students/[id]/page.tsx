"use client"

import { useState } from "react"
import { useParams } from "next/navigation"
import { StatusBadge } from "@/components/ui/status-badge"
import { GenericDetailCard } from "@/components/ui/generic-detail-card"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useStudent } from "@/hooks/queries"
import api from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { QrCode, CreditCard, CheckCircle } from "lucide-react"
import { StudentIdCardPreview } from "@/components/students/student-id-card-preview"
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
  const [qrUuid, setQrUuid] = useState("")
  const [nfcUid, setNfcUid] = useState("")
  const [nfcStatus, setNfcStatus] = useState("")

  const generateQr = async () => {
    try {
      const res = await api.post(`/students/${id}/generate-qr`)
      setQrUuid(res.data.uuid)
      toast({ title: t.qrGenerated })
    } catch { toast({ title: t.qrFailed, variant: "destructive" }) }
  }

  const assignNfc = async () => {
    if (!nfcUid.trim()) { toast({ title: t.enterNfc, variant: "destructive" }); return }
    try {
      const res = await api.post(`/students/${id}/assign-nfc?card_uid=${encodeURIComponent(nfcUid.trim())}`)
      setNfcStatus(t.nfcStatus.replace("{uid}", res.data.card_uid).replace("{status}", String(res.data.status)))
      toast({ title: t.nfcAssigned })
    } catch (err: any) { toast({ title: err.response?.data?.detail || t.nfcFailed, variant: "destructive" }) }
  }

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
      <StudentIdCardPreview
        student={student}
        qrUuid={qrUuid}
        editHref={`/registrar/students/${id}/edit`}
      />
      <Card>
        <CardHeader><CardTitle className="text-lg flex items-center gap-2"><QrCode className="h-5 w-5" />{t.qrTitle}</CardTitle></CardHeader>
        <CardContent className="flex items-center gap-4">
          <Button onClick={generateQr} variant="outline" size="sm"><QrCode className="mr-2 h-4 w-4" />{t.generateQr}</Button>
          {qrUuid && <span className="text-xs font-mono text-green-600 flex items-center gap-1"><CheckCircle className="h-3 w-3" />{qrUuid}</span>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-lg flex items-center gap-2"><CreditCard className="h-5 w-5" />{t.nfcTitle}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-3">
            <input placeholder={t.enterNfc} value={nfcUid}
              onChange={e => setNfcUid(e.target.value)}
              className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm w-64" />
            <Button onClick={assignNfc} variant="outline" size="sm"><CreditCard className="mr-2 h-4 w-4" />{t.assign}</Button>
          </div>
          {nfcStatus && <span className="text-xs text-green-600 flex items-center gap-1"><CheckCircle className="h-3 w-3" />{nfcStatus}</span>}
        </CardContent>
      </Card>
    </div>
  )
}
