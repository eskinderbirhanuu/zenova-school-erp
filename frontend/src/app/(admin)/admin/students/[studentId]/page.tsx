"use client"

import { useState } from "react"
import { useParams } from "next/navigation"
import { StatusBadge } from "@/components/ui/status-badge"
import { GenericDetailCard } from "@/components/ui/generic-detail-card"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { useStudent } from "@/hooks/queries"
import api from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { QrCode, CreditCard, CheckCircle, FileText, DownloadCloud } from "lucide-react"
import Link from "next/link"
import { StudentIdCardPreview } from "@/components/students/student-id-card-preview"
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
      setNfcStatus(t.nfcAssignedStatus.replace("{uid}", String(res.data.card_uid)).replace("{status}", String(res.data.status)))
      toast({ title: t.nfcAssigned })
    } catch (err: any) { toast({ title: err.response?.data?.detail || t.nfcFailed, variant: "destructive" }) }
  }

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

      <StudentIdCardPreview student={student} qrUuid={qrUuid} />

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

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2"><QrCode className="h-5 w-5" />{t.qrCode}</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center gap-4">
            <Button onClick={generateQr} variant="outline" size="sm"><QrCode className="mr-2 h-4 w-4" />{t.generate}</Button>
            {qrUuid && <span className="text-xs font-mono text-green-600 flex items-center gap-1"><CheckCircle className="h-3 w-3" />{qrUuid}</span>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2"><CreditCard className="h-5 w-5" />{t.nfcCard}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-3">
              <input placeholder={t.nfcUidPlaceholder} value={nfcUid}
                onChange={e => setNfcUid(e.target.value)}
                className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm w-full" />
              <Button onClick={assignNfc} variant="outline" size="sm">{t.assign}</Button>
            </div>
            {nfcStatus && <span className="text-xs text-green-600 flex items-center gap-1"><CheckCircle className="h-3 w-3" />{nfcStatus}</span>}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
