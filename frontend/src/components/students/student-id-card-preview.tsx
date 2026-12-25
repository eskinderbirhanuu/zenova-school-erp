"use client"

import { useState } from "react"
import Link from "next/link"
import { QRCodeSVG } from "qrcode.react"
import { CreditCard, Printer } from "lucide-react"
import type { AcademicYear, Student } from "@/types/api"
import { useApiQuery } from "@/hooks/use-api"
import api from "@/services/api"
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

function CardLogo({ school }: { school: SchoolBranding | undefined }) {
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
      alt={`${school.name || "School"} logo`}
      className="h-9 w-9 shrink-0 rounded-full bg-white object-contain p-0.5"
    />
  )
}

function cardStatus(student: Student) {
  return student.status?.toLowerCase() === "active"
    ? "Valid while enrolled"
    : `Status: ${student.status || "Unavailable"}`
}

export function StudentIdCardPreview({ student, qrUuid, editHref }: StudentIdCardPreviewProps) {
  const [open, setOpen] = useState(false)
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

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <CreditCard className="mr-2 h-4 w-4" />
        Preview ID card
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92vh] max-w-5xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Student ID card preview</DialogTitle>
            <DialogDescription>
              Check both sides before printing. Use the browser print dialog to print at card size or save as PDF.
            </DialogDescription>
          </DialogHeader>

          {schoolLoading && (
            <p role="status" className="text-sm text-muted-foreground">Loading school branding…</p>
          )}
          {Boolean(schoolError) && (
            <div role="alert" className="flex items-center justify-between gap-3 text-sm text-destructive">
              <p>School branding could not be loaded. Retry before printing.</p>
              <Button variant="outline" size="sm" onClick={() => void refetch()}>Retry</Button>
            </div>
          )}

          <div id="student-id-print-area" className="grid gap-5 py-2 md:grid-cols-2">
            <article className="student-id-print-side student-id-card-front relative flex aspect-[85.6/54] min-h-0 flex-col overflow-hidden rounded-xl border border-slate-700 bg-[#10243a] p-5 text-white shadow-lg">
              <div className="absolute inset-y-0 left-0 w-1.5 bg-[#3d78b5]" />
              <div className="flex items-center gap-3">
                <CardLogo school={school} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold tracking-wide">
                    {school?.name || "School name unavailable"}
                  </p>
                  <p className="text-[9px] uppercase tracking-[0.2em] text-slate-300">Student identification</p>
                </div>
              </div>

              <div className="mt-4 flex min-h-0 flex-1 items-center gap-4">
                {student.photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={student.photo_url}
                    alt={`${fullName(student)} student photo`}
                    className="h-24 w-[4.5rem] shrink-0 rounded-md border border-white/30 bg-white/10 object-cover"
                  />
                ) : (
                  <div className="flex h-24 w-[4.5rem] shrink-0 items-center justify-center rounded-md border border-dashed border-white/40 px-1 text-center text-[9px] text-slate-300">
                    Photo not available
                  </div>
                )}
                <div className="min-w-0">
                  <p className="break-words text-lg font-semibold leading-tight">{fullName(student)}</p>
                  <p className="mt-2 font-mono text-xs tracking-wide text-slate-200">{student.student_id}</p>
                  <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-300">
                    {student.grade_name && <span>{student.grade_name}</span>}
                    {student.section_name && <span>Section {student.section_name}</span>}
                    {academicYearName && <span>{academicYearName}</span>}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-end justify-between border-t border-white/20 pt-2 text-[9px] text-slate-300">
                <span>{cardStatus(student)}</span>
                {student.admission_date && <span>Admitted {student.admission_date}</span>}
              </div>
            </article>

            <article className="student-id-print-side student-id-card-back relative flex aspect-[85.6/54] min-h-0 flex-col items-center justify-between overflow-hidden rounded-xl border border-slate-200 bg-[#f5f7fa] p-5 text-slate-800 shadow-lg">
              <div className="flex w-full items-center justify-between gap-3">
                <p className="truncate text-xs font-semibold">{school?.name || "School"}</p>
                <span className="shrink-0 text-[9px] uppercase tracking-[0.18em] text-slate-500">Student card</span>
              </div>
              {qrUuid ? (
                <div className="rounded-md bg-white p-2" aria-label="Student QR code">
                  <QRCodeSVG value={qrUuid} size={76} level="M" />
                </div>
              ) : (
                <p className="text-center text-[10px] text-slate-500">
                  No QR code is assigned to this student.
                </p>
              )}
              <div className="w-full space-y-1 border-t border-slate-300 pt-2 text-center text-[9px] leading-tight text-slate-600">
                {student.emergency_contact && <p>Emergency: {student.emergency_contact}</p>}
                {school?.phone && <p>School: {school.phone}</p>}
                {school?.address && <p>{school.address}</p>}
                {school?.website && <p>{school.website}</p>}
                {!student.emergency_contact && !school?.phone && !school?.address && !school?.website && (
                  <p>Contact the school for assistance.</p>
                )}
              </div>
            </article>
          </div>

          <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
            {editHref ? (
              <Button variant="ghost" asChild>
                <Link href={editHref}>Edit student details</Link>
              </Button>
            ) : <span />}
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <DialogClose asChild>
                <Button variant="outline">Cancel</Button>
              </DialogClose>
              <Button onClick={printCards} disabled={schoolLoading || Boolean(schoolError)}>
                <Printer className="mr-2 h-4 w-4" />
                Print / Save as PDF
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
