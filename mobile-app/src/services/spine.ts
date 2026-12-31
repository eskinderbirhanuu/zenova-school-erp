import { apiGet, apiPost } from "./api"

/** One period of the shared school-day spine. */
export interface PeriodRow {
  entry_id: string
  period_number: number
  start_time: string
  end_time: string
  status: "past" | "current" | "next" | "upcoming"
  subject: string
  teacher_name: string
  section_name: string
  class_name: string
  room: string
}

export interface PeriodSummary {
  total: number
  past: number
  current: PeriodRow | null
  next: PeriodRow | null
}

export interface TimetableToday {
  date: string
  periods: PeriodRow[]
  summary: PeriodSummary
}

export interface DirectorOverview {
  hero: { school_name: string; academic_year: string | null; semester: string | null; date: string }
  totals: Record<string, number>
  attendance_today_pct: number
  gradebooks_complete_pct: number
  alerts: { kind: string; message: string; severity: string; link: string }[]
}

export interface SchoolDayGrid {
  date: string
  sections: { section_id: string; section_name: string }[]
  periods: {
    period_number: number
    start_time: string
    end_time: string
    status: string
    sections: { section_id: string; section_name: string; subject: string; teacher_name: string; room: string }[]
  }[]
}

export interface AttendanceSection {
  section_id: string
  section_name: string
  present: number
  late: number
  absent: number
  total: number
  pct: number
}

export interface AtRiskStudent {
  student_id: string
  name: string
  section: string
  attendance_pct: number
  behavior_points: number
  unpaid_invoices: number
  reasons: string[]
}

export interface UpcomingEvent {
  id: string
  title: string
  event_date: string | null
  location: string
}

export interface BehaviorSummary {
  positive_points: number
  negative_points: number
  incidents: number
  top_classes: { section_id: string; section_name: string; points: number }[]
}

export interface BehaviorRecord {
  id: string
  student_id: string
  student_name: string
  category: string
  points: number
  note: string
  created_at: string | null
}

export interface ChatThread {
  id: string
  thread_type: string
  title: string
  last_message: string
  last_message_at: string | null
  message_count: number
}

export interface ChatMessage {
  id: string
  sender_id: string | null
  sender_name: string
  body: string
  kind: string
  created_at: string | null
}

export function fetchTimetableToday(baseUrl: string, date?: string): Promise<TimetableToday> {
  return apiGet<TimetableToday>(baseUrl, `/timetable/today${date ? `?day=${date}` : ""}`)
}

export function fetchDirectorOverview(baseUrl: string, date?: string): Promise<DirectorOverview> {
  return apiGet<DirectorOverview>(baseUrl, `/director/overview${date ? `?date=${date}` : ""}`)
}

export function fetchSchoolDay(baseUrl: string, date?: string): Promise<SchoolDayGrid> {
  return apiGet<SchoolDayGrid>(baseUrl, `/timetable/school-day${date ? `?day=${date}` : ""}`)
}

export function fetchAttendanceSummary(baseUrl: string, date?: string): Promise<{ date: string; sections: AttendanceSection[] }> {
  return apiGet(baseUrl, `/attendance/summary${date ? `?date=${date}` : ""}`)
}

export function fetchAtRiskStudents(baseUrl: string): Promise<{ items: AtRiskStudent[] }> {
  return apiGet(baseUrl, "/director/at-risk-students")
}

export function fetchUpcomingEvents(baseUrl: string, days = 30): Promise<{ items: UpcomingEvent[] }> {
  return apiGet(baseUrl, `/events/upcoming?days=${days}`)
}

export function fetchBehaviorSummary(baseUrl: string, date?: string): Promise<BehaviorSummary> {
  return apiGet(baseUrl, `/director/behavior-summary${date ? `?date=${date}` : ""}`)
}

export function fetchBehaviorRecords(baseUrl: string, limit = 50): Promise<{ items: BehaviorRecord[] }> {
  return apiGet(baseUrl, `/behavior/records?limit=${limit}`)
}

export function createBehaviorRecord(
  baseUrl: string,
  payload: { student_id: string; category: string; note?: string },
): Promise<BehaviorRecord> {
  return apiPost<BehaviorRecord>(baseUrl, "/behavior/records", payload)
}

export function fetchChatThreads(baseUrl: string): Promise<{ items: ChatThread[] }> {
  return apiGet(baseUrl, "/chat/threads")
}

export function fetchChatMessages(baseUrl: string, threadId: string): Promise<{ items: ChatMessage[] }> {
  return apiGet(baseUrl, `/chat/threads/${threadId}/messages`)
}

export function postChatMessage(baseUrl: string, threadId: string, body: string, kind = "text"): Promise<ChatMessage> {
  return apiPost<ChatMessage>(baseUrl, `/chat/threads/${threadId}/messages`, { body, kind })
}
