/* eslint-disable @typescript-eslint/no-explicit-any */
import axios from "axios"
import type {
  ApiResponse, UserProfile,
  Student, StudentPortalDashboard, StudentIdCard, ParentPortalDashboard, Parent, Teacher, Staff,
  Class, Section, Subject, AcademicYear, Semester, Exam, ExamType, ExamResult, TimetableEntry,
  Branch, DashboardOverview, DashboardTrends,
  Account, Invoice, Payment, FeeType, FeeStructure, Budget, JournalEntry,
  Contract, LeaveRequest, Attendance,
  InventoryCategory, InventoryItem, StockMovement, Supplier,
  PurchaseOrder, PurchaseOrderCreateInput, PurchaseOrderSupplierStats, ReorderSuggestionGroup,
  ApAgingResponse, ProcurementDashboard, SupplierBulkPaymentResponse, SupplierPayment, SupplierStatement, SupplierVoidResponse,
  Book, Borrowing,
  CafeteriaProduct, CafeteriaOrder,
  License, AuditLog,
  NfcAssignment, PrintRequest,
  NotificationPreferences,
  CorporateDepartment, CorporateEmployee,
} from "@/types/api"
import { getApiUrl } from "@/lib/runtime-config"

const BASE_URL = getApiUrl()

function getCsrfToken(): string | undefined {
  if (typeof document === "undefined") return undefined
  const match = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]*)/)
  return match?.[1]
}

const api = axios.create({
  baseURL: BASE_URL,
  headers: { "Content-Type": "application/json" },
  withCredentials: true,
})

api.interceptors.request.use((config) => {
  const csrfToken = getCsrfToken()
  if (csrfToken && !config.headers.get("X-CSRF-Token")) {
    config.headers.set("X-CSRF-Token", csrfToken)
  }
  return config
})

let refreshPromise: Promise<void> | null = null

api.interceptors.response.use((response) => response,
  async (error) => {
    const originalRequest = error.config
    if (error.response?.status === 401 && !originalRequest._retry) {
      const url: string = originalRequest.url || ""
      const isAuthEndpoint = url.includes("/auth/")
      if (!isAuthEndpoint) {
        originalRequest._retry = true
        try {
          if (!refreshPromise) {
            refreshPromise = axios.post(
              `${BASE_URL}/auth/refresh`,
              {},
              { withCredentials: true }
            ).then(() => {}).finally(() => { refreshPromise = null })
          }
          await refreshPromise
          return api(originalRequest)
        } catch {
          if (typeof window !== "undefined") {
            window.location.href = "/login?reason=session_expired"
          }
        }
      }
    }
    // 403 = permission-scoped denial (e.g. a feature requiring higher privileges).
    // Do NOT hard-redirect: reject and let the page render its own error/empty state.
    if (error.response?.status === 429 && typeof window !== "undefined") {
      console.warn("Rate limited — too many requests")
    }
    return Promise.reject(error)
  }
)

export default api

export const recoveryService = {
  initiate: (data: { identifier: string; reason?: string }): ApiResponse<any> =>
    api.post("/auth/recovery/initiate", data),
  generateTempPassword: (data: { target_user_id: string; reason: string }): ApiResponse<any> =>
    api.post("/auth/recovery/admin/temp-password", data),
  generateRecoveryCodes: (): ApiResponse<any> =>
    api.post("/auth/recovery/codes/generate"),
  listRecoveryCodes: (): ApiResponse<any> =>
    api.get("/auth/recovery/codes"),
  verifyRecoveryCode: (data: { code: string; user_id: string }): ApiResponse<any> =>
    api.post("/auth/recovery/codes/verify", data),
  approve: (data: { request_id: string; approved: boolean; reason?: string }): ApiResponse<any> =>
    api.post("/auth/recovery/approve", data),
  apply: (data: { request_id: string; new_password: string; confirm_password: string }): ApiResponse<any> =>
    api.post("/auth/recovery/apply", data),
  generateEmergencyToken: (data: { target_user_id: string; ttl_seconds?: number }): ApiResponse<any> =>
    api.post("/auth/recovery/emergency/generate-token", data),
  emergencyApply: (data: { token: string; new_password: string; confirm_password: string }): ApiResponse<any> =>
    api.post("/auth/recovery/emergency/apply", data),
  auditLog: (params?: { target_user_id?: string; action?: string; limit?: number; offset?: number }): ApiResponse<any> =>
    api.get("/auth/recovery/audit", { params }),
}

