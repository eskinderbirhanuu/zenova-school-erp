"use client"

import { useState } from "react"
import Link from "next/link"
import { QRCodeSVG } from "qrcode.react"
import { CreditCard, Printer } from "lucide-react"
import type { AcademicYear, Student } from "@/types/api"
import { useApiQuery } from "@/hooks/use-api"
import api from "@/services/api"
import { useOptionalAuth } from "@/services/auth-context"
import { pick, useLang } from "@/lib/i18n"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

const COPY = {
  en: {
    previewButton: "Preview ID card",
    dialogTitle: "Student ID card preview",
    dialogDesc: "Check both sides before printing. Use the browser print dialog to print at card size or save as PDF.",
    loadingBranding: "Loading school branding…",
    brandingError: "School branding could not be loaded. Retry before printing.",
    retry: "Retry",
    schoolNameUnavailable: "School name unavailable",
    studentIdentification: "Student identification",
    photoAlt: "{name} student photo",
    photoUnavailable: "Photo not available",
    section: "Section {name}",
    validWhileEnrolled: "Valid while enrolled",
    statusLabel: "Status: {status}",
    unavailable: "Unavailable",
    admitted: "Admitted {date}",
    schoolFallback: "School",
    studentCard: "Student card",
    qrAria: "Student QR code",
    noQr: "No QR code is assigned to this student.",
    emergency: "Emergency: {value}",
    schoolPhone: "School: {value}",
    contactSchool: "Contact the school for assistance.",
    editDetails: "Edit student details",
    cancel: "Cancel",
    print: "Print / Save as PDF",
    logoAlt: "{name} logo",
  },
  am: {
    previewButton: "የመታወቂያ ካርድ ቅድመ እይታ",
    dialogTitle: "የተማሪ መታወቂያ ካርድ ቅድመ እይታ",
    dialogDesc: "ከማተምዎ በፊት ሁለቱንም ጎኖች ያረጋግጡ። በካርድ መጠን ለማተም ወይም እንደ PDF ለማስቀመጥ የአሳሽ ማተሚያ ንግግር ይጠቀሙ።",
    loadingBranding: "የትምህርት ቤት ምልክት በመጫን ላይ…",
    brandingError: "የትምህርት ቤት ምልክት መጫን አልተቻለም። ከማተም በፊት እንደገና ይሞክሩ።",
    retry: "እንደገና ሞክር",
    schoolNameUnavailable: "የትምህርት ቤት ስም አይገኝም",
    studentIdentification: "የተማሪ መለያ",
    photoAlt: "የ{name} የተማሪ ፎቶ",
    photoUnavailable: "ፎቶ አይገኝም",
    section: "ምድብ {name}",
    validWhileEnrolled: "በተማሪነት ጊዜ የሚሰራ",
    statusLabel: "ሁኔታ፦ {status}",
    unavailable: "አይገኝም",
    admitted: "የተቀበለበት {date}",
    schoolFallback: "ትምህርት ቤት",
    studentCard: "የተማሪ ካርድ",
    qrAria: "የተማሪ QR ኮድ",
    noQr: "ለዚህ ተማሪ QR ኮድ አልተመደበም።",
    emergency: "የአደጋ ጊዜ፦ {value}",
    schoolPhone: "ትምህርት ቤት፦ {value}",
    contactSchool: "ለእርዳታ ትምህርት ቤቱን ያግኙ።",
    editDetails: "የተማሪ ዝርዝር መረጃ አስተካክል",
    cancel: "ተወው",
    print: "አትም / እንደ PDF አስቀምጥ",
    logoAlt: "የ{name} አርማ",
  },
  om: {
    previewButton: "Durgoo Kaardii Eenyummeessaa",
    dialogTitle: "Durgoo Kaardii Eenyummeessaa Barataa",
    dialogDesc: "Maxxansuu dura lamaanuu mirkaneessi. Hanga kaardiitiin maxxansuuf yookaan PDF'n olkaa'uuf daayiloogii maxxansuu browserii fayyadami.",
    loadingBranding: "Mallattoo mana barumsaa fe'aa jira…",
    brandingError: "Mallattoo mana barumsaa fe'uu hin dandeenye. Maxxansuu dura irra deebi'ii yaali.",
    retry: "Irra deebi'ii yaali",
    schoolNameUnavailable: "Maqaan mana barumsaa hin argamu",
    studentIdentification: "Eenyummeessa Barataa",
    photoAlt: "Suuraa barataa {name}",
    photoUnavailable: "Suuraan hin jiru",
    section: "Ramaddii {name}",
    validWhileEnrolled: "Yeroo galmaa'atti hojjeta",
    statusLabel: "Haala: {status}",
    unavailable: "Hin argamu",
    admitted: "Fudhatame {date}",
    schoolFallback: "Mana barumsaa",
    studentCard: "Kaardii Barataa",
    qrAria: "Koodii QR barataa",
    noQr: "Barataa kanaaf koodiin QR hin ramadamne.",
    emergency: "Balaa: {value}",
    schoolPhone: "Mana barumsaa: {value}",
    contactSchool: "Gargaarsaaf mana barumsaa quunnamaa.",
    editDetails: "Bal'ina barataa gulaali",
    cancel: "Dhiisi",
    print: "Maxxansi / PDF'n Olkaa'i",
    logoAlt: "Asxaa {name}",
  },
  ti: {
    previewButton: "ቅድመ ትርኢት ካርድ መታወቂያ",
    dialogTitle: "ቅድመ ትርኢት ካርድ መታወቂያ ተማሃራይ",
    dialogDesc: "ቅድሚ ምሕታምካ ኽልቲኡ ገጻት ኣረጋግጽ። ብዓቐን ካርድ ንምሕታም ወይ ከም PDF ንምዕቃብ ናይ ብራውዘር ምሕታም ውይይት ተጠቐም።",
    loadingBranding: "ምልክት ቤት ትምህርቲ ይጽዕን ኣሎ…",
    brandingError: "ምልክት ቤት ትምህርቲ ክጽዓን ኣይከኣለን። ቅድሚ ምሕታምካ እንደገና ፈትን።",
    retry: "እንደገና ፈትን",
    schoolNameUnavailable: "ስም ቤት ትምህርቲ የለን",
    studentIdentification: "መለለዪ ተማሃራይ",
    photoAlt: "ስእሊ ተማሃራይ {name}",
    photoUnavailable: "ስእሊ የለን",
    section: "ክፍሊ {name}",
    validWhileEnrolled: "ኣብ ግዜ ምዝገባ ዝሰርሕ",
    statusLabel: "ኩነታት፡ {status}",
    unavailable: "ኣይርከብን",
    admitted: "ዝተቐበለ {date}",
    schoolFallback: "ቤት ትምህርቲ",
    studentCard: "ካርድ ተማሃራይ",
    qrAria: "ኮድ QR ተማሃራይ",
    noQr: "ንዚህ ተማሃራይ ኮድ QR ኣይተዋህበን።",
    emergency: "ህጹጽ፡ {value}",
    schoolPhone: "ቤት ትምህርቲ፡ {value}",
    contactSchool: "ንሓገዝ ንቤት ትምህርቲ ተወከስ።",
    editDetails: "ዝርዝር ተማሃራይ ኣስተኻኽል",
    cancel: "ሰርዝ",
    print: "ሕተም / ከም PDF ኣቐምጥ",
    logoAlt: "ኣርማ {name}",
  },
}

