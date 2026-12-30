"use client"

import { useMemo } from "react"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import { StatusBadge } from "@/components/ui/status-badge"
import { EmptyState } from "@/components/ui/empty-state"
import { QRCodeCanvas } from "qrcode.react"
import api from "@/services/api"
import { useQuery } from "@tanstack/react-query"
import { toast } from "@/hooks/use-toast"
import {
  User,
  Mail,
  Phone,
  Hash,
  School,
  Calendar,
  Loader2,
  BadgeCheck,
  QrCode,
} from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    myProfile: "My Profile",
    profileDescription: "Your personal details and digital ID card.",
    loading: "Loading…",
    noProfileTitle: "No student profile linked",
    noProfileDesc: "This account is not linked to a student record yet. Ask the registrar to link your account, then reload.",
    gradeLabel: "Grade {grade}",
    classNotAssigned: "Class not assigned",
    enrolled: "Enrolled {date}",
    enrollmentNotSet: "Enrollment date not set",
    digitalIdCard: "Digital ID Card",
    digitalIdDesc: "Show this QR at the gate, library or cafeteria scanner. Carry the printed card when asked.",
    student: "Student",
    validIdentity: "Valid student identity",
    statusLabel: "Status: {status}",
    unknown: "unknown",
    getQr: "Get my QR code",
    qrHint: "One QR per student — it is reused once issued.",
    personalInfo: "Personal Information",
    personalDetails: "Your personal details",
    firstName: "First Name",
    lastName: "Last Name",
    email: "Email",
    phone: "Phone",
    dob: "Date of Birth",
    gender: "Gender",
    address: "Address",
    notSet: "Not set",
    qrReady: "Digital ID QR ready",
    qrIssued: "QR issued for your ID card",
    qrFailed: "Could not issue a QR right now",
  },
  am: {
    myProfile: "የእኔ መገለጫ",
    profileDescription: "የግል ዝርዝሮችዎ እና የዲጂታል መታወቂያ ካርድዎ።",
    loading: "በመጫን ላይ…",
    noProfileTitle: "የተማሪ መገለጫ አልተገናኘም",
    noProfileDesc: "ይህ መለያ እስካሁን ከተማሪ መዝገብ ጋር አልተገናኘም። ሬጅስትራሩ መለያዎን እንዲያገናኝ ይጠይቁ፣ ከዚያ እንደገና ይጫኑ።",
    gradeLabel: "ክፍል {grade}",
    classNotAssigned: "ክፍል አልተመደበም",
    enrolled: "የተመዘገበበት {date}",
    enrollmentNotSet: "የምዝገባ ቀን አልተዘጋጀም",
    digitalIdCard: "ዲጂታል መታወቂያ ካርድ",
    digitalIdDesc: "ይህን QR በበሩ፣ በቤተ መጻሕፍት ወይም በካፊቴሪያ ስካነር ያሳዩ። ሲጠየቁ የታተመውን ካርድ ይያዙ።",
    student: "ተማሪ",
    validIdentity: "ትክክለኛ የተማሪ መታወቂያ",
    statusLabel: "ሁኔታ፡ {status}",
    unknown: "ያልታወቀ",
    getQr: "QR ኮዴኔ አግኝ",
    qrHint: "አንድ QR ለአንድ ተማሪ — ከተሰጠ በኋላ እንደገና ይጠቀማል።",
    personalInfo: "የግል መረጃ",
    personalDetails: "የእርስዎ የግል ዝርዝሮች",
    firstName: "የመጀመሪያ ስም",
    lastName: "የአያት ስም",
    email: "ኢሜይል",
    phone: "ስልክ",
    dob: "የትውልድ ቀን",
    gender: "ጾታ",
    address: "አድራሻ",
    notSet: "አልተዘጋጀም",
    qrReady: "የዲጂታል መታወቂያ QR ዝግጁ ነው",
    qrIssued: "QR ለመታወቂያ ካርድዎ ተሰጥቷል",
    qrFailed: "አሁን QR መስጠት አልተቻለም",
  },
  om: {
    myProfile: "Eenyummeessa Koo",
    profileDescription: "Odeeffannoo dhuunfaa kee fi kaardii eenyummaa dijitaalaa.",
    loading: "Fe'aa jira…",
    noProfileTitle: "Eenyummeessi barataa hin hidhamne",
    noProfileDesc: "Herregaan kun ammaaf galmee barataa hin hidhamne. Galmeessaan herrega kee akka hidhu gaafadhu, sana booda irra deebi'ii fe'i.",
    gradeLabel: "Kutaa {grade}",
    classNotAssigned: "Kutaan hin ramadamne",
    enrolled: "Galmaa'e {date}",
    enrollmentNotSet: "Guyyaan galmee hin qindeeffamne",
    digitalIdCard: "Kaardii Eenyummaa Dijitaalaa",
    digitalIdDesc: "QR kana karaa balbalaa, mana kitaabaa yookaan iskaanarii kafiteeriyaa agarsiisi. Yeroo gaafatamtu kaardii maxxanfame qabi.",
    student: "Barataa",
    validIdentity: "Eenyummaa barataa sirrii",
    statusLabel: "Haala: {status}",
    unknown: "hin beekamne",
    getQr: "Koodii QR koo argadhu",
    qrHint: "QR tokko barataa tokkoof — yeroo kenname booda irra deebi'amee tajaajilama.",
    personalInfo: "Odeeffannoo Dhuunfaa",
    personalDetails: "Bal'ina odeeffannoo dhuunfaa kee",
    firstName: "Maqaa Jalqabaa",
    lastName: "Maqaa Akaakayyuu",
    email: "Imeelii",
    phone: "Bilbila",
    dob: "Guyyaa Dhalootaa",
    gender: "Saala",
    address: "Teessoo",
    notSet: "Hin qindeeffamne",
    qrReady: "QR eenyummaa dijitaalaa qophii dha",
    qrIssued: "QR kaardii eenyummaa keetiif kennameera",
    qrFailed: "Amma QR kennuu hin dandeenye",
  },
  ti: {
    myProfile: "መግለጺየይ",
    profileDescription: "ዝርዝር ብሕታዊ ሓበሬታኹምን ዲጂታል ካርድ መንነትኹምን።",
    loading: "ይጽዐን ኣሎ…",
    noProfileTitle: "መግለጺ ተማሃራይ ኣይተሓሓዘን",
    noProfileDesc: "እዚ ሕሳብ እዚ ክሳብ ሕጂ ምስ መዝገብ ተማሃራይ ኣይተሓሓዘን። እቲ ምዝገባይ ሕሳብኩም ክሕሓዞ ሕተትዎ፣ ደሓር መልስኹም ጽዓኑ።",
    gradeLabel: "ክፍሊ {grade}",
    classNotAssigned: "ክፍሊ ኣይተመደበን",
    enrolled: "ዝተመዝገበሉ {date}",
    enrollmentNotSet: "ዕለት ምዝገባ ኣይተወሰነትን",
    digitalIdCard: "ዲጂታል ካርድ መንነት",
    digitalIdDesc: "ነዚ QR ኣብ ልዕሊ ደገ፡ ኣብ ቤት መጻሕፍቲ ወይ ኣብ ስካነር ካፊቴርያ ኣርእዩ። ምስ ተሓተትኩም እቲ ዝተሓተመ ካርድ ሓዙ።",
    student: "ተማሃራይ",
    validIdentity: "ቅኑዕ መንነት ተማሃራይ",
    statusLabel: "ኩነታት፡ {status}",
    unknown: "ዘይፍለጥ",
    getQr: "ኮድ QR ኣግኙ",
    qrHint: "ሓደ QR ንሓደ ተማሃራይ — ምስ ተወሃበ መልሲ ይጥቀመሉ።",
    personalInfo: "ብሕታዊ ሓበሬታ",
    personalDetails: "ዝርዝር ብሕታዊ ሓበሬታኹም",
    firstName: "ቀዳማይ ስም",
    lastName: "ናይ ስድራ ስም",
    email: "ኢሜይል",
    phone: "ተሌፎን",
    dob: "ዕለት ልደት",
    gender: "ጾታ",
    address: "ኣድራሻ",
    notSet: "ኣይተወሰነትን",
    qrReady: "QR ዲጂታል መንነት ዝግጁ እዩ",
    qrIssued: "QR ንካርድ መንነትኹም ተወሃበ",
    qrFailed: "ሕጂ QR ምሃብ ኣይተኻእለን",
  },
}