export const authService = {
  login: (email: string, password: string, employee_id?: string): ApiResponse<{ access_token: string; user: UserProfile }> =>
    api.post("/auth/login", employee_id ? { employee_id, password } : { email, password }),
  register: (data: any): ApiResponse<UserProfile> => api.post("/auth/register", data),
  refresh: (refreshToken: string): ApiResponse<{ access_token: string }> => api.post("/auth/refresh", { refresh_token: refreshToken }),
  me: (): ApiResponse<UserProfile> => api.get("/auth/me"),
  logout: (): ApiResponse<void> => api.post("/auth/logout"),
  forgotPassword: (email: string): ApiResponse<void> => api.post("/auth/forgot-password", { email }),
  resetPassword: (token: string, password: string): ApiResponse<void> => api.post("/auth/reset-password", { token, password }),
  mfaLogin: (mfaToken: string, mfaCode: string): ApiResponse<{ mfa_required: boolean }> =>
    api.post("/auth/mfa/login", { mfa_token: mfaToken, mfa_code: mfaCode }),
  mfaBootstrapSetup: (mfaToken: string): ApiResponse<{ secret: string; qr_code_url: string }> =>
    api.post("/auth/mfa/bootstrap/setup", { mfa_token: mfaToken }),
  mfaBootstrapVerify: (mfaToken: string, code: string): ApiResponse<{ backup_codes: string[] }> =>
    api.post("/auth/mfa/bootstrap/verify", { mfa_token: mfaToken, code }),
  mfaSetup: (): ApiResponse<{ secret: string; qr_code_url: string }> =>
    api.post("/auth/mfa/setup"),
  mfaVerify: (code: string): ApiResponse<{ backup_codes: string[] }> =>
    api.post("/auth/mfa/verify", { code }),
  mfaDisable: (password: string): ApiResponse<void> =>
    api.post("/auth/mfa/disable", { password }),
  mfaRegenerateBackupCodes: (): ApiResponse<{ backup_codes: string[] }> =>
    api.post("/auth/mfa/backup-codes"),
}

/** Per-user appearance preferences (UI audit F1-B): server-side source of
 * truth for cross-device theme sync. */
export const userPreferencesService = {
  get: (): ApiResponse<Record<string, string>> => api.get("/users/me/preferences"),
  update: (data: Partial<{ theme: string; surface: string }>): ApiResponse<Record<string, string>> =>
    api.put("/users/me/preferences", data),
}

export const studentService = {
  list: (params?: Record<string, unknown>): ApiResponse<Student[]> => api.get("/students", { params }),
  get: (id: string): ApiResponse<Student> => api.get(`/students/${id}`),
  create: (data: Partial<Student>): ApiResponse<Student> => api.post("/students", data),
  update: (id: string, data: Partial<Student>): ApiResponse<Student> => api.patch(`/students/${id}`, data),
  delete: (id: string): ApiResponse<void> => api.delete(`/students/${id}`),
  transfer: (id: string, data: { to_class_id: string }): ApiResponse<Student> => api.post(`/students/${id}/transfer`, data),
  promote: (id: string, data: { academic_year_id: string }): ApiResponse<Student> => api.post(`/students/${id}/promote`, data),
}

export const parentService = {
  search: (data: { query: string }): ApiResponse<Parent[]> => api.post("/parents/search", data),
  create: (data: Partial<Parent>): ApiResponse<Parent> => api.post("/parents", data),
  list: (params?: Record<string, unknown>): ApiResponse<Parent[]> => api.get("/parents", { params }),
  get: (id: string): ApiResponse<Parent> => api.get(`/parents/${id}`),
  update: (id: string, data: Partial<Parent>): ApiResponse<Parent> => api.patch(`/parents/${id}`, data),
  link: (id: string, data: { student_id: string; relationship: string }): ApiResponse<void> => api.post(`/parents/${id}/link`, data),
  unlink: (id: string, data: { student_id: string }): ApiResponse<void> => api.delete(`/parents/${id}/unlink`, { params: data }),
  dashboard: (): ApiResponse<ParentPortalDashboard> => api.get("/parent-portal/dashboard"),
  portalProfile: (): ApiResponse<Record<string, unknown>> => api.get("/parent-portal/profile"),
  updatePortalProfile: (data: Partial<Record<string, string>>): ApiResponse<Record<string, unknown>> =>
    api.patch("/parent-portal/profile", data),
  teachers: (): ApiResponse<{ teachers: { teacher_id: string; full_name: string; email: string | null; subjects: string[]; classes: string[] }[] }> => api.get("/parent-portal/teachers"),
}

export const teacherService = {
  create: (data: Partial<Teacher>): ApiResponse<Teacher> => api.post("/teachers", data),
  list: (params?: Record<string, unknown>): ApiResponse<Teacher[]> => api.get("/teachers", { params }),
  update: (id: string, data: Partial<Teacher>): ApiResponse<Teacher> => api.patch(`/teachers/${id}`, data),
  assignGrade: (id: string, data: { grade_id: string }): ApiResponse<Teacher> => api.post(`/teachers/${id}/assign-grade`, data),
  assignSection: (id: string, data: { section_id: string }): ApiResponse<Teacher> => api.post(`/teachers/${id}/assign-section`, data),
  assignSubjects: (id: string, subjectIds: string[]): ApiResponse<Teacher> => api.post(`/teachers/${id}/assign-subjects`, subjectIds),
  getSubjects: (id: string): ApiResponse<Subject[]> => api.get(`/teachers/${id}/subjects`),
  getMySubjects: (): ApiResponse<Subject[]> => api.get("/teachers/me/subjects"),
  getMyProfile: (): ApiResponse<Teacher> => api.get("/teachers/me/profile"),
  updateMe: (data: Partial<Teacher>): ApiResponse<Teacher> => api.patch("/teachers/me", data),
  getMyStudents: (): ApiResponse<Student[]> => api.get("/teachers/me/students"),
  studentGuardians: (studentId: string): ApiResponse<{ student: { id: string; full_name: string }; guardians: { id: string; full_name: string; relationship: string | null; email: string | null }[] }> => api.get(`/students/${studentId}/guardians`),
}

export const staffService = {
  create: (data: Partial<Staff>): ApiResponse<Staff> => api.post("/staff", data),
  list: (params?: Record<string, unknown>): ApiResponse<Staff[]> => api.get("/staff", { params }),
}