type Copy = typeof COPY.en

interface SchoolBranding {
  name?: string
  logo_url?: string | null
  address?: string | null
  phone?: string | null
  website?: string | null
}

interface StudentIdCardPreviewProps {
  student: Student
  qrUuid?: string
  editHref?: string
}

function fullName(student: Student) {
  return [student.first_name, student.middle_name, student.last_name].filter(Boolean).join(" ")
}

function CardLogo({ school, t }: { school: SchoolBranding | undefined; t: Copy }) {
  if (!school?.logo_url) {
    return (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/30 bg-white/10 text-xs font-semibold text-white">
        {school?.name?.slice(0, 1).toUpperCase() || "S"}
      </div>
    )
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={school.logo_url}
      alt={t.logoAlt.replace("{name}", school.name || t.schoolFallback)}
      className="h-9 w-9 shrink-0 rounded-full bg-white object-contain p-0.5"
    />
  )
}

function cardStatus(student: Student, t: Copy) {
  return student.status?.toLowerCase() === "active"
    ? t.validWhileEnrolled
    : t.statusLabel.replace("{status}", student.status || t.unavailable)
}

export function StudentIdCardPreview({ student, qrUuid, editHref }: StudentIdCardPreviewProps) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [open, setOpen] = useState(false)
  // Card preview and printing are ZENOVA Control-Center-only. Schools submit a
  // print request; only ZENOVA staff (superuser or ZENOVA_* role) see this.
  const auth = useOptionalAuth()
  const authRoles = auth?.user?.roles?.length ? auth.user.roles : [auth?.user?.role].filter(Boolean)
  const isControlCenterStaff = Boolean(auth?.user) && (
    Boolean((auth?.user as { is_superuser?: boolean } | undefined)?.is_superuser) ||
    authRoles.some((r) => String(r).toUpperCase().startsWith("ZENOVA_"))
  )
  const { data: school, isLoading: schoolLoading, error: schoolError, refetch } = useApiQuery<SchoolBranding>(
    ["schools", "me"],
    () => api.get("/schools/me"),
    { enabled: open },
  )
  const { data: academicYears } = useApiQuery<AcademicYear[]>(
    ["academic-years"],
    () => api.get("/academic-years"),
    { enabled: open && Boolean(student.academic_year_id) },
  )
  const academicYearName = academicYears?.find((year) => year.id === student.academic_year_id)?.name

  const printCards = () => {
    document.body.classList.add("student-id-card-printing")
    window.addEventListener("afterprint", () => {
      document.body.classList.remove("student-id-card-printing")
    }, { once: true })
    window.print()
  }

  if (!isControlCenterStaff) return null

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <CreditCard className="mr-2 h-4 w-4" />
        {t.previewButton}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92vh] max-w-5xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t.dialogTitle}</DialogTitle>
            <DialogDescription>
              {t.dialogDesc}
            </DialogDescription>
          </DialogHeader>

          {schoolLoading && (
            <p role="status" className="text-sm text-muted-foreground">{t.loadingBranding}</p>
          )}
          {Boolean(schoolError) && (
            <div role="alert" className="flex items-center justify-between gap-3 text-sm text-destructive">
              <p>{t.brandingError}</p>
              <Button variant="outline" size="sm" onClick={() => void refetch()}>{t.retry}</Button>
            </div>
          )}

          <div id="student-id-print-area" className="grid gap-5 py-2 md:grid-cols-2">
            <article className="student-id-print-side student-id-card-front relative flex aspect-[85.6/54] min-h-0 flex-col overflow-hidden rounded-xl border border-slate-700 bg-[#10243a] p-5 text-white shadow-lg">
              <div className="absolute inset-y-0 left-0 w-1.5 bg-[#3d78b5]" />
              <div className="flex items-center gap-3">
                <CardLogo school={school} t={t} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold tracking-wide">
                    {school?.name || t.schoolNameUnavailable}
                  </p>
                  <p className="text-[9px] uppercase tracking-[0.2em] text-slate-300">{t.studentIdentification}</p>
                </div>
              </div>

              <div className="mt-4 flex min-h-0 flex-1 items-center gap-4">
                {student.photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={student.photo_url}
                    alt={t.photoAlt.replace("{name}", fullName(student))}
                    className="h-24 w-[4.5rem] shrink-0 rounded-md border border-white/30 bg-white/10 object-cover"
                  />
                ) : (
                  <div className="flex h-24 w-[4.5rem] shrink-0 items-center justify-center rounded-md border border-dashed border-white/40 px-1 text-center text-[9px] text-slate-300">
                    {t.photoUnavailable}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="break-words text-lg font-semibold leading-tight">{fullName(student)}</p>
                  <p className="mt-2 font-mono text-xs tracking-wide text-slate-200">{student.student_id}</p>
                  <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-300">
                    {student.grade_name && <span>{student.grade_name}</span>}
                    {student.section_name && <span>{t.section.replace("{name}", student.section_name)}</span>}
                    {academicYearName && <span>{academicYearName}</span>}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-end justify-between border-t border-white/20 pt-2 text-[9px] text-slate-300">
                <span>{cardStatus(student, t)}</span>
                {student.admission_date && <span>{t.admitted.replace("{date}", student.admission_date)}</span>}
              </div>
            </article>

            <article className="student-id-print-side student-id-card-back relative flex aspect-[85.6/54] min-h-0 flex-col items-center justify-between overflow-hidden rounded-xl border border-slate-200 bg-[#f5f7fa] p-5 text-slate-800 shadow-lg">
              <div className="flex w-full items-center justify-between gap-3">
                <p className="truncate text-xs font-semibold">{school?.name || t.schoolFallback}</p>
                <span className="shrink-0 text-[9px] uppercase tracking-[0.18em] text-slate-500">{t.studentCard}</span>
              </div>
              {qrUuid ? (
                <div className="rounded-md bg-white p-2" aria-label={t.qrAria}>
                  <QRCodeSVG value={qrUuid} size={76} level="M" />
                </div>
              ) : (
                <p className="text-center text-[10px] text-slate-500">
                  {t.noQr}
                </p>
              )}
              <div className="w-full space-y-1 border-t border-slate-300 pt-2 text-center text-[9px] leading-tight text-slate-600">
                {student.emergency_contact && <p>{t.emergency.replace("{value}", student.emergency_contact)}</p>}
                {school?.phone && <p>{t.schoolPhone.replace("{value}", school.phone)}</p>}
                {school?.address && <p>{school.address}</p>}
                {school?.website && <p>{school.website}</p>}
                {!student.emergency_contact && !school?.phone && !school?.address && !school?.website && (
                  <p>{t.contactSchool}</p>
                )}
              </div>
            </article>
          </div>

          <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
            {editHref ? (
              <Button variant="ghost" asChild>
                <Link href={editHref}>{t.editDetails}</Link>
              </Button>
            ) : <span />}
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <DialogClose asChild>
                <Button variant="outline">{t.cancel}</Button>
              </DialogClose>
              <Button onClick={printCards} disabled={schoolLoading || Boolean(schoolError)}>
                <Printer className="mr-2 h-4 w-4" />
                {t.print}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
