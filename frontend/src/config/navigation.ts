import {
  LayoutDashboard, Users, Building2, GitBranch, Key, Shield,
  FileText, ClipboardList, Settings, UserCog, GraduationCap,
  UserCheck, DollarSign, Package, UserCircle, BookOpen, Coffee,
  Upload, ArrowUp, ArrowRightLeft, QrCode, CreditCard,
  Calendar, ClipboardCheck, FileSpreadsheet, Award,
  MessageSquare, User, Receipt, Wallet, Notebook,
  TrendingDown, Briefcase, PiggyBank, BarChart3, HardDrive, Calculator,
  Truck, ShoppingCart, ArrowDown, TrendingUp, Monitor,
  Plus, Activity, Bell, Megaphone, Download, Printer, Palette, Radio,
  Building, Scale, Coins, Radar, LifeBuoy, Smile, type LucideIcon,
} from "lucide-react"

import { ROLE_DASHBOARD, ROLE_PREFIXES } from "@/config/roles"
export { ROLE_DASHBOARD, ROLE_PREFIXES }

export interface NavItem {
  href: string
  label: string
  icon: LucideIcon
}

export interface NavSection {
  section: string
  items: NavItem[]
}

export const SUPER_ADMIN_NAV: NavSection[] = [
  { section: "Main", items: [{ href: "/super-admin/dashboard", label: "Dashboard", icon: LayoutDashboard }] },
  { section: "Operations", items: [
    { href: "/super-admin/schools", label: "All Schools", icon: Building2 },
    { href: "/super-admin/schools/new", label: "New School", icon: Plus },
    { href: "/super-admin/fleet", label: "Fleet Health", icon: Radar },
  ]},
  { section: "Licensing", items: [
    { href: "/super-admin/licenses", label: "License Keys", icon: Key },
    { href: "/super-admin/licenses/new", label: "Generate License", icon: Plus },
    { href: "/super-admin/device-changes", label: "Device Changes", icon: Monitor },
  ]},
  { section: "Production", items: [
    { href: "/super-admin/card-print", label: "Card Printing", icon: Printer },
  ]},
  { section: "Finance", items: [
    { href: "/super-admin/revenue", label: "Financial Control", icon: DollarSign },
  ]},
  { section: "Users", items: [
    { href: "/super-admin/admins", label: "School Admins", icon: Shield },
    { href: "/super-admin/users", label: "Internal Staff", icon: Users },
  ]},
  { section: "Engagement", items: [
    { href: "/super-admin/support", label: "Support Center", icon: MessageSquare },
  ]},
  { section: "Developer Tools", items: [
    { href: "/super-admin/monitoring", label: "System Health", icon: Activity },
    { href: "/super-admin/backups", label: "Backup Manager", icon: HardDrive },
    { href: "/super-admin/reports", label: "Reports", icon: FileText },
    { href: "/super-admin/audit", label: "Audit Center", icon: ClipboardList },
  ]},
  // ZEN-011: platform-wide revenue/services views existed but no nav linked them.
  { section: "Platform", items: [
    { href: "/platform/admin", label: "Platform Revenue", icon: BarChart3 },
    { href: "/platform/services", label: "Platform Services", icon: CreditCard },
  ]},
  { section: "System", items: [
    { href: "/super-admin/settings", label: "Settings", icon: Settings },
    // ZEN-011: the whole backup UI was unreachable by clicking.
    { href: "/super-admin/backups", label: "Backups", icon: HardDrive },
  ]},
]