export const academicService = {
  classes: {
    list: (params?: Record<string, unknown>): ApiResponse<Class[]> => api.get("/classes", { params }),
    create: (data: Partial<Class>): ApiResponse<Class> => api.post("/classes", data),
    update: (id: string, data: Partial<Class>): ApiResponse<Class> => api.patch(`/classes/${id}`, data),
    delete: (id: string): ApiResponse<void> => api.delete(`/classes/${id}`),
  },
  sections: {
    list: (params?: Record<string, unknown>): ApiResponse<Section[]> => api.get("/sections", { params }),
    create: (data: Partial<Section>): ApiResponse<Section> => api.post("/sections", data),
    update: (id: string, data: Partial<Section>): ApiResponse<Section> => api.patch(`/sections/${id}`, data),
    delete: (id: string): ApiResponse<void> => api.delete(`/sections/${id}`),
  },
  subjects: {
    list: (params?: Record<string, unknown>): ApiResponse<Subject[]> => api.get("/subjects", { params }),
    create: (data: Partial<Subject>): ApiResponse<Subject> => api.post("/subjects", data),
    update: (id: string, data: Partial<Subject>): ApiResponse<Subject> => api.patch(`/subjects/${id}`, data),
    delete: (id: string): ApiResponse<void> => api.delete(`/subjects/${id}`),
  },
  academicYears: {
    list: (): ApiResponse<AcademicYear[]> => api.get("/academic-years"),
    create: (data: Partial<AcademicYear>): ApiResponse<AcademicYear> => api.post("/academic-years", data),
    setCurrent: (id: string): ApiResponse<AcademicYear> => api.patch(`/academic-years/${id}/set-current`),
  },
  semesters: {
    list: (params?: Record<string, unknown>): ApiResponse<Semester[]> => api.get("/semesters", { params }),
    create: (data: Partial<Semester>): ApiResponse<Semester> => api.post("/semesters", data),
  },
  exams: {
    list: (params?: Record<string, unknown>): ApiResponse<Exam[]> => api.get("/exams", { params }),
    create: (data: Partial<Exam>): ApiResponse<Exam> => api.post("/exams", data),
  },
  // §10.34: GET /exam-types is paginated ({items,total,...}) — callers unwrap .items.
  examTypes: {
    list: (params?: Record<string, unknown>): ApiResponse<{ items: ExamType[]; total: number }> =>
      api.get("/exam-types", { params }),
  },
  examResults: {
    list: (params?: Record<string, unknown>): ApiResponse<ExamResult[]> => api.get("/exam-results", { params }),
    create: (data: Partial<ExamResult>): ApiResponse<ExamResult> => api.post("/exam-results", data),
    bulkCreate: (data: Partial<ExamResult>[]): ApiResponse<ExamResult[]> => api.post("/exam-results/bulk", data),
    marksheet: (subjectId: string, sectionId: string): ApiResponse<ExamResult[]> =>
      api.get("/exam-results/marksheet", { params: { subject_id: subjectId, section_id: sectionId } }),
  },
  timetable: {
    list: (params?: Record<string, unknown>): ApiResponse<TimetableEntry[]> => api.get("/timetable", { params }),
    create: (data: Partial<TimetableEntry>): ApiResponse<TimetableEntry> => api.post("/timetable", data),
    update: (id: string, data: Partial<TimetableEntry>): ApiResponse<TimetableEntry> => api.patch(`/timetable/${id}`, data),
    delete: (id: string): ApiResponse<void> => api.delete(`/timetable/${id}`),
    byTeacher: (): ApiResponse<TimetableEntry[]> => api.get("/timetable/by-teacher"),
    checkConflicts: (data: Partial<TimetableEntry>): ApiResponse<{ conflicts: string[] }> => api.post("/timetable/check-conflicts", data),
  },
}

