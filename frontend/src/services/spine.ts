import api from "@/services/api"

/** One timetable period, as the shared school-day spine returns it. */
export interface PeriodRow {
  entry_id: string
  period_number: number
  start_time: string
  end_time: string
  status: "past" | "current" | "next" | "upcoming"
  subject_id: string | null
  subject: string
  teacher_id: string | null
  teacher_name: string
  section_id: string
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

export interface TodayTimetable {
  date: string
  periods: PeriodRow[]
  summary: PeriodSummary
}

export interface SchoolDaySection {
  section_id: string
  section_name: string
  subject: string
  teacher_name: string
  room: string
}

export interface SchoolDayRow {
  period_number: number
  start_time: string
  end_time: string
  status: string
  sections: SchoolDaySection[]
}

export interface SchoolDayGrid {
  date: string
  sections: { section_id: string; section_name: string }[]
  periods: SchoolDayRow[]
}

export interface DirectorOverview {
  hero: { school_name: string; academic_year: string | null; semester: string | null; date: string }
  totals: Record<string, number>
  attendance_today_pct: number
  attendance_today: { date: string; present: number; late: number; absent: number; excused: number; total: number; pct: number }
  gradebooks_complete_pct: number
  alerts: { kind: string; message: string; severity: "destructive" | "warning" | "info"; link: string }[]
}

export interface AttendanceSectionSummary {
  section_id: string
  section_name: string
  present: number
  late: number
  absent: number
  total: number
  pct: number
}

export interface AttendanceSummary {
  date: string
  sections: AttendanceSectionSummary[]
}

export interface GradebookStatusItem {
  subject_id: string
  subject: string
  exams_total: number
  results_entered: number
  missing: number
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

export interface StaffDuty {
  date: string
  on_duty: { teacher_id: string; name: string }[]
  on_leave: { teacher_id: string; name: string }[]
  absent: { teacher_id: string; name: string }[]
}

export interface ActivityEntry {
  actor: string
  action: string
  table_name: string
  created_at: string | null
}

export interface EnrollmentPoint {
  month: string
  label: string
  enrolled: number
}

export interface BehaviorSummary {
  date: string | null
  positive_points: number
  negative_points: number
  incidents: number
  top_classes: { section_id: string; section_name: string; points: number }[]
  top_students: { student_id: string; name: string; points: number }[]
}

export interface BehaviorRecord {
  id: string
  student_id: string
  student_name: string
  section_id: string | null
  category: string
  points: number
  note: string
  created_at: string | null
}

export interface ChatThread {
  id: string
  thread_type: string
  title: string
  student_id: string | null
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

export interface UpcomingEvent {
  id: string
  title: string
  description: string
  event_type: string
  event_date: string | null
  end_date: string | null
  location: string
}

export interface ReportCardSummary {
  id: string
  student_id: string
  semester_id: string
  academic_year_id: string
  pdf_url: string | null
  generated_at: string | null
}

export interface ReportCardSubject {
  subject: string
  average: number
  max: number
  percentage: number
  grade: string
}

export interface ReportCardDetail {
  id: string
  student_name: string
  student_id: string
  class_name: string
  semester_name: string
  overall_percentage: number
  overall_grade: string
  subject_grades: ReportCardSubject[]
  generated_at: string | null
}

const data = <T,>(promise: Promise<{ data: T }>): Promise<T> => promise.then((res) => res.data)

/**
 * The shared dashboard spine: periods, the school day, attendance summary,
 * behaviour, chat, calendar and the director aggregates. Every dashboard reads
 * these endpoints — nothing here invents a figure.
 */
export const spineService = {
  timetableToday: (date?: string) =>
    data<TodayTimetable>(api.get("/timetable/today", { params: date ? { date } : undefined })),
  schoolDay: (date?: string) =>
    data<SchoolDayGrid>(api.get("/timetable/school-day", { params: date ? { date } : undefined })),

  directorOverview: (date?: string) =>
    data<DirectorOverview>(api.get("/director/overview", { params: date ? { date } : undefined })),
  behaviorSummary: (date?: string) =>
    data<BehaviorSummary>(api.get("/director/behavior-summary", { params: date ? { date } : undefined })),
  gradebookStatus: () => data<{ items: GradebookStatusItem[] }>(api.get("/director/gradebook-status")),
  atRiskStudents: (limit = 50) =>
    data<{ items: AtRiskStudent[] }>(api.get("/director/at-risk-students", { params: { limit } })),
  staffDuty: (date?: string) =>
    data<StaffDuty>(api.get("/director/staff-duty", { params: date ? { date } : undefined })),
  enrollmentTrend: (months = 6) =>
    data<{ items: EnrollmentPoint[] }>(api.get("/director/enrollment-trend", { params: { months } })),
  activity: (limit = 20) => data<{ items: ActivityEntry[] }>(api.get("/director/activity", { params: { limit } })),
  attendanceSummary: (date?: string) =>
    data<AttendanceSummary>(api.get("/attendance/summary", { params: date ? { date } : undefined })),

  behaviorRecords: (limit = 100) =>
    data<{ items: BehaviorRecord[] }>(api.get("/behavior/records", { params: { limit } })),
  behaviorStudentSummary: () =>
    data<{ positive_points: number; positive_count: number; negative_points: number; negative_count: number }>(
      api.get("/behavior/summary"),
    ),
  createBehaviorRecord: (payload: { student_id: string; category: string; note?: string; points?: number }) =>
    data<BehaviorRecord>(api.post("/behavior/records", payload)),

  chatThreads: () => data<{ items: ChatThread[] }>(api.get("/chat/threads")),
  chatMessages: (threadId: string) => data<{ items: ChatMessage[] }>(api.get(`/chat/threads/${threadId}/messages`)),
  createChatThread: (payload: {
    thread_type: string
    participant_user_ids: string[]
    student_id?: string
    section_id?: string
    title?: string
  }) => data<{ id: string }>(api.post("/chat/threads", payload)),
  postChatMessage: (threadId: string, body: string, kind = "text") =>
    data<ChatMessage>(api.post(`/chat/threads/${threadId}/messages`, { body, kind })),

  reportCards: () => data<ReportCardSummary[]>(api.get("/report-cards")),
  reportCard: (id: string) => data<ReportCardDetail>(api.get(`/report-cards/${id}`)),

  createEvent: (payload: {
    title: string
    description?: string
    event_type?: string
    event_date: string
    location?: string
  }) => data<UpcomingEvent>(api.post("/events", payload)),

  upcomingEvents: (days = 30) =>
    data<{ items: UpcomingEvent[] }>(api.get("/events/upcoming", { params: { days } })),
}