export const ADMIN_NAV: NavSection[] = [
  { section: "Main", items: [
    { href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/admin/setup", label: "Setup Wizard", icon: Activity },
  ] },
  { section: "Students", items: [
    { href: "/admin/students", label: "All Students", icon: Users },
    { href: "/admin/students/register", label: "Register New", icon: Plus },
  ]},
  { section: "Management", items: [
    { href: "/admin/branches", label: "Branches", icon: GitBranch },
    { href: "/admin/directors", label: "Directors", icon: UserCog },
    { href: "/admin/academic-years", label: "Academic Years", icon: Calendar },
    { href: "/admin/classes", label: "Classes & Sections", icon: GraduationCap },
    { href: "/admin/timetable", label: "Timetable Builder", icon: Calendar },
    { href: "/admin/subjects", label: "Subjects", icon: BookOpen },
    { href: "/admin/report-cards", label: "Report Cards", icon: Award },
    // §10.34: the only exam-management page; unreachable until now (no nav entry).
    { href: "/academic/exams", label: "Exams", icon: ClipboardCheck },
    { href: "/admin/school", label: "School Profile", icon: Building2 },
  ]},
  { section: "Communication", items: [
    { href: "/admin/announcements", label: "Announcements", icon: Megaphone },
    { href: "/admin/telegram", label: "Telegram Bot", icon: MessageSquare },
  ]},
  // ZEN-011: the offline password-recovery workflow had no navigation entry.
  { section: "Security", items: [
    { href: "/admin/password-recovery", label: "Password Recovery", icon: Key },
  ]},
  { section: "Monitoring", items: [
    { href: "/admin/reports", label: "Reports", icon: FileText },
    { href: "/admin/analytics", label: "Analytics", icon: BarChart3 },
    { href: "/admin/exports", label: "Data Export", icon: Download },
    { href: "/admin/audit", label: "Audit Logs", icon: ClipboardList },
    { href: "/admin/device-changes", label: "Device Changes", icon: Monitor },
    { href: "/admin/settings", label: "Settings", icon: Settings },
  ]},
]

export const DIRECTOR_NAV: NavSection[] = [
  { section: "Main", items: [{ href: "/director/dashboard", label: "Dashboard", icon: LayoutDashboard }] },
  { section: "Staff", items: [
    { href: "/director/teachers", label: "Teachers", icon: GraduationCap },
    { href: "/director/teachers/new", label: "New Teacher", icon: GraduationCap },
    { href: "/director/staff", label: "Staff", icon: Users },
    { href: "/director/staff/new", label: "New Staff", icon: Users },
    { href: "/director/registrars", label: "Registrars", icon: UserCheck },
    { href: "/director/registrars/new", label: "New Registrar", icon: UserCheck },
  ]},
  // §10.34: exam management lives at /academic/exams; directors hold TEACHER_CREATE
  // so they can create exams, but the page had no navigation entry before.
  { section: "Academics", items: [
    { href: "/academic/exams", label: "Exams", icon: ClipboardCheck },
    { href: "/director/timetable", label: "Timetable", icon: Calendar },
    { href: "/director/attendance", label: "Attendance", icon: UserCheck },
    { href: "/director/gradebooks", label: "Gradebooks", icon: FileSpreadsheet },
    { href: "/director/calendar", label: "Calendar", icon: Calendar },
  ]},
  { section: "Oversight", items: [
    { href: "/director/messages", label: "Communication", icon: MessageSquare },
    { href: "/director/finance", label: "Finance", icon: DollarSign },
    { href: "/director/inventory", label: "Inventory", icon: Package },
    { href: "/director/hr", label: "HR", icon: UserCircle },
    { href: "/director/library", label: "Library", icon: BookOpen },
    { href: "/director/cafeteria", label: "Cafeteria", icon: Coffee },
  ]},
  { section: "Monitoring", items: [
    { href: "/director/reports", label: "Reports", icon: FileText },
    { href: "/director/audit", label: "Audit", icon: ClipboardList },
  ]},
]

export const REGISTRAR_NAV: NavSection[] = [
  { section: "Main", items: [{ href: "/registrar/dashboard", label: "Dashboard", icon: LayoutDashboard }] },
  { section: "Students", items: [
    { href: "/registrar/students", label: "All Students", icon: Users },
    { href: "/registrar/students/new", label: "Register New", icon: Upload },
    { href: "/registrar/students/import", label: "Bulk Import", icon: Upload },
    { href: "/registrar/promotions", label: "Promotions", icon: ArrowUp },
    { href: "/registrar/transfers", label: "Transfers", icon: ArrowRightLeft },
  ]},
  { section: "Parents", items: [{ href: "/registrar/parents", label: "Parents", icon: UserCircle }] },
  { section: "Tools", items: [
    { href: "/registrar/qr", label: "QR Codes", icon: QrCode },
    { href: "/registrar/nfc", label: "NFC Cards", icon: CreditCard },
    { href: "/registrar/documents", label: "Documents", icon: FileText },
  ]},
]

export const TEACHER_NAV: NavSection[] = [
  { section: "Main", items: [
    { href: "/teacher/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/teacher/timetable", label: "My Timetable", icon: Calendar },
  ]},
  { section: "Teaching", items: [
    { href: "/teacher/students", label: "Students", icon: Users },
    { href: "/teacher/attendance", label: "Attendance", icon: ClipboardCheck },
    { href: "/teacher/grades", label: "Gradebook", icon: FileSpreadsheet },
    { href: "/teacher/results", label: "Results", icon: Award },
    { href: "/teacher/marksheet", label: "Mark Sheet", icon: FileSpreadsheet },
  ]},
  { section: "Communication", items: [
    { href: "/teacher/messages", label: "Messages", icon: MessageSquare },
    { href: "/teacher/chat", label: "Chat", icon: MessageSquare },
    { href: "/teacher/behaviour", label: "Behaviour", icon: Smile },
    { href: "/teacher/profile", label: "Profile", icon: User },
  ]},
]

export const FINANCE_NAV: NavSection[] = [
  { section: "Main", items: [{ href: "/finance/dashboard", label: "Dashboard", icon: LayoutDashboard }] },
  { section: "Billing", items: [
    { href: "/finance/billing", label: "Billing", icon: Receipt },
    { href: "/finance/invoices", label: "Invoices", icon: FileText },
    { href: "/finance/payments", label: "Payments", icon: DollarSign },
    { href: "/finance/wallets", label: "Wallets", icon: Wallet },
    { href: "/finance/fee-collection", label: "Fee Collection", icon: Coins },
  ]},
  { section: "Accounting", items: [
    { href: "/finance/ledger", label: "Ledger", icon: BookOpen },
    { href: "/finance/journal", label: "Journal", icon: Notebook },
    { href: "/finance/approvals", label: "Approvals", icon: ClipboardCheck },
    { href: "/finance/trial-balance", label: "Trial Balance", icon: Scale },
    { href: "/finance/ar-aging", label: "AR Aging", icon: TrendingUp },
    { href: "/finance/ap-aging", label: "AP Aging", icon: Calculator },
    { href: "/finance/reconciliation", label: "Reconciliation", icon: Scale },
    { href: "/finance/expenses", label: "Expenses", icon: TrendingDown },
  ]},
  { section: "HR Finance", items: [
    { href: "/finance/payroll", label: "Payroll", icon: Briefcase },
    { href: "/finance/budgets", label: "Budgets", icon: PiggyBank },
  ]},
  { section: "Reports", items: [{ href: "/finance/reports", label: "Reports", icon: BarChart3 }] },
]

export const INVENTORY_NAV: NavSection[] = [
  { section: "Main", items: [{ href: "/inventory/dashboard", label: "Dashboard", icon: LayoutDashboard }] },
  { section: "Stock", items: [
    { href: "/inventory/items", label: "Items", icon: Package },
    { href: "/inventory/assets", label: "Assets", icon: HardDrive },
    { href: "/inventory/suppliers", label: "Suppliers", icon: Truck },
    { href: "/inventory/transfers", label: "Transfers", icon: ArrowRightLeft },
  ]},
  { section: "Procurement", items: [
    { href: "/inventory/procurement", label: "Overview", icon: TrendingUp },
    { href: "/inventory/purchases", label: "Purchases", icon: ShoppingCart },
  ] },
  { section: "Reports", items: [{ href: "/inventory/reports", label: "Reports", icon: BarChart3 }] },
]

export const HR_NAV: NavSection[] = [
  { section: "Main", items: [{ href: "/hr/dashboard", label: "Dashboard", icon: LayoutDashboard }] },
  { section: "People", items: [
    { href: "/hr/employees", label: "Employees", icon: Users },
    { href: "/hr/contracts", label: "Contracts", icon: FileText },
    { href: "/hr/attendance", label: "Attendance", icon: ClipboardCheck },
  ]},
  { section: "Management", items: [
    { href: "/hr/leave-requests", label: "Leave Requests", icon: Calendar },
    { href: "/hr/performance", label: "Performance", icon: Award },
    { href: "/hr/recruitment", label: "Recruitment", icon: Briefcase },
  ]},
  { section: "Compensation", items: [{ href: "/hr/payroll", label: "Payroll", icon: DollarSign }] },
  { section: "Reports", items: [{ href: "/hr/reports", label: "Reports", icon: BarChart3 }] },
]

export const LIBRARY_NAV: NavSection[] = [
  { section: "Main", items: [{ href: "/library/dashboard", label: "Dashboard", icon: LayoutDashboard }] },
  { section: "Books", items: [
    { href: "/library/books", label: "Books", icon: BookOpen },
    { href: "/library/members", label: "Members", icon: Users },
    { href: "/library/borrow", label: "Borrow", icon: ArrowUp },
    { href: "/library/returns", label: "Returns", icon: ArrowDown },
    { href: "/library/fines", label: "Fines", icon: DollarSign },
  ]},
  { section: "Reports", items: [{ href: "/library/reports", label: "Reports", icon: BarChart3 }] },
]

export const CAFETERIA_NAV: NavSection[] = [
  { section: "Main", items: [
    { href: "/cafeteria/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/cafeteria/pos", label: "POS Terminal", icon: ShoppingCart },
  ]},
  { section: "Products", items: [
    { href: "/cafeteria/products", label: "Products", icon: Coffee },
    { href: "/cafeteria/orders", label: "Orders", icon: ShoppingCart },
    { href: "/cafeteria/sales", label: "Sales", icon: TrendingUp },
  ]},
  { section: "Finance", items: [
    { href: "/cafeteria/wallet", label: "Wallet Top-up", icon: Wallet },
    { href: "/cafeteria/reports", label: "Reports", icon: BarChart3 },
  ]},
]

export const AUDITOR_NAV: NavSection[] = [
  { section: "Main", items: [{ href: "/audit/dashboard", label: "Dashboard", icon: LayoutDashboard }] },
  { section: "Audit", items: [
    { href: "/audit/logs", label: "Audit Logs", icon: ClipboardList },
    { href: "/audit/security", label: "Security", icon: Shield },
    { href: "/audit/reports", label: "Reports", icon: FileText },
  ]},
]

export const PARENT_NAV: NavSection[] = [
  { section: "Main", items: [
    { href: "/parent/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/parent/children", label: "My Children", icon: Users },
  ]},
  { section: "Academic", items: [
    { href: "/parent/attendance", label: "Attendance", icon: ClipboardCheck },
    { href: "/parent/results", label: "Results", icon: Award },
    { href: "/parent/report-cards", label: "Report Cards", icon: FileSpreadsheet },
  ]},
  { section: "Finance", items: [
    { href: "/parent/wallet", label: "Wallet", icon: Wallet },
    { href: "/parent/payments", label: "Payments", icon: DollarSign },
  ]},
  { section: "Communication", items: [
    { href: "/parent/messages", label: "Messages", icon: MessageSquare },
    { href: "/parent/chat", label: "Chat", icon: MessageSquare },
    { href: "/parent/behaviour", label: "Behaviour", icon: Smile },
    { href: "/parent/notifications", label: "Notifications", icon: Bell },
    { href: "/parent/profile", label: "Profile", icon: User },
  ]},
]

export const CORPORATE_NAV: NavSection[] = [
  { section: "Main", items: [
    { href: "/corporate/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/corporate/setup", label: "Setup Wizard", icon: Activity },
  ]},
  { section: "People", items: [
    { href: "/corporate/employees", label: "Employees", icon: Users },
    { href: "/corporate/employees/new", label: "New Employee", icon: Plus },
  ]},
  { section: "Organization", items: [
    { href: "/corporate/departments", label: "Departments", icon: Building },
    { href: "/corporate/departments/new", label: "New Department", icon: Plus },
  ]},
  { section: "Cards & Access", items: [
    { href: "/corporate/nfc-scan", label: "NFC Scan", icon: CreditCard },
    { href: "/corporate/qr-scan", label: "QR Scan", icon: QrCode },
    { href: "/corporate/bulk-assign", label: "Bulk Assign", icon: Upload },
    { href: "/corporate/card-design", label: "Card Designer", icon: Palette },
    { href: "/corporate/card-printing", label: "Card Printing", icon: Printer },
    { href: "/corporate/scan-logs", label: "Scan Logs", icon: ClipboardList },
    { href: "/corporate/scan-monitor", label: "Scan Monitor", icon: Radio },
  ]},
  { section: "Oversight", items: [
    { href: "/corporate/reports", label: "Reports", icon: FileText },
    { href: "/corporate/audit", label: "Audit Logs", icon: ClipboardList },
  ]},
]

export const STUDENT_NAV: NavSection[] = [
  { section: "Main", items: [{ href: "/student/dashboard", label: "Dashboard", icon: LayoutDashboard }] },
  { section: "Academic", items: [
    { href: "/student/attendance", label: "My Attendance", icon: ClipboardCheck },
    { href: "/student/results", label: "My Results", icon: Award },
    { href: "/student/report-cards", label: "Report Cards", icon: FileSpreadsheet },
    { href: "/student/timetable", label: "Timetable", icon: Calendar },
    { href: "/student/assignments", label: "Assignments", icon: FileText },
  ]},
  { section: "Finance", items: [{ href: "/student/wallet", label: "Wallet", icon: Wallet }] },
  { section: "Communication", items: [
    { href: "/student/chat", label: "Chat", icon: MessageSquare },
    { href: "/student/behaviour", label: "Behaviour", icon: Smile },
  ] },
  { section: "Account", items: [
    { href: "/student/id-card", label: "My ID Card", icon: CreditCard },
    { href: "/student/profile", label: "Profile", icon: User },
  ] },
]

export interface RoleAccent {
  hue: number
  label: string
}

export const ROLE_ACCENT: Record<string, RoleAccent> = {
  SUPER_ADMIN: { hue: 265, label: "Violet" },
  ADMIN: { hue: 220, label: "Blue" },
  DIRECTOR: { hue: 200, label: "Cyan" },
  REGISTRAR: { hue: 280, label: "Purple" },
  TEACHER: { hue: 160, label: "Green" },
  FINANCE: { hue: 140, label: "Emerald" },
  INVENTORY: { hue: 35, label: "Amber" },
  HR: { hue: 340, label: "Rose" },
  LIBRARY: { hue: 30, label: "Orange" },
  CAFETERIA: { hue: 15, label: "Red-Orange" },
  AUDITOR: { hue: 250, label: "Indigo" },
  PARENT: { hue: 190, label: "Teal" },
  STUDENT: { hue: 100, label: "Lime" },
  ZENOVA_CORPORATE_ADMIN: { hue: 145, label: "Corporate Green" },
  ZENOVA_CARD_OFFICER: { hue: 280, label: "Card Purple" },
  ZENOVA_SUPPORT: { hue: 40, label: "Support Amber" },
  DEFAULT: { hue: 220, label: "Blue" },
}

// ─── ZENOVA CC staff lanes (narrow tooling, not the tenant corporate lane) ───
export const ZENOVA_CARD_OFFICER_NAV: NavSection[] = [
  { section: "Card Print", items: [
    { href: "/super-admin/card-print", label: "Card Print Desk", icon: Printer },
  ]},
]

export const ZENOVA_SUPPORT_NAV: NavSection[] = [
  { section: "Support", items: [
    { href: "/super-admin/support", label: "Support Center", icon: LifeBuoy },
    { href: "/super-admin/fleet", label: "Fleet Health", icon: Radar },
  ]},
]

export const ZENOVA_CORPORATE_ADMIN_NAV: NavSection[] = [
  { section: "Control Center", items: [
    { href: "/super-admin/fleet", label: "Fleet Health", icon: Radar },
    { href: "/super-admin/revenue", label: "Financial Control", icon: DollarSign },
  ]},
]

export const ROLE_NAV_MAP: Record<string, NavSection[]> = {
  SUPER_ADMIN: SUPER_ADMIN_NAV,
  ADMIN: ADMIN_NAV,
  DIRECTOR: DIRECTOR_NAV,
  REGISTRAR: REGISTRAR_NAV,
  TEACHER: TEACHER_NAV,
  FINANCE: FINANCE_NAV,
  INVENTORY: INVENTORY_NAV,
  HR: HR_NAV,
  LIBRARY: LIBRARY_NAV,
  CAFETERIA: CAFETERIA_NAV,
  AUDITOR: AUDITOR_NAV,
  PARENT: PARENT_NAV,
  STUDENT: STUDENT_NAV,
  ZENOVA_CORPORATE_ADMIN: ZENOVA_CORPORATE_ADMIN_NAV,
  ZENOVA_CARD_OFFICER: ZENOVA_CARD_OFFICER_NAV,
  ZENOVA_SUPPORT: ZENOVA_SUPPORT_NAV,
}