export const financeService = {
  accounts: {
    list: (): ApiResponse<Account[]> => api.get("/accounts"),
    create: (data: Partial<Account>): ApiResponse<Account> => api.post("/accounts", data),
  },
  journalEntries: {
    list: (params?: Record<string, unknown>): ApiResponse<JournalEntry[]> => api.get("/journal-entries", { params }),
    create: (data: Partial<JournalEntry>): ApiResponse<JournalEntry> => api.post("/journal-entries", data),
    reverse: (id: string, reason: string): ApiResponse<JournalEntry> => api.post(`/journal-entries/${id}/reverse`, null, { params: { reason } }),
    pendingApproval: (params?: Record<string, unknown>): ApiResponse<JournalEntry[]> => api.get("/journal-entries/pending-approval", { params }),
    approve: (id: string): ApiResponse<{ message: string }> => api.post(`/journal-entries/${id}/approve`),
  },
  invoices: {
    list: (params?: Record<string, unknown>): ApiResponse<Invoice[]> => api.get("/invoices", { params }),
    create: (data: Partial<Invoice>): ApiResponse<Invoice> => api.post("/invoices", data),
  },
  payments: {
    list: (params?: Record<string, unknown>): ApiResponse<Payment[]> => api.get("/payments", { params }),
    create: (data: Partial<Payment>): ApiResponse<Payment> => api.post("/payments", data),
  },
  feeTypes: {
    list: (): ApiResponse<FeeType[]> => api.get("/fee-types"),
    create: (data: Partial<FeeType>): ApiResponse<FeeType> => api.post("/fee-types", data),
  },
  feeStructures: {
    list: (params?: Record<string, unknown>): ApiResponse<FeeStructure[]> => api.get("/fee-structures", { params }),
    create: (data: Partial<FeeStructure>): ApiResponse<FeeStructure> => api.post("/fee-structures", data),
  },
  feeAssignments: {
    list: (params?: Record<string, unknown>): ApiResponse<unknown[]> => api.get("/fee-assignments", { params }),
    create: (data: unknown): ApiResponse<unknown> => api.post("/fee-assignments", data),
  },
  budgets: {
    list: (params?: Record<string, unknown>): ApiResponse<Budget[]> => api.get("/budgets", { params }),
    create: (data: Partial<Budget>): ApiResponse<Budget> => api.post("/budgets", data),
  },
  journal: {
    list: (params?: Record<string, unknown>): ApiResponse<JournalEntry[]> => api.get("/journal-entries", { params }),
    create: (data: Partial<JournalEntry>): ApiResponse<JournalEntry> => api.post("/journal-entries", data),
  },
  trialBalance: (): ApiResponse<{ total_debit: number; total_credit: number; rows: unknown[] }> => api.get("/reports/trial-balance"),
  /** Accounts-receivable aging: outstanding invoice COUNTS per day bucket plus the overdue amount. */
  invoiceAging: (): ApiResponse<{ buckets: Record<string, number>; total_overdue: number }> =>
    api.get("/invoices/aging"),
  payroll: {
    list: (params?: Record<string, unknown>): ApiResponse<any[]> => api.get("/payroll-runs", { params }),
    runs: {
      list: (params?: Record<string, unknown>): ApiResponse<any[]> => api.get("/payroll-runs", { params }),
      approve: (runId: string): ApiResponse<any> => api.post(`/payroll-runs/${runId}/approve`),
    },
  },
  reports: {
    list: (params?: Record<string, unknown>): ApiResponse<any[]> => api.get("/reports/finance", { params }),
  },
  walletTransactions: {
    list: (params?: Record<string, unknown>): ApiResponse<any[]> => api.get("/wallets", { params }),
    listForStudent: (studentId: string, params?: Record<string, unknown>): ApiResponse<any[]> => api.get(`/wallet/${studentId}/transactions`, { params }),
    create: (studentId: string, data: Record<string, unknown>): ApiResponse<any> => api.post(`/wallet/${studentId}/transactions`, data),
  },
  // Ownership-scoped: students see their own, parents their linked children's.
  myWalletTransactions: {
    list: (params?: Record<string, unknown>): ApiResponse<any[]> => api.get("/wallet/my/transactions", { params }),
  },
}

export const hrService = {
  contracts: {
    list: (params?: Record<string, unknown>): ApiResponse<Contract[]> => api.get("/contracts", { params }),
    create: (data: Partial<Contract>): ApiResponse<Contract> => api.post("/contracts", data),
  },
  leaveRequests: {
    list: (params?: Record<string, unknown>): ApiResponse<LeaveRequest[]> => api.get("/leave-requests", { params }),
    create: (data: Partial<LeaveRequest>): ApiResponse<LeaveRequest> => api.post("/leave-requests", data),
    approve: (id: string): ApiResponse<LeaveRequest> => api.post(`/leave-requests/${id}/approve`),
    reject: (id: string): ApiResponse<LeaveRequest> => api.post(`/leave-requests/${id}/reject`),
  },
  attendance: {
    list: (params?: Record<string, unknown>): ApiResponse<Attendance[]> => api.get("/attendance", { params }),
    mark: (data: Partial<Attendance>): ApiResponse<Attendance> => api.post("/attendance", data),
    bulk: (data: Partial<Attendance>[]): ApiResponse<Attendance[]> => api.post("/attendance/bulk", data),
  },
  scanAttendance: (data: { qr_uuid: string; date: string }): ApiResponse<Attendance> => api.post("/scanner/attendance", data),
  performanceReviews: {
    list: (params?: Record<string, unknown>): ApiResponse<any[]> => api.get("/performance-reviews", { params }),
  },
  recruitment: {
    list: (params?: Record<string, unknown>): ApiResponse<any[]> => api.get("/recruitment", { params }),
  },
  reports: {
    list: (params?: Record<string, unknown>): ApiResponse<any[]> => api.get("/reports/hr", { params }),
  },
}

export const inventoryService = {
  categories: {
    list: (): ApiResponse<InventoryCategory[]> => api.get("/inventory/categories"),
    create: (data: Partial<InventoryCategory>): ApiResponse<InventoryCategory> => api.post("/inventory/categories", data),
  },
  items: {
    list: (params?: Record<string, unknown>): ApiResponse<InventoryItem[]> => api.get("/inventory/items", { params }),
    create: (data: Partial<InventoryItem>): ApiResponse<InventoryItem> => api.post("/inventory/items", data),
    update: (id: string, data: Partial<InventoryItem>): ApiResponse<InventoryItem> => api.patch(`/inventory/items/${id}`, data),
  },
  stockMovements: {
    list: (params?: Record<string, unknown>): ApiResponse<StockMovement[]> => api.get("/inventory/stock-movements", { params }),
    create: (data: Partial<StockMovement>): ApiResponse<StockMovement> => api.post("/inventory/stock-movements", data),
  },
  suppliers: {
    list: (): ApiResponse<Supplier[]> => api.get("/inventory/suppliers"),
    create: (data: Partial<Supplier>): ApiResponse<Supplier> => api.post("/inventory/suppliers", data),
  },
  assets: {
    list: (params?: Record<string, unknown>): ApiResponse<any[]> => api.get("/inventory/assets", { params }),
  },
  reports: {
    list: (params?: Record<string, unknown>): ApiResponse<any[]> => api.get("/reports/inventory", { params }),
  },
}

