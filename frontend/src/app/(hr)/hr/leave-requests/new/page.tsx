"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useCreateLeaveRequest } from "@/hooks/queries"
import { Button } from "@/components/ui/button"
import { Loader2 } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "New Leave Request",
    staffMember: "Staff Member",
    selectStaff: "Select staff",
    leaveType: "Leave Type",
    selectLeaveType: "Select leave type",
    days: "days",
    paid: "Paid",
    unpaid: "Unpaid",
    startDate: "Start Date",
    endDate: "End Date",
    reason: "Reason",
    cancel: "Cancel",
    submit: "Submit",
    requiredFields: "Please fill in all required fields",
    createFailed: "Failed to create leave request",
  },
  am: {
    heading: "አዲስ የፈቃድ ጥያቄ",
    staffMember: "ሰራተኛ",
    selectStaff: "ሰራተኛ ይምረጡ",
    leaveType: "የፈቃድ ዓይነት",
    selectLeaveType: "የፈቃድ ዓይነት ይምረጡ",
    days: "ቀናት",
    paid: "የተከፈለ",
    unpaid: "ያልተከፈለ",
    startDate: "የመጀመሪያ ቀን",
    endDate: "የመጨረሻ ቀን",
    reason: "ምክንያት",
    cancel: "ሰርዝ",
    submit: "አስገባ",
    requiredFields: "እባክዎ ሁሉንም አስፈላጊ መስኮች ይሙሉ",
    createFailed: "የፈቃድ ጥያቄ መፍጠር አልተሳካም",
  },
  om: {
    heading: "Gaaffii Boqonnaa Haaraa",
    staffMember: "Hojjetaa",
    selectStaff: "Hojjetaa filadhu",
    leaveType: "Gosa Boqonnaa",
    selectLeaveType: "Gosa boqonnaa filadhu",
    days: "guyyaa",
    paid: "Kaffalame",
    unpaid: "Hin Kaffalamne",
    startDate: "Guyyaa Jalqabaa",
    endDate: "Guyyaa Xumuraa",
    reason: "Sababa",
    cancel: "Haqi",
    submit: "Galchi",
    requiredFields: "Maaloo dirreewwan barbaachisoo hunda guutaa",
    createFailed: "Gaaffii boqonnaa uumuu hin dandeenye",
  },
  ti: {
    heading: "ሓድሽ ሕቶ ፈቃድ",
    staffMember: "ሰራሕተኛ",
    selectStaff: "ሰራሕተኛ ምረጽ",
    leaveType: "ዓይነት ፈቃድ",
    selectLeaveType: "ዓይነት ፈቃድ ምረጽ",
    days: "መዓልታት",
    paid: "ዝተኸፍለ",
    unpaid: "ዘይተኸፍለ",
    startDate: "መጀመርታ ዕለት",
    endDate: "መወዳእታ ዕለት",
    reason: "ምኽንያት",
    cancel: "ሰርዝ",
    submit: "ኣቕርብ",
    requiredFields: "በጃኹም ኩሎም ኣድለይቲ መስኮታት ምልኡ",
    createFailed: "ሕቶ ፈቃድ ምፍጣር ኣይተዓወተን",
  },
}

export default function NewLeaveRequestPage() {
  const router = useRouter()
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [leaveTypes, setLeaveTypes] = useState<any[]>([])
  const [staffProfiles, setStaffProfiles] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const { mutateAsync: createLeaveRequest, isPending: saving } = useCreateLeaveRequest()

  const [form, setForm] = useState({
    staff_profile_id: "",
    leave_type_id: "",
    start_date: "",
    end_date: "",
    reason: "",
  })

  useEffect(() => {
    Promise.all([
      (async () => {
        const res = await import("@/services/api").then((m: any) => m.default.get("/staff"))
        return res.data || []
      })(),
      fetch("/api/v1/leave-types").then((r: any) => r.json()),
    ]).then(([staff, types]) => {
      setStaffProfiles(staff || [])
      setLeaveTypes(types || [])
    }).finally(() => setLoading(false))
  }, [])

  const handleSubmit = async () => {
    if (!form.staff_profile_id || !form.leave_type_id || !form.start_date || !form.end_date) {
      setError(t.requiredFields)
      return
    }
    setError("")
    try {
      await createLeaveRequest({
        staff_profile_id: form.staff_profile_id,
        leave_type_id: form.leave_type_id,
        start_date: form.start_date,
        end_date: form.end_date,
        reason: form.reason || undefined,
      } as any)
      router.push("/hr/leave-requests")
    } catch (e: any) {
      setError(e?.response?.data?.detail || t.createFailed)
    }
  }

  if (loading) {
    return <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin" /></div>
  }

  return (
    <div className="max-w-lg mx-auto py-8 px-4">
      <h1 className="text-2xl font-bold mb-6">{t.heading}</h1>

      {error && <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded text-sm text-red-700">{error}</div>}

      <div className="bg-white rounded-lg shadow-sm border p-6 space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t.staffMember} *</label>
          <select value={form.staff_profile_id}
            onChange={(e) => setForm({ ...form, staff_profile_id: e.target.value })}
            className="w-full px-3 py-2 border rounded-lg text-sm">
            <option value="">{t.selectStaff}</option>
            {staffProfiles.map((s: any) => (
              <option key={s.id || s.user_id} value={s.id || s.user_id}>{s.full_name || s.name || s.email}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t.leaveType} *</label>
          <select value={form.leave_type_id}
            onChange={(e) => setForm({ ...form, leave_type_id: e.target.value })}
            className="w-full px-3 py-2 border rounded-lg text-sm">
            <option value="">{t.selectLeaveType}</option>
            {leaveTypes.map((lt: any) => (
              <option key={lt.id} value={lt.id}>{lt.name} ({lt.default_days} {t.days}) {lt.is_paid ? t.paid : t.unpaid}</option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{t.startDate} *</label>
            <input type="date" value={form.start_date}
              onChange={(e) => setForm({ ...form, start_date: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{t.endDate} *</label>
            <input type="date" value={form.end_date}
              onChange={(e) => setForm({ ...form, end_date: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg text-sm" />
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t.reason}</label>
          <textarea value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
            className="w-full px-3 py-2 border rounded-lg text-sm" rows={3} />
        </div>
      </div>

      <div className="flex justify-end gap-3 mt-6">
        <Button variant="outline" onClick={() => router.back()}>{t.cancel}</Button>
        <Button onClick={handleSubmit} disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : null}
          {t.submit}
        </Button>
      </div>
    </div>
  )
}