interface MyStudentProfile {
  id: string
  student_id: string
  first_name: string
  middle_name?: string | null
  last_name: string
  email?: string | null
  phone?: string | null
  date_of_birth?: string
  gender?: string
  address?: string | null
  grade_id?: string | null
  section_id?: string | null
  status?: string
  admission_date?: string
  photo_url?: string | null
  qr_uuid?: string | null
}

/**
 * Student self-service profile. Real data only: GET /students/me returns the
 * record linked to this account (404 with a clear message when none is linked —
 * no mock fallback in a production page).
 */
export default function StudentProfile() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: profile, isLoading, error } = useQuery<MyStudentProfile>({
    queryKey: ["students", "me"],
    queryFn: async () => {
      const res = await api.get("/students/me")
      return res.data
    },
    retry: false,
  })

  const fullName = useMemo(() => {
    if (!profile) return ""
    return [profile.first_name, profile.middle_name, profile.last_name].filter(Boolean).join(" ")
  }, [profile])

  const issueQr = async () => {
    try {
      const res = await api.post("/students/me/qr")
      toast({ title: res.data.reused ? t.qrReady : t.qrIssued })
      window.location.reload()
    } catch (err: any) {
      toast({ title: err.response?.data?.detail || t.qrFailed, variant: "destructive" })
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title={t.myProfile} />
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          <span className="ml-2 text-muted-foreground">{t.loading}</span>
        </div>
      </div>
    )
  }

  if (error || !profile) {
    return (
      <div className="space-y-6">
        <PageHeader title={t.myProfile} />
        <EmptyState
          variant="error"
          title={t.noProfileTitle}
          description={t.noProfileDesc}
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t.myProfile} description={t.profileDescription} />

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="md:col-span-1">
          <CardContent className="flex flex-col items-center pt-6">
            <div className="flex h-24 w-24 items-center justify-center rounded-full bg-primary/10 mb-4 overflow-hidden">
              {profile.photo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={profile.photo_url} alt={fullName} className="h-full w-full object-cover" />
              ) : (
                <User className="h-12 w-12 text-primary" />
              )}
            </div>
            <h2 className="text-xl font-bold text-center">{fullName}</h2>
            <div className="flex items-center gap-1 mt-1">
              <Hash className="h-3 w-3 text-muted-foreground" />
              <span className="text-sm text-muted-foreground font-mono">{profile.student_id}</span>
            </div>
            <div className="mt-2">
              <StatusBadge status={profile.status || "active"} />
            </div>
            <div className="mt-4 w-full space-y-2 text-sm">
              {profile.email && (
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                  <span className="truncate">{profile.email}</span>
                </div>
              )}
              {profile.phone && (
                <div className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-muted-foreground" />
                  <span>{profile.phone}</span>
                </div>
              )}
              <div className="flex items-center gap-2">
                <School className="h-4 w-4 text-muted-foreground" />
                <span>{profile.grade_id ? t.gradeLabel.replace("{grade}", profile.grade_id) : t.classNotAssigned}</span>
              </div>
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                <span>
                  {profile.admission_date
                    ? t.enrolled.replace("{date}", new Date(profile.admission_date).toLocaleDateString())
                    : t.enrollmentNotSet}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="md:col-span-2 space-y-6">
          {/* Digital ID card (front) — CR80 proportions, solid surface, print-friendly */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BadgeCheck className="h-5 w-5" /> {t.digitalIdCard}
              </CardTitle>
              <CardDescription>
                {t.digitalIdDesc}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="mx-auto w-full max-w-sm rounded-xl border bg-card p-4 shadow-sm" style={{ aspectRatio: "85 / 54" }}>
                <div className="flex h-full flex-col justify-between">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{t.student}</p>
                      <p className="truncate text-sm font-bold leading-tight">{fullName}</p>
                      <p className="font-mono text-xs text-muted-foreground">{profile.student_id}</p>
                    </div>
                    <div className="shrink-0 rounded-md bg-white p-1">
                      {profile.qr_uuid ? (
                        <QRCodeCanvas value={profile.qr_uuid} size={72} level="M" includeMargin={false} />
                      ) : (
                        <div className="flex h-[72px] w-[72px] items-center justify-center rounded border border-dashed text-muted-foreground">
                          <QrCode className="h-6 w-6" />
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-end justify-between text-[11px] text-muted-foreground">
                    <span>{profile.status === "active" ? t.validIdentity : t.statusLabel.replace("{status}", profile.status || t.unknown)}</span>
                    <span className="font-medium">ZENOVA</span>
                  </div>
                </div>
              </div>
              {!profile.qr_uuid && (
                <div className="mt-4 text-center">
                  <Button variant="outline" onClick={issueQr}>
                    <QrCode className="mr-2 h-4 w-4" /> {t.getQr}
                  </Button>
                  <p className="mt-1 text-xs text-muted-foreground">{t.qrHint}</p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-5 w-5" />
                {t.personalInfo}
              </CardTitle>
              <CardDescription>{t.personalDetails}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2 text-sm">
                <div>
                  <span className="text-muted-foreground">{t.firstName}</span>
                  <p className="font-medium">{profile.first_name}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">{t.lastName}</span>
                  <p className="font-medium">{profile.last_name}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">{t.email}</span>
                  <p className="font-medium">{profile.email || t.notSet}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">{t.phone}</span>
                  <p className="font-medium">{profile.phone || t.notSet}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">{t.dob}</span>
                  <p className="font-medium">
                    {profile.date_of_birth ? new Date(profile.date_of_birth).toLocaleDateString() : t.notSet}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">{t.gender}</span>
                  <p className="font-medium capitalize">{profile.gender || t.notSet}</p>
                </div>
                <div className="md:col-span-2">
                  <span className="text-muted-foreground">{t.address}</span>
                  <p className="font-medium">{profile.address || t.notSet}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