export const procurementService = {
  purchaseOrders: {
    list: (params?: Record<string, unknown>): ApiResponse<PurchaseOrder> => api.get("/purchase-orders", { params }),
    /** Per-supplier rollups: PO counts, outstanding units, on-time receive rate. */
    stats: (supplierId?: string): ApiResponse<PurchaseOrderSupplierStats[]> =>
      api.get("/purchase-orders/stats", { params: supplierId ? { supplier_id: supplierId } : undefined }),
    /** Low-stock restock suggestions grouped by supplier. */
    reorderSuggestions: (): ApiResponse<ReorderSuggestionGroup[]> =>
      api.get("/purchase-orders/reorder-suggestions"),
    /** Accounts-payable aging: received value by supplier in day buckets. */
    apAging: (): ApiResponse<ApAgingResponse> =>
      api.get("/purchase-orders/ap-aging"),
    /** Procurement overview: pipeline counts, values, unpaid POs. */
    dashboard: (): ApiResponse<ProcurementDashboard> =>
      api.get("/purchase-orders/dashboard"),
    get: (id: string): ApiResponse<PurchaseOrder> => api.get(`/purchase-orders/${id}`),
    create: (data: PurchaseOrderCreateInput): ApiResponse<PurchaseOrder> => api.post("/purchase-orders", data),
    /** draft → submitted/approved/cancelled. Received orders are locked server-side. */
    updateStatus: (id: string, status: "draft" | "submitted" | "approved" | "cancelled"): ApiResponse<PurchaseOrder> =>
      api.patch(`/purchase-orders/${id}/status`, { status }),
    /** Omit lines to receive all outstanding quantities; notes land on the goods receipt. */
    receive: (id: string, lines?: { line_id: string; quantity: number }[], notes?: string): ApiResponse<PurchaseOrder> =>
      api.post(`/purchase-orders/${id}/receive`, {
        ...(lines ? { lines } : {}),
        ...(notes ? { notes } : {}),
      }),
    /** Supplier payments recorded against one PO. */
    payments: (id: string): ApiResponse<SupplierPayment[]> =>
      api.get(`/purchase-orders/${id}/payments`),
    /** Per-supplier statement: POs, payments, running balance + aging. */
    statement: (supplierId: string): ApiResponse<SupplierStatement> =>
      api.get(`/suppliers/${supplierId}/statement`),
    /** Record a supplier payment settling part of this PO's payable. */
    pay: (id: string, data: { amount: number; payment_method: string; payment_date: string; reference?: string }): ApiResponse<SupplierPayment> =>
      api.post(`/purchase-orders/${id}/payments`, data),
    /** One payment settled across several of the supplier's POs (per-PO allocations). */
    paySupplier: (supplierId: string, data: { allocations: { purchase_order_id: string; amount: number }[]; payment_method: string; payment_date: string; reference?: string }): ApiResponse<SupplierBulkPaymentResponse> =>
      api.post(`/suppliers/${supplierId}/payments`, data),
    /** Void a supplier payment: allocations stop counting, reversing JE posted. */
    voidPayment: (supplierId: string, paymentId: string, reason: string): ApiResponse<SupplierVoidResponse> =>
      api.post(`/suppliers/${supplierId}/payments/${paymentId}/void`, { reason }),
  },
}

export const qrService = {
  generate: (data: { reference_type: string; reference_id: string; school_id?: string; branch_id?: string }): ApiResponse<{ uuid: string }> => api.post("/qr/generate", data),
  generateBatch: (data: { student_ids: string[] }): ApiResponse<{ results: { student_id: string; reference_id: string | null; uuid: string | null; error?: string; reused?: boolean }[]; generated: number; reused: number; failed: number; total: number }> => api.post("/qr/generate-batch", data),
  validate: (uuid: string): ApiResponse<{ valid: boolean; reference_type: string; reference_id: string; message: string }> => api.get(`/qr/${uuid}`),
}

export const uploadsService = {
  image: (file: File): ApiResponse<{ url: string }> => {
    const form = new FormData()
    form.append("file", file)
    return api.post("/uploads/image", form, { headers: { "Content-Type": "multipart/form-data" } })
  },
  idDocument: (file: File): ApiResponse<{ url: string }> => {
    const form = new FormData()
    form.append("file", file)
    return api.post("/uploads/id-document", form, { headers: { "Content-Type": "multipart/form-data" } })
  },
}

