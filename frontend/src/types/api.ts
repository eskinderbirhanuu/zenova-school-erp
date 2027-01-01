import type { AxiosResponse } from "axios"

// ─── Helpers ───────────────────────────────────────────
export interface PaginatedResponse<T> {
  items: T[]
  total: number
  page: number
  size: number
  pages: number
}

export type ApiResponse<T> = Promise<AxiosResponse<T>>
export type ApiPaginatedResponse<T> = Promise<AxiosResponse<PaginatedResponse<T>>>

// ─── Auth / User ───────────────────────────────────────
export interface UserProfile {
  id: string
  email: string
  role: string
  first_name: string
  last_name: string
  phone?: string
  is_active: boolean
  employee_id?: string
}

export interface LoginRequest {
  email?: string
  password: string
  employee_id?: string
}

// ─── Student ───────────────────────────────────────────
export interface Student {
  id: string
  student_id: string
  first_name: string
  middle_name?: string
  last_name: string
  gender: string
  date_of_birth?: string
  address?: string
  nationality?: string
  stream?: string
  medical_notes?: string
  blood_group?: string
  emergency_contact?: string
  status: string
  grade_id?: string
  grade_name?: string
  section_id?: string
  section_name?: string
  academic_year_id?: string
  admission_date?: string
  photo_url?: string
  national_id?: string
  national_id_photo_url?: string
  school_id?: string
}

