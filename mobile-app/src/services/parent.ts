import { apiGet, apiPost } from "./api"
import type { BehaviorSummary, CalendarEvent, PeriodItem, RankInfo } from "./periods"
import type { ChatThreadItem } from "./chat"

export interface ParentGrade {
  subject: string
  exam: string
  score: number
  grade?: string | null
  max_score: number
}

export interface ParentFee {
  label: string
  amount: string
  paid: string
  due?: string | null
  status: string
}

export interface ParentAssignment {
  id: string
  title: string
  subject?: string | null
  due_date?: string | null
  status?: string | null
}

export interface ParentBookBorrowing {
  id: string
  title: string
  author?: string | null
  borrow_date?: string | null
  due_date?: string | null
  return_date?: string | null
  status?: string | null
  fine_amount: number
}

export interface ParentChild {
  id: string
  full_name: string
  student_id: string
  class_name: string
  class_code: string
  relationship: string
  attendance_pct: number
  photo_url?: string | null
  grades: ParentGrade[]
  fees: ParentFee[]
  /** የዛሬ 1–7 ክፍሎች — same periods the child sees in school. */
  today_periods?: PeriodItem[]
  period_summary?: {
    current_period: number | null
    current_subject: string | null
    next_period: number | null
    next_subject: string | null
    next_start_time: string | null
    total_periods: number
  }
  /** የውጤት ካርድ — rank inside the class. */
  rank?: RankInfo
  homeroom_teacher?: string | null
  /** ATM / wallet card — the child's own balance. */
  wallet_balance?: number
  behavior?: BehaviorSummary
  assignments?: ParentAssignment[]
  library?: { items: ParentBookBorrowing[]; total_fine: number; count: number }
}

export interface ParentNote {
  id: string
  thread_id: string
  student_id?: string | null
  kind: string
  body: string
  sender_id: string
  created_at?: string | null
}

export interface ParentDashboard {
  parent: { id: string; full_name: string; phone?: string | null }
  children: ParentChild[]
  /** የትምህርት ቤት የቀን መቁጠሪያ — school calendar. */
  calendar?: CalendarEvent[]
  /** የመልዕክት ገጽ — conversations with the teachers. */
  threads?: ChatThreadItem[]
  /** የመምህር ሰላም — notes written by the teacher to the parent. */
  notes?: ParentNote[]
}

export interface ParentInvoice {
  id: string
  invoice_number: string
  student_id: string
  student_name: string
  total_amount: number
  paid_amount: number
  balance: number
  status: string
  due_date?: string | null
  issue_date?: string | null
  lines: { description: string; amount: number }[]
}

export interface ParentPaymentChild {
  id: string
  name: string
  student_id: string
  total_fees: number
  paid_amount: number
  outstanding_balance: number
}

export interface PaymentHistoryItem {
  id: string
  amount: number
  method: string
  date?: string | null
  status: string
  receipt_id?: string | null
  receipt_number?: string | null
}

export interface ParentPaymentDashboard {
  parent_id: string
  total_outstanding: number
  total_paid: number
  children: ParentPaymentChild[]
  payment_history: PaymentHistoryItem[]
  recent_invoices: ParentInvoice[]
}

export interface Receipt {
  id: string
  receipt_number: string
  amount_paid: number
  payment_method: string
  payment_date: string
  status: string
  transaction_id?: string | null
}

export function fetchParentDashboard(baseUrl: string): Promise<ParentDashboard> {
  return apiGet<ParentDashboard>(baseUrl, "/parent-portal/dashboard")
}

export function fetchParentPaymentDashboard(baseUrl: string): Promise<ParentPaymentDashboard> {
  return apiGet<ParentPaymentDashboard>(baseUrl, "/parent-payments/dashboard")
}

export function fetchParentInvoices(baseUrl: string): Promise<ParentInvoice[]> {
  return apiGet<ParentInvoice[]>(baseUrl, "/parent-payments/invoices")
}

export function fetchReceipts(baseUrl: string): Promise<Receipt[]> {
  return apiGet<Receipt[]>(baseUrl, "/parent-payments/receipts")
}

export interface MakePaymentResult {
  id: string
  payment_number: string
  amount: number
  payment_method: string
  payment_date?: string | null
  status: string
}

export function makeParentPayment(
  baseUrl: string,
  invoiceId: string,
  amount: number,
): Promise<MakePaymentResult> {
  return apiPost<MakePaymentResult>(baseUrl, "/parent-portal/payments", {
    invoice_id: invoiceId,
    amount,
    payment_method: "cash",
    payment_date: new Date().toISOString().slice(0, 10),
  })
}