export const nfcV2Service = {
  assignStudent: (data: { card_uid: string; student_id: string }): ApiResponse<NfcAssignment> => api.post("/nfc/student/assign", { card_uid: data.card_uid, reference_id: data.student_id }),
  assignStaff: (data: { card_uid: string; staff_id: string }): ApiResponse<NfcAssignment> => api.post("/nfc/staff/assign", { card_uid: data.card_uid, reference_id: data.staff_id }),
  assignParent: (data: { card_uid: string; parent_id: string }): ApiResponse<NfcAssignment> => api.post("/nfc/parent/assign", { card_uid: data.card_uid, reference_id: data.parent_id }),
  assignEmployee: (data: { card_uid: string; employee_id: string }): ApiResponse<NfcAssignment> => api.post("/nfc/employee/assign", { card_uid: data.card_uid, reference_id: data.employee_id }),
  scan: (data: { card_uid: string; scan_type?: string; reader_location?: string }): ApiResponse<{ success: boolean; card_uid: string; reference_type: string; reference_id: string; person_name: string | null; photo_url: string | null; message: string }> => api.post("/nfc/scan", data),
  bulkAssign: (items: { card_uid: string; entity_type: string; entity_id: string }[]): ApiResponse<{ success_count: number; failure_count: number; errors: Record<string, unknown>[] }> =>
    api.post("/nfc/bulk-assign", items.map(i => ({ card_type: i.entity_type, reference_id: i.entity_id, card_uid: i.card_uid }))),
  listRecentCards: (limit?: number): ApiResponse<{ card_type: string; card_id: string; reference_id: string; card_uid: string; card_tier: string; status: string; assigned_at: string | null }[]> =>
    api.get("/nfc/cards/recent", { params: limit ? { limit } : {} }),
  publicLookup: (cardUid: string): ApiResponse<{ card_uid: string; message: string }> => api.get(`/nfc/public/lookup`, { params: { card_uid: cardUid } }),
  downloadCardPdf: (cardType: string, referenceId: string): ApiResponse<Blob> =>
    api.get(`/nfc/print-card/${cardType}/${referenceId}`, { responseType: "blob" }),
  getStudentByCard: (cardUid: string): ApiResponse<Student> => api.get(`/nfc/student/by-card/${cardUid}`),
  getStaffByCard: (cardUid: string): ApiResponse<Staff> => api.get(`/nfc/staff/by-card/${cardUid}`),
  getParentByCard: (cardUid: string): ApiResponse<Parent> => api.get(`/nfc/parent/by-card/${cardUid}`),
  getEmployeeByCard: (cardUid: string): ApiResponse<CorporateEmployee> => api.get(`/nfc/employee/by-card/${cardUid}`),
  updateCardStatus: (cardType: string, cardId: string, status: string): ApiResponse<NfcAssignment> =>
    api.patch(`/nfc/card/${cardType}/${cardId}/status`, null, { params: { status } }),
  createPrintRequest: (data: { card_type: string; reference_id: string }): ApiResponse<PrintRequest> => api.post("/nfc/print-request", data),
  listPrintRequests: (statusFilter?: string): ApiResponse<PrintRequest[]> =>
    api.get("/nfc/print-requests", { params: statusFilter ? { status_filter: statusFilter } : {} }),
  processPrintRequest: (requestId: string, action: string = "approve"): ApiResponse<PrintRequest> =>
    api.patch(`/nfc/print-request/${requestId}/process`, null, { params: { action } }),
  listScanLogs: (): ApiResponse<{ timestamp: string; card_uid: string; status: string }[]> => api.get("/nfc/scan-logs"),
  // Printing desk (control-center staff only)
  printDeskAssign: (data: { card_type: string; reference_id: string; card_uid: string; request_id?: string }): ApiResponse<{ detail: string }> =>
    api.post("/nfc/print-desk/assign-card", data),
  printDeskQrSheet: (studentIds: string[]): Promise<any> =>
    api.get("/nfc/print-desk/qr-sheet", { params: { student_ids: studentIds.join(",") }, responseType: "blob" }),
}

export const cardDesignService = {
  get: (schoolId: string): ApiResponse<{ design: Record<string, unknown> }> => api.get(`/card-design/${schoolId}`),
  save: (schoolId: string, data: { design: Record<string, unknown> }): ApiResponse<{ design: Record<string, unknown> }> => api.put(`/card-design/${schoolId}`, data),
}

export const corporateService = {
  departments: {
    list: (includeInactive?: boolean): ApiResponse<CorporateDepartment[]> =>
      api.get("/corporate/departments", { params: includeInactive ? { include_inactive: true } : {} }),
    create: (data: Partial<CorporateDepartment>): ApiResponse<CorporateDepartment> => api.post("/corporate/departments", data),
    update: (id: string, data: Partial<CorporateDepartment>): ApiResponse<CorporateDepartment> => api.patch(`/corporate/departments/${id}`, data),
  },
  employees: {
    list: (params?: Record<string, unknown>): ApiResponse<CorporateEmployee[]> => api.get("/corporate/employees", { params }),
    get: (id: string): ApiResponse<CorporateEmployee> => api.get(`/corporate/employees/${id}`),
    create: (data: Partial<CorporateEmployee>): ApiResponse<CorporateEmployee> => api.post("/corporate/employees", data),
    update: (id: string, data: Partial<CorporateEmployee>): ApiResponse<CorporateEmployee> => api.patch(`/corporate/employees/${id}`, data),
    delete: (id: string): ApiResponse<void> => api.delete(`/corporate/employees/${id}`),
  },
  dashboard: (): ApiResponse<Record<string, unknown>> => api.get("/corporate/dashboard"),
}

export const licenseService = {
  verify: (key: string): ApiResponse<{ valid: boolean; school_name?: string }> => api.post("/licenses/verify", { key }),
  activate: (key: string): ApiResponse<License> => api.post("/licenses/activate", { key }),
  list: (): ApiResponse<License[]> => api.get("/licenses"),
  get: (id: string): ApiResponse<License> => api.get(`/licenses/${id}`),
  create: (data: Partial<License>): ApiResponse<License> => api.post("/licenses", data),
  updateStatus: (id: string, status: string): ApiResponse<License> => api.patch(`/licenses/${id}/status`, { status }),
}

