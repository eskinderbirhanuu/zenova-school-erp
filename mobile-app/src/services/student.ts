import { apiGet } from "./api"

export interface StudentGrade {
  subject: string
  score: number
  max_score: number
  grade?: string | null
}

export interface ScheduleItem {
  time: string
  subject: string
  room: string
}

export interface AssignmentItem {
  title: string
  subject: string
  due_date: string
}

export interface StudentDashboard {
  student_name: string
  student_id: string
  grade_id?: string | null
  attendance_pct: number
  total_days: number
  present_days: number
  absent_days: number
  late_days: number
  subject_grades: StudentGrade[]
  today_schedule: ScheduleItem[]
  upcoming_assignments: AssignmentItem[]
  wallet_balance: number | null
}

export interface Assignment {
  id: string
  title: string
  subject?: string | null
  due_date?: string | null
  status?: string | null
}

export interface AssignmentsResponse {
  total: number
  data: Assignment[]
  skip: number
  limit: number
}

export interface Exam {
  id: string
  name: string
  subject_id: string
  class_id: string
  semester_id?: string | null
  exam_date?: string | null
  max_score?: number | null
  created_at?: string | null
}

export interface InvoiceLine {
  description: string
  amount: number
}

export interface StudentInvoice {
  id: string
  invoice_number: string
  total_amount: number
  paid_amount: number
  balance: number
  status: string
  issue_date?: string | null
  due_date?: string | null
  lines: InvoiceLine[]
}

export interface StudentPayment {
  id: string
  payment_number: string
  amount: number
  method: string
  payment_date?: string | null
  reference?: string | null
}

export interface StudentFinance {
  student_name: string
  student_id: string
  wallet_balance: number | null
  total_billed: number
  total_paid: number
  outstanding_balance: number
  invoices: StudentInvoice[]
  payment_history: StudentPayment[]
}

export interface StudentDocumentItem {
  id: string
  filename: string
  file_url: string
  file_type?: string | null
  created_at?: string | null
}

export interface ReportCardSummary {
  id: string
  student_id: string
  semester_id: string
  academic_year_id: string
  pdf_url?: string | null
  generated_at?: string | null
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
  generated_at?: string | null
}

export function fetchReportCards(baseUrl: string): Promise<ReportCardSummary[]> {
  return apiGet<ReportCardSummary[]>(baseUrl, "/report-cards")
}

export function fetchReportCard(baseUrl: string, id: string): Promise<ReportCardDetail> {
  return apiGet<ReportCardDetail>(baseUrl, `/report-cards/${id}`)
}

export interface StudentIdCard {
  student_name: string
  student_id: string
  photo_url?: string | null
  class_name?: string | null
  section_name?: string | null
  school_name?: string | null
  qr_uuid: string
  qr_payload: string
  behavior: {
    positive_points: number
    positive_count: number
    negative_points: number
    negative_count: number
  }
}

export function fetchStudentIdCard(baseUrl: string): Promise<StudentIdCard> {
  return apiGet<StudentIdCard>(baseUrl, "/student-portal/id-card")
}

export function fetchStudentDashboard(baseUrl: string): Promise<StudentDashboard> {
  return apiGet<StudentDashboard>(baseUrl, "/student-portal/dashboard")
}

export function fetchStudentFinance(baseUrl: string): Promise<StudentFinance> {
  return apiGet<StudentFinance>(baseUrl, "/student-portal/finance")
}

export function fetchStudentDocuments(baseUrl: string): Promise<StudentDocumentItem[]> {
  return apiGet<StudentDocumentItem[]>(baseUrl, "/student-portal/documents")
}

export function fetchAssignments(baseUrl: string): Promise<AssignmentsResponse> {
  return apiGet<AssignmentsResponse>(baseUrl, "/assignments")
}

export function fetchExams(baseUrl: string): Promise<Exam[]> {
  return apiGet<Exam[]>(baseUrl, "/exams")
}
