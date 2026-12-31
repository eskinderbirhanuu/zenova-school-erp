import { useApiQuery } from "./use-api"
import {
  spineService,
  type ActivityEntry,
  type AtRiskStudent,
  type AttendanceSummary,
  type BehaviorRecord,
  type BehaviorSummary,
  type ChatMessage,
  type ChatThread,
  type DirectorOverview,
  type EnrollmentPoint,
  type GradebookStatusItem,
  type ReportCardDetail,
  type ReportCardSummary,
  type SchoolDayGrid,
  type StaffDuty,
  type TodayTimetable,
  type UpcomingEvent,
} from "@/services/spine"

export function useTimetableToday(date?: string) {
  return useApiQuery<TodayTimetable>(["spine", "timetable", "today", date ?? "today"], () =>
    spineService.timetableToday(date),
  )
}

export function useSchoolDay(date?: string) {
  return useApiQuery<SchoolDayGrid>(["spine", "school-day", date ?? "today"], () => spineService.schoolDay(date))
}

export function useDirectorOverview(date?: string) {
  return useApiQuery<DirectorOverview>(["spine", "director", "overview", date ?? "today"], () =>
    spineService.directorOverview(date),
  )
}

export function useBehaviorSummary(date?: string) {
  return useApiQuery<BehaviorSummary>(["spine", "behavior", "summary", date ?? "all"], () =>
    spineService.behaviorSummary(date),
  )
}

export function useGradebookStatus() {
  return useApiQuery<{ items: GradebookStatusItem[] }>(["spine", "gradebook-status"], () =>
    spineService.gradebookStatus(),
  )
}

export function useAtRiskStudents(limit = 50) {
  return useApiQuery<{ items: AtRiskStudent[] }>(["spine", "at-risk", limit], () => spineService.atRiskStudents(limit))
}

export function useStaffDuty(date?: string) {
  return useApiQuery<StaffDuty>(["spine", "staff-duty", date ?? "today"], () => spineService.staffDuty(date))
}

export function useEnrollmentTrend(months = 6) {
  return useApiQuery<{ items: EnrollmentPoint[] }>(["spine", "enrollment-trend", months], () =>
    spineService.enrollmentTrend(months),
  )
}

export function useDirectorActivity(limit = 20) {
  return useApiQuery<{ items: ActivityEntry[] }>(["spine", "activity", limit], () => spineService.activity(limit))
}

export function useAttendanceSummary(date?: string) {
  return useApiQuery<AttendanceSummary>(["spine", "attendance-summary", date ?? "today"], () =>
    spineService.attendanceSummary(date),
  )
}

export function useBehaviorRecords(limit = 100) {
  return useApiQuery<{ items: BehaviorRecord[] }>(["spine", "behavior-records", limit], () =>
    spineService.behaviorRecords(limit),
  )
}

export function useChatThreads() {
  return useApiQuery<{ items: ChatThread[] }>(["spine", "chat", "threads"], () => spineService.chatThreads())
}

export function useChatMessages(threadId?: string) {
  return useApiQuery<{ items: ChatMessage[] }>(
    ["spine", "chat", "messages", threadId ?? ""],
    () => spineService.chatMessages(threadId as string),
    { enabled: Boolean(threadId) },
  )
}

export function useMyReportCards() {
  return useApiQuery<ReportCardSummary[]>(["spine", "report-cards"], () => spineService.reportCards())
}

export function useReportCardDetail(id?: string) {
  return useApiQuery<ReportCardDetail>(["spine", "report-card", id ?? ""], () =>
    spineService.reportCard(id as string),
  { enabled: Boolean(id) })
}

export function useUpcomingEvents(days = 30) {
  return useApiQuery<{ items: UpcomingEvent[] }>(["spine", "events", "upcoming", days], () =>
    spineService.upcomingEvents(days),
  )
}