export const libraryService = {
  books: {
    list: (params?: Record<string, unknown>): ApiResponse<Book[]> => api.get("/library/books", { params }),
    create: (data: Partial<Book>): ApiResponse<Book> => api.post("/library/books", data),
  },
  categories: {
    list: (): ApiResponse<InventoryCategory[]> => api.get("/library/categories"),
    create: (data: Partial<InventoryCategory>): ApiResponse<InventoryCategory> => api.post("/library/categories", data),
  },
  borrowings: {
    list: (params?: Record<string, unknown>): ApiResponse<Borrowing[]> => api.get("/library/borrowings", { params }),
    // §10.33: matches BorrowingCreate schema — the old {book_id, member_id}
    // payload was rejected with 422 on every attempt from the borrow page.
    borrow: (data: { book_id: string; borrower_type: string; borrower_id: string; due_date: string }): ApiResponse<Borrowing> =>
      api.post("/library/borrowings", data),
    return: (id: string): ApiResponse<Borrowing> => api.post(`/library/borrowings/${id}/return`),
  },
}

export const cafeteriaService = {
  products: {
    list: (params?: Record<string, unknown>): ApiResponse<CafeteriaProduct[]> => api.get("/cafeteria/products", { params }),
    create: (data: Partial<CafeteriaProduct>): ApiResponse<CafeteriaProduct> => api.post("/cafeteria/products", data),
    update: (id: string, data: Partial<CafeteriaProduct>): ApiResponse<CafeteriaProduct> => api.patch(`/cafeteria/products/${id}`, data),
  },
  orders: {
    list: (params?: Record<string, unknown>): ApiResponse<CafeteriaOrder[]> => api.get("/cafeteria/orders", { params }),
    create: (data: Partial<CafeteriaOrder>): ApiResponse<CafeteriaOrder> => api.post("/cafeteria/orders", data),
    updateStatus: (id: string, status: string): ApiResponse<CafeteriaOrder> => api.patch(`/cafeteria/orders/${id}/status`, { status }),
  },
  reports: {
    list: (params?: Record<string, unknown>): ApiResponse<any[]> => api.get("/reports/cafeteria", { params }),
  },
}

export const deviceReviewService = {
  list: (status?: string): ApiResponse<{ id: string; status: string; requested_at: string }[]> =>
    api.get("/licenses/device-changes", { params: status ? { status_filter: status } : {} }),
  approve: (id: string, note?: string): ApiResponse<void> => api.post(`/licenses/device-changes/${id}/approve`, { note }),
  reject: (id: string, note?: string): ApiResponse<void> => api.post(`/licenses/device-changes/${id}/reject`, { note }),
  autoApprove: (): ApiResponse<{ approved: number }> => api.post("/licenses/device-changes/auto-approve"),
}

export const auditService = {
  list: (params?: Record<string, unknown>): ApiResponse<AuditLog[]> => api.get("/audit-logs", { params }),
}

export const setupWizardService = {
  status: (): ApiResponse<{ steps: Record<string, boolean>; all_done: boolean }> => api.get("/setup/wizard-status"),
}

export const setupService = {
  status: (): ApiResponse<{ setup_complete: boolean }> => api.get("/setup/status"),
  activateStatus: (): ApiResponse<{ activated: boolean }> => api.get("/activate/status"),
  validateLicense: (data: { key: string }): ApiResponse<{ valid: boolean }> => api.post("/activate/validate", data),
  activateInitialize: (data: Record<string, unknown>): ApiResponse<{ success: boolean }> => api.post("/activate/initialize", data),
  validateLicenseType: (key: string): ApiResponse<{ type: string }> => api.post("/activate/validate-type", { key }),
  initializeMain: (data: Record<string, unknown>): ApiResponse<{ success: boolean }> => api.post("/activate/initialize-main", data),
  initializeBranch: (data: Record<string, unknown>): ApiResponse<{ success: boolean }> => api.post("/activate/initialize-branch", data),
  createEmployee: (data: Record<string, unknown>): ApiResponse<Staff> => api.post("/employees/create", data),
  createSchool: (data: Record<string, unknown>): ApiResponse<{ id: string; name: string }> => api.post("/setup/school", data),
  createBranch: (data: Partial<Branch>): ApiResponse<Branch> => api.post("/setup/branch", data),
  createAdmin: (data: Record<string, unknown>): ApiResponse<UserProfile> => api.post("/setup/admin", data),
  verifySuperAdminContact: (phone: string, email: string): ApiResponse<{ verified: boolean }> =>
    api.post("/auth/verify-super-admin-contact", { phone, email }),
  // Recovery-code reset (license-key-only reset was REMOVED from the backend by design —
  // see ResetPasswordRequest in schemas/license.py: license keys are widely shared, so
  // key-only reset allowed full account takeover). Admin mints a code via /activate/recovery/issue.
  resetPassword: (data: { employee_id: string; recovery_code: string; new_password: string }): ApiResponse<void> =>
    api.post("/activate/recovery/reset", data),
  installerStatus: (): ApiResponse<{ server_identity_exists: boolean; setup_complete: boolean }> => api.get("/installer/status"),
  installerWhoami: (): ApiResponse<{ role: string; email: string }> => api.get("/installer/whoami"),
  installerInitSuperAdmin: (data: { email: string; password: string }): ApiResponse<{ success: boolean }> => api.post("/installer/initialize-super-admin", data),
  installerInitMain: (data: { fingerprint: string; school_id: string; main_license: string; admin_email: string; admin_password: string }): ApiResponse<{ success: boolean }> => api.post("/installer/initialize-main", data),
  installerInitBranch: (data: { branch_name: string; branch_code: string; license_key: string }): ApiResponse<{ success: boolean }> => api.post("/installer/initialize-branch", data),
  installerVerifyLicense: (data: { license_key: string; school_id?: string }): ApiResponse<{ valid: boolean; school_name?: string; school_code?: string; valid_until?: string; license_type?: string; max_users?: number; message?: string }> => api.post("/installer/verify-license", data),
}

