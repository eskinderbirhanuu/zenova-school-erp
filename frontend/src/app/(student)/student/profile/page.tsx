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
      toast({ title: res.data.reused ? "Digital ID QR ready" : "QR issued for your ID card" })
      window.location.reload()
    } catch (err: any) {
      toast({ title: err.response?.data?.detail || "Could not issue a QR right now", variant: "destructive" })
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="My Profile" />
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          <span className="ml-2 text-muted-foreground">Loading…</span>
        </div>
      </div>
    )
  }

  if (error || !profile) {
    return (
      <div className="space-y-6">
        <PageHeader title="My Profile" />
        <EmptyState
          variant="error"
          title="No student profile linked"
          description="This account is not linked to a student record yet. Ask the registrar to link your account, then reload."
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader title="My Profile" description="Your personal details and digital ID card." />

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
                <span>{profile.grade_id ? `Grade ${profile.grade_id}` : "Class not assigned"}</span>
              </div>
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                <span>
                  {profile.admission_date
                    ? `Enrolled ${new Date(profile.admission_date).toLocaleDateString()}`
                    : "Enrollment date not set"}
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
                <BadgeCheck className="h-5 w-5" /> Digital ID Card
              </CardTitle>
              <CardDescription>
                Show this QR at the gate, library or cafeteria scanner. Carry the printed card when asked.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="mx-auto w-full max-w-sm rounded-xl border bg-card p-4 shadow-sm" style={{ aspectRatio: "85 / 54" }}>
                <div className="flex h-full flex-col justify-between">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Student</p>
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
                    <span>{profile.status === "active" ? "Valid student identity" : `Status: ${profile.status || "unknown"}`}</span>
                    <span className="font-medium">ZENOVA</span>
                  </div>
                </div>
              </div>
              {!profile.qr_uuid && (
                <div className="mt-4 text-center">
                  <Button variant="outline" onClick={issueQr}>
                    <QrCode className="mr-2 h-4 w-4" /> Get my QR code
                  </Button>
                  <p className="mt-1 text-xs text-muted-foreground">One QR per student — it is reused once issued.</p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-5 w-5" />
                Personal Information
              </CardTitle>
              <CardDescription>Your personal details</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2 text-sm">
                <div>
                  <span className="text-muted-foreground">First Name</span>
                  <p className="font-medium">{profile.first_name}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Last Name</span>
                  <p className="font-medium">{profile.last_name}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Email</span>
                  <p className="font-medium">{profile.email || "Not set"}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Phone</span>
                  <p className="font-medium">{profile.phone || "Not set"}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Date of Birth</span>
                  <p className="font-medium">
                    {profile.date_of_birth ? new Date(profile.date_of_birth).toLocaleDateString() : "Not set"}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Gender</span>
                  <p className="font-medium capitalize">{profile.gender || "Not set"}</p>
                </div>
                <div className="md:col-span-2">
                  <span className="text-muted-foreground">Address</span>
                  <p className="font-medium">{profile.address || "Not set"}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