export interface StudentPortalDashboard {
  student_name: string
  student_id: string
  photo_url?: string | null
  grade_id?: string | null
  grade_name?: string | null
  section_name?: string | null
  admission_date?: string | null
  attendance_pct: number
  total_days: number
  present_days: number
  absent_days: number
  late_days: number
  subject_grades: Array<{
    subject: string
    score: number | string
    max_score: number | string
    grade?: string | null
  }>
  today_schedule: Array<{
    time: string
    subject: string
    room: string
  }>
  today_periods?: Array<{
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
  }>
  period_summary?: {
    total: number
    past: number
    current: {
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
    } | null
    next: {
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
    } | null
  }
  rank?: {
    rank: number
    class_size: number
    total: number
    average: number
    class_average: number
  } | null
  behavior?: {
    positive_points: number
    positive_count: number
    negative_points: number
    negative_count: number
  }
  upcoming_assignments: Array<{
    title: string
    subject: string
    due_date: string
  }>
  wallet_balance: number | null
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

export interface ParentPortalDashboard {
  parent: {
    id: string
    full_name: string
    phone?: string | null
  }
  children: Array<{
    id: string
    name: string
    full_name: string
    student_id: string
    class_name: string
    class_code: string
    relationship: string
    attendance_pct: number
    attendance_present: number
    attendance_total: number
    attendance_absent: number
    attendance_late: number
    photo_url?: string | null
    grades: Array<{
      subject: string
      exam: string
      score: number
      max_score: number
      grade?: string | null
    }>
    fees: Array<{
      label: string
      amount: string | number
      paid: string | number
      due?: string | null
      status: string
    }>
  }>
}

// ─── Parent ────────────────────────────────────────────
export interface Parent {
  id: string
  full_name: string
  relationship?: string
  phone_1?: string
  phone_2?: string
  occupation?: string
  address?: string
  national_id?: string
  national_id_photo_url?: string
  photo_url?: string
}

// ─── Teacher ───────────────────────────────────────────
export interface Teacher {
  id: string
  employee_id?: string
  first_name: string
  last_name: string
  full_name?: string
  email?: string
  phone?: string
  status?: string
  subjects?: Subject[]
  photo_url?: string
  national_id?: string
  national_id_photo_url?: string
}

// ─── Staff ─────────────────────────────────────────────
export interface Staff {
  id: string
  employee_id?: string
  first_name: string
  last_name: string
  role?: string
  department?: string
  // Returned by GET /staff (StaffResponse) — additive for real-data widgets.
  role_name?: string
  full_name?: string
  staff_id?: string
  is_active?: boolean
  created_at?: string
  employment_date?: string
}

// ─── Academic ──────────────────────────────────────────
export interface Class {
  id: string
  name: string
  code?: string
  description?: string
}

export interface Section {
  id: string
  name: string
  class_id: string
  class_name?: string
}

export interface Subject {
  id: string
  name: string
  code?: string
  // §10.34: the API returns the owning class; exam creation narrows the subject
  // picker to the selected class.
  class_id?: string
  is_optional?: boolean
  created_at?: string
}

export interface AcademicYear {
  id: string
  name: string
  start_date?: string
  end_date?: string
  is_current?: boolean
}

export interface Semester {
  id: string
  name: string
  academic_year_id: string
  start_date?: string
  end_date?: string
}

export interface Exam {
  id: string
  name: string
  exam_type_id?: string
  subject_id: string
  class_id?: string
  semester_id?: string | null
  exam_date?: string
  max_score?: number
  created_at?: string
  // §10.34: display-name enrichment from the list endpoint; the /academic/exams
  // table rendered raw UUIDs before these were added.
  exam_type_name?: string
  subject_name?: string
  class_name?: string
}

export interface ExamType {
  id: string
  name: string
  weight?: number | null
  created_at?: string
}

export interface ExamResult {
  id: string
  student_id: string
  exam_id: string
  score: number
  grade?: string
  // §10.31/§10.32: display-name enrichment from the list endpoint.
  exam_name?: string
  exam_date?: string
  max_score?: number
  subject_name?: string
  student_name?: string
  remarks?: string
  created_at?: string
}

export interface TimetableEntry {
  id: string
  class_id: string
  subject_id: string
  teacher_id: string
  day_of_week: number
  start_time: string
  end_time: string
  room?: string
}

// ─── Branch ────────────────────────────────────────────
export interface Branch {
  id: string
  name: string
  code: string
  address?: string
  phone?: string
  email?: string
  principal?: string
  status: string
  student_count?: number
  license_key?: string
}

// ─── Finance ───────────────────────────────────────────
export interface Account {
  id: string
  code: string
  name: string
  type: string
  balance?: number
}

export interface Invoice {
  id: string
  invoice_number: string
  student_id?: string
  student_name?: string
  amount?: number
  total_amount?: number
  paid_amount?: number
  status: string
  due_date?: string
  created_at?: string
}

export interface Payment {
  id: string
  invoice_id?: string
  amount: number
  payment_method?: string
  status: string
  payment_date?: string
}

export interface FeeType {
  id: string
  name: string
  amount: number
  frequency?: string
}

export interface FeeStructure {
  id: string
  name: string
  class_id: string
  amount: number
}

export interface Budget {
  id: string
  name: string
  amount: number
  spent: number
  fiscal_year?: string
}

export interface JournalEntry {
  id: string
  entry_number?: string
  entry_date?: string
  description?: string
  school_id?: string
  created_by?: string
  is_reversed?: boolean
  approved_by?: string | null
  created_at?: string | null
  account_id?: string
  amount?: number
  type?: "debit" | "credit"
}

// ─── HR ────────────────────────────────────────────────
export interface Contract {
  id: string
  employee_id: string
  start_date: string
  end_date?: string
  type: string
  salary?: number
  status: string
}

export interface LeaveRequest {
  id: string
  employee_id: string
  leave_type: string
  start_date: string
  end_date: string
  status: string
  reason?: string
}

export interface Attendance {
  id: string
  entity_type: string
  entity_id: string
  date: string
  status: string
  check_in?: string
  check_out?: string
}

// ─── Inventory ─────────────────────────────────────────
export interface InventoryCategory {
  id: string
  name: string
  description?: string
}

export interface InventoryItem {
  id: string
  name: string
  sku?: string
  category_id?: string
  quantity: number
  unit_price?: number
  reorder_level?: number
}

export interface StockMovement {
  id: string
  item_id: string
  quantity: number
  movement_type: "in" | "out"
  reference?: string
  date: string
}

export interface Supplier {
  id: string
  name: string
  contact_person?: string
  phone?: string
  email?: string
}

// ─── Procurement: Purchase Orders ──────────────────────
export type PurchaseOrderStatus = "draft" | "submitted" | "approved" | "partial" | "received" | "cancelled"

export interface PurchaseOrderItem {
  id: string
  purchase_order_id: string
  /** Inventory item; null for one-off / non-stock purchases. */
  item_id: string | null
  description: string
  quantity: number
  unit_cost: number
  quantity_received: number
  line_total: number
}

export interface PurchaseOrderReceiptLine {
  id: string
  item_id: string | null
  description: string
  quantity: number
  unit_cost: number
}

/** Goods receipt note (GRN) written per receive event. */
export interface PurchaseOrderReceipt {
  id: string
  gr_number: string
  received_by: string
  notes: string | null
  status: string
  created_at: string | null
  /** Entry number of the Dr Inventory / Cr AP journal entry, if posted. */
  journal_entry_number?: string | null
  /** True once finance has approved the linked journal entry. */
  journal_entry_approved?: boolean | null
  /** Resolved full name of the receiver (raw user id in `received_by`). */
  received_by_name?: string | null
  lines: PurchaseOrderReceiptLine[]
}

export interface PurchaseOrder {
  id: string
  po_number: string
  purchase_request_id?: string | null
  supplier: string
  supplier_id?: string | null
  expected_date?: string | null
  received_at?: string | null
  total_amount?: number | null
  status: PurchaseOrderStatus
  school_id: string
  created_by: string
  created_at?: string | null
  items: PurchaseOrderItem[]
  receipts?: PurchaseOrderReceipt[]
  payments?: SupplierPayment[]
}

export interface PurchaseOrderItemInput {
  item_id?: string | null
  description: string
  quantity: number
  unit_cost: number
}

export interface PurchaseOrderCreateInput {
  supplier: string
  supplier_id?: string | null
  purchase_request_id?: string | null
  expected_date?: string | null
  items: PurchaseOrderItemInput[]
}

/** Per-supplier procurement rollups from GET /purchase-orders/stats. */
export interface PurchaseOrderSupplierStats {
  supplier_id: string | null
  supplier: string
  total_pos: number
  open_pos: number
  received_pos: number
  cancelled_pos: number
  outstanding_units: number
  received_value: number
  on_time_received: number
  on_time_eligible: number
  /** null when the supplier has no received PO with an expected date. */
  on_time_rate: number | null
}

/** Per-supplier statement: POs received, payments made, running balance. */
export interface SupplierStatementEvent {
  type: "po" | "payment"
  date: string | null
  label: string
  amount: number
  po_number?: string
  po_id?: string
  reference?: string | null
  payment_id?: string
  journal_entry_id?: string | null
}

/** One supplier's open (unsettled) purchase order on the statement. */
export interface SupplierStatementOpenPo {
  po_id: string
  po_number: string
  received_value: number
  paid: number
  outstanding: number
  received_at: string | null
}

export interface SupplierStatement {
  supplier: { id: string; name: string; contact_person: string | null; phone: string | null; email: string | null }
  events: SupplierStatementEvent[]
  total_received: number
  total_paid: number
  outstanding: number
  aging: { current: number; d31_60: number; d61_90: number; d90_plus: number }
  /** POs that a bulk payment can still settle today, oldest first. */
  open_pos: SupplierStatementOpenPo[]
  as_of: string
}

/** A payment made to a supplier; bulk payments span several POs via allocations. */
export interface SupplierPayment {
  id: string
  payment_number: string
  purchase_order_id?: string | null
  amount: number
  payment_method: string
  payment_date: string
  reference: string | null
  journal_entry_id: string | null
  created_at: string | null
}

/** Response of POST /suppliers/{id}/payments — one payment, many allocations. */
export interface SupplierBulkPaymentResponse {
  id: string
  payment_number: string
  supplier_id: string
  amount: number
  payment_method: string
  payment_date: string
  reference: string | null
  journal_entry_id: string | null
  allocations: { purchase_order_id: string; po_number: string | null; amount: number }[]
  created_at: string | null
}

/** One unpaid (received, unsettled) purchase order on the procurement overview. */
export interface UnpaidPo {
  po_id: string
  po_number: string
  supplier: string
  supplier_id: string | null
  outstanding: number
  days_outstanding: number
}

/** Procurement overview for the inventory dashboard: pipeline counts + values. */
export interface ProcurementDashboard {
  open_pos: number
  received_pos: number
  on_order_value: number
  received_value: number
  total_outstanding: number
  unpaid_pos: UnpaidPo[]
  as_of: string
}

/** Response of POST /suppliers/{id}/payments/{payment_id}/void. */
export interface SupplierVoidResponse {
  id: string
  payment_number: string
  supplier_id: string
  amount: number
  voided_at: string | null
  reversal_journal_entry: { id: string; entry_number: string }
  unwound_allocations: { purchase_order_id: string; po_number: string | null; amount: number }[]
}

/** One supplier's accounts-payable aging row (received, unpaid value). */
export interface ApAgingRow {
  supplier_id: string | null
  supplier: string
  current: number
  d31_60: number
  d61_90: number
  d90_plus: number
  total: number
  po_count: number
}

export interface ApAgingResponse {
  rows: ApAgingRow[]
  totals: { current: number; d31_60: number; d61_90: number; d90_plus: number }
  grand_total: number
  as_of: string
}

/** Low-stock restock suggestion for one supplier group. */
export interface ReorderSuggestionItem {
  item_id: string
  name: string
  quantity_on_hand: number
  min_quantity: number
  suggested_quantity: number
  unit_cost: number
}

export interface ReorderSuggestionGroup {
  supplier_id: string | null
  supplier_name: string | null
  items: ReorderSuggestionItem[]
  estimated_total: number
}

// ─── Library ───────────────────────────────────────────
// §10.33 aligned with GET /library/books response (BookResponse schema).
export interface Book {
  id: string
  title: string
  author?: string | null
  isbn?: string | null
  publisher?: string | null
  year?: number | null
  category_id?: string | null
  total_quantity: number
  available_quantity: number
  shelf_location?: string | null
  school_id: string
  created_at?: string | null
}

// §10.33 aligned with GET /library/borrowings response (BorrowingResponse schema).
export interface Borrowing {
  id: string
  book_id: string
  borrower_type: string
  borrower_id: string
  borrow_date: string
  due_date: string
  return_date?: string | null
  status: string
  fine_amount: string | number
  school_id: string
  created_by: string
  created_at?: string | null
  // §10.33 enrichment from the list endpoint
  book_title?: string | null
  borrower_name?: string | null
}

// §10.33 aligned with GET /library/members (endpoint builds plain dicts).
export interface LibraryMember {
  id: string
  name: string
  email?: string | null
  member_since?: string | null
  books_borrowed?: number
  status?: string
  created_at?: string | null
}

// ─── Cafeteria ─────────────────────────────────────────
export interface CafeteriaProduct {
  id: string
  name: string
  price: number
  category?: string
  available: boolean
}

export interface CafeteriaOrder {
  id: string
  items: { product_id: string; quantity: number }[]
  total: number
  status: string
  created_at: string
}

// ─── Dashboard ─────────────────────────────────────────
export interface DashboardOverview {
  totals: {
    students: number
    staff: number
    teachers: number
    branches: number
  }
  finance: {
    revenue: number
    expenses?: number
  }
  academic_year?: {
    name: string
  }
  recent_activity?: DashboardActivity[]
}

export interface DashboardActivity {
  action: string
  table_name: string
  created_at: string
}

export interface DashboardTrends {
  enrollment_trend?: { month: string; students: number }[]
  revenue_trend?: { month: string; revenue: number; expenses: number }[]
}

// ─── License ───────────────────────────────────────────
export interface License {
  id: string
  key: string
  status: string
  school_name?: string
  expires_at?: string
  max_branches?: number
  max_students?: number
}

// ─── Audit ─────────────────────────────────────────────
export interface AuditLog {
  id: string
  action: string
  table_name?: string
  entity_id?: string
  user_id?: string
  details?: string
  created_at: string
}

// ─── NFC / QR ──────────────────────────────────────────
export interface NfcAssignment {
  id: string
  card_uid: string
  entity_type: string
  entity_id: string
  status: string
  assigned_at: string
}

export interface PrintRequest {
  id: string
  card_type: string
  reference_id: string
  status: string
  requested_at: string
}

// ─── Notification ──────────────────────────────────────
export interface NotificationPreferences {
  email: boolean
  sms: boolean
  push: boolean
  categories: Record<string, boolean>
}

// ─── Corporate ─────────────────────────────────────────
export interface CorporateDepartment {
  id: string
  name: string
  code?: string
  description?: string
  head_employee_id?: string
  is_active: boolean
  created_at?: string
}

// ─── Password Recovery ─────────────────────────────────
export interface InitiateRecoveryRequest {
  identifier: string
  reason?: string
}

export interface InitiateRecoveryResponse {
  message: string
  request_id: string | null
  requires_approval: boolean
  alternative_method: string | null
  target_user_name?: string
}

export interface GenerateTempPasswordRequest {
  target_user_id: string
  reason: string
}

export interface GenerateTempPasswordResponse {
  temp_password: string
  expires_at: string
  must_change_on_login: boolean
}

export interface RecoveryCodeItem {
  id: string
  prefix: string
  is_used: boolean
  created_at: string
  expires_at: string | null
}

export interface VerifyRecoveryCodeRequest {
  code: string
  user_id: string
}

export interface ApplyRecoveryRequest {
  request_id: string
  new_password: string
  confirm_password: string
}

export interface GenerateEmergencyTokenResponse {
  token: string
  expires_at: string
  command: string
}

export interface EmergencyApplyRequest {
  token: string
  new_password: string
  confirm_password: string
}

export interface PasswordAuditEntry {
  id: string
  action: string
  target_user_id: string
  initiated_by_user_id: string | null
  approved_by_user_id: string | null
  ip_address: string | null
  reason: string | null
  created_at: string
}

export interface CorporateEmployee {
  id: string
  employee_id?: string
  user_id?: string
  full_name?: string
  first_name?: string
  last_name?: string
  department_id?: string
  department_name?: string
  position?: string
  photo_url?: string
  status?: string
  employment_type?: string
  employment_date?: string
  card_uid?: string
  email?: string
  phone?: string
  created_at?: string
}