export const branchService = {
  list: (params?: Record<string, unknown>): ApiResponse<(Branch & { student_count?: number })[]> => api.get("/branches", { params }),
  create: (data: Partial<Branch>): ApiResponse<Branch> => api.post("/branches", data),
  get: (id: string): ApiResponse<Branch> => api.get(`/branches/${id}`),
  update: (id: string, data: Partial<Branch>): ApiResponse<Branch> => api.patch(`/branches/${id}`, data),
  delete: (id: string): ApiResponse<void> => api.delete(`/branches/${id}`),
}

export const schoolService = {
  list: (params?: Record<string, unknown>): ApiResponse<{ id: string; name: string; code: string }[]> => api.get("/schools", { params }),
  get: (id: string): ApiResponse<{ id: string; name: string; code: string }> => api.get(`/schools/${id}`),
  overview: (params?: Record<string, unknown>): ApiResponse<{ schools: any[]; total: number }> => api.get("/schools/overview", { params }),
}

export const telegramService = {
  status: (): ApiResponse<{ connected: boolean; bot_name?: string }> => api.get("/telegram/bot/status"),
  connect: (data: { bot_token: string }): ApiResponse<{ connected: boolean }> => api.post("/telegram/bot/connect", data),
  disconnect: (): ApiResponse<{ connected: boolean }> => api.delete("/telegram/bot/disconnect"),
  linkToken: (): ApiResponse<{ url: string }> => api.post("/telegram/link-token"),
  linkStatus: (): ApiResponse<{ linked: boolean; telegram_on: boolean; bot_available: boolean; bot_username: string | null }> =>
    api.get("/telegram/link-status"),
}

export const notificationService = {
  getPreferences: (): ApiResponse<NotificationPreferences> => api.get("/notifications/preferences"),
  updatePreferences: (data: Partial<NotificationPreferences>): ApiResponse<NotificationPreferences> => api.put("/notifications/preferences", data),
}

export const dashboardService = {
  overview: (): ApiResponse<DashboardOverview> => api.get("/dashboard/overview"),
  trends: (months?: number): ApiResponse<DashboardTrends> => api.get("/dashboard/trends", { params: { months } }),
}

export const studentPortalService = {
  dashboard: (): ApiResponse<StudentPortalDashboard> => api.get("/student-portal/dashboard"),
  idCard: (): ApiResponse<StudentIdCard> => api.get("/student-portal/id-card"),
  finance: (): ApiResponse<Record<string, unknown>> => api.get("/student-portal/finance"),
  documents: (): ApiResponse<Record<string, unknown>[]> => api.get("/student-portal/documents"),
}

export interface UpdateStatus {
  configured: boolean
  current_version: string
  latest_version?: string
  update_available: boolean
  is_mandatory?: boolean
  changelog?: string
  file_size?: number
  message?: string
  installation?: string
  note?: string
  checked_at?: string
}

export const systemService = {
  updateStatus: (): ApiResponse<UpdateStatus> => api.get("/health/update-status"),
}

export const platformService = {
  adminDashboard: (): ApiResponse<Record<string, unknown>> => api.get("/platform/admin/dashboard"),
  platformHealth: (): ApiResponse<Record<string, unknown>> => api.get("/platform/health"),
  dailyReport: (date?: string): ApiResponse<Record<string, unknown>> => api.get("/platform/reports/daily", { params: { date_str: date } }),
  monthlyReport: (month?: number, year?: number): ApiResponse<Record<string, unknown>> => api.get("/platform/reports/monthly", { params: { month, year } }),
  schoolReport: (): ApiResponse<Record<string, unknown>[]> => api.get("/platform/reports/schools"),
  fleetHealth: (): ApiResponse<{ generated_at: string; summary: { total_schools: number; online: number; offline_over_24h: number; security_events_24h: number }; schools: { id: string; name: string; code: string; is_active: boolean; online: boolean; last_seen: string | null; offline_for_hours: number | null; last_version: string | null; license_status: string | null; license_valid_until: string | null; active_users: number; security_events_24h: number; cpu_percent: number | null; backup_healthy: boolean | null; cpu_history: { received_at: string | null; cpu_percent: number | null }[] }[]; backup_unhealthy: number }> => api.get("/platform/fleet-health"),
}

export const announcementService = {
  list: (params?: Record<string, unknown>): ApiResponse<{ id: string; title: string; content: string; target_roles: string; is_published: boolean; created_at: string }[]> =>
    api.get("/announcements", { params }),
  create: (data: { title: string; content: string; target_roles?: string }): ApiResponse<{ id: string; title: string; content: string }> => api.post("/announcements", data),
  delete: (id: string): ApiResponse<void> => api.delete(`/announcements/${id}`),
}
