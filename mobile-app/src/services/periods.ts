import { apiGet } from "./api"

/**
 * A single teaching period of the day.
 *
 * The very same shape is returned for the student, the parent (looking at a
 * child), the teacher and the director — that is what makes "period 1..7"
 * look identical everywhere in ZENOVA.
 */
export interface PeriodItem {
  entry_id: string
  period_number: number | null
  start_time: string | null
  end_time: string | null
  subject: string | null
  subject_code: string | null
  teacher_id: string | null
  teacher_name: string | null
  room: string | null
  section_id: string | null
  section_name: string | null
  class_name: string | null
  status: "past" | "current" | "next" | "upcoming"
}

export interface TodayPeriods {
  date: string
  periods: PeriodItem[]
  scope: string
  section_id: string | null
  teacher_id: string | null
  current_period: number | null
  current_subject: string | null
  next_period: number | null
  next_subject: string | null
  next_start_time: string | null
  total_periods: number
}

export interface RankInfo {
  rank: number | null
  total_score: number
  class_size: number
  average: number
  percent: number
}

export interface BehaviorSummary {
  student_id?: string
  total_points: number
  positive_points: number
  negative_points: number
  positive_count: number
  negative_count: number
  record_count: number
  latest_category?: string | null
  latest_note?: string | null
  latest_date?: string | null
}

export interface BehaviorRecordItem {
  id: string
  student_id: string
  section_id?: string | null
  record_date?: string | null
  period_number?: number | null
  category: string
  points: number
  severity?: string | null
  note?: string | null
  action_taken?: string | null
  parent_notified: boolean
  created_at?: string | null
}

export interface CalendarEvent {
  id: string
  title: string
  description?: string | null
  event_type?: string | null
  event_date?: string | null
  end_date?: string | null
  location?: string | null
}

/** Today's periods for the signed-in user (student → own class, teacher → own day). */
export function fetchTodayPeriods(baseUrl: string): Promise<TodayPeriods> {
  return apiGet<TodayPeriods>(baseUrl, "/timetable/today")
}

/** Today's periods for one child of the signed-in parent. */
export function fetchChildToday(baseUrl: string, studentId: string): Promise<TodayPeriods> {
  return apiGet<TodayPeriods>(baseUrl, `/parent-portal/children/${studentId}/today`)
}

/** Behaviour points of one student (parent / teacher scope). */
export function fetchBehaviorSummary(baseUrl: string, studentId: string): Promise<BehaviorSummary> {
  return apiGet<BehaviorSummary>(baseUrl, `/behavior/summary?student_id=${studentId}`)
}

/** Behaviour log of one student (teacher sees the notes, a student sees only the positive side). */
export function fetchBehaviorRecords(
  baseUrl: string,
  studentId?: string,
): Promise<BehaviorRecordItem[]> {
  const qs = studentId ? `?student_id=${studentId}` : ""
  return apiGet<BehaviorRecordItem[]>(baseUrl, `/behavior/records${qs}`)
}

/** Latest behaviour records of the classes the teacher owns. */
export function fetchRecentBehaviorRecords(baseUrl: string): Promise<BehaviorRecordItem[]> {
  return apiGet<BehaviorRecordItem[]>(baseUrl, "/behavior/records?limit=10")
}
