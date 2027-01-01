from app.database import Base
from app.models.academic_year import AcademicYear, Semester
from app.models.account import Account
from app.models.announcement import Announcement
from app.models.archive import ArchivedRecord, ArchiveJob
from app.models.assignment import Assignment
from app.models.attendance import Attendance
from app.models.attendance_batch import AttendanceBatch
from app.models.audit_log import AuditLog
from app.models.behavior import BehaviorRecord
from app.models.branch import Branch
from app.models.budget import Budget, BudgetItem
from app.models.cafeteria import CafeteriaOrder, CafeteriaOrderItem, CafeteriaProduct
from app.models.card_design import CardDesign
from app.models.card_print_request import CardPrintRequest
from app.models.chat import ChatMessage, ChatParticipant, ChatThread
from app.models.class_ import ClassGrade
from app.models.classroom import Classroom
from app.models.communication import Announcement as CommunicationAnnouncement
from app.models.communication import Message, Notification
from app.models.conflict_log import ConflictLog
from app.models.contract import EmployeeContract
from app.models.corporate_department import CorporateDepartment
from app.models.corporate_employee import CorporateEmployee
from app.models.currency import Currency
from app.models.device_change_request import DeviceChangeRequest
from app.models.device_fingerprint import DeviceFingerprint
from app.models.employee_card import EmployeeCard
from app.models.event import Event
from app.models.exam import Exam, ExamResult, ExamType
from app.models.fee import FeeAssignment, FeeStructure, FeeType
from app.models.heartbeat import SchoolHeartbeat
from app.models.inventory import InventoryCategory, InventoryItem, StockMovement, Supplier
from app.models.inventory_asset import InventoryAsset
from app.models.invoice import Invoice, InvoiceLine
from app.models.journal import JournalEntry, JournalLine
from app.models.leave import LeaveBalance, LeaveRequest, LeaveType
from app.models.library import Book, BookBorrowing, BookCategory
from app.models.library_fine import LibraryFine
from app.models.library_member import LibraryMember
from app.models.license import License, LicenseStatus, LicenseType
from app.models.monthly_platform_invoice import MonthlyPlatformInvoice
from app.models.nfc_card import NFCCard
from app.models.nfc_scan_log import NfcScanLog
from app.models.notification_preference import NotificationPreference
from app.models.number_sequence import NumberSequence
from app.models.parent import Parent
from app.models.parent_card import ParentCard
from app.models.parent_student_link import ParentStudentLink
from app.models.password_recovery import PasswordAudit, PasswordResetRequest, RecoveryCode
from app.models.payment import Payment
from app.models.payment_gateway_config import PaymentGatewayConfig
from app.models.payment_session import PaymentSession
from app.models.payroll import PayrollItem, PayrollRun
from app.models.performance import PerformanceReview
from app.models.period import AccountingPeriod
from app.models.platform_fee import PlatformFee
from app.models.procurement import GoodsReceipt, GoodsReceiptLine, PurchaseOrder, PurchaseOrderItem, PurchaseRequest
from app.models.push_device import PushDevice
from app.models.qr_code import QRCode
from app.models.receipt import Receipt, ReceiptLine
from app.models.recruitment import JobPosting
from app.models.refund import Refund
from app.models.report import Report
from app.models.report_card import PromotionRecord, ReportCard
from app.models.role import Role
from app.models.role_permission import RolePermission
from app.models.scholarship import Scholarship
from app.models.school import School
from app.models.school_settings import SchoolSettings
from app.models.school_transaction import SchoolTransaction
from app.models.section import Section
from app.models.server import ServerIdentity, ServerRole
from app.models.staff_card import StaffCard
from app.models.staff_profile import StaffProfile
from app.models.student import Student
from app.models.student_card import StudentCard
from app.models.student_document import StudentDocument
from app.models.subject import Subject
from app.models.support_ticket import SupportTicket
from app.models.sync_inbound import SyncInbound
from app.models.sync_queue import SyncOperation, SyncQueue, SyncStatus
from app.models.teacher_grade_assignment import TeacherGradeAssignment
from app.models.teacher_profile import TeacherProfile
from app.models.teacher_section_assignment import TeacherSectionAssignment
from app.models.teacher_subject import TeacherSubject
from app.models.telegram_bot import SchoolTelegramBot
from app.models.timetable import TimetableEntry
from app.models.user import User
from app.models.user_role import UserRole
from app.models.wallet import Wallet, WalletTransaction
from app.models.webauthn_credential import WebAuthnCredential

__all__ = [
    "Base",
    "AcademicYear",
    "Semester",
    "Account",
    "Announcement",
    "ArchivedRecord",
    "ArchiveJob",
    "Assignment",
    "Attendance",
    "AttendanceBatch",
    "AuditLog",
    "BehaviorRecord",
    "Branch",
    "Budget",
    "BudgetItem",
    "CafeteriaOrder",
    "CafeteriaOrderItem",
    "CafeteriaProduct",
    "CardDesign",
    "CardPrintRequest",
    "ChatMessage",
    "ChatParticipant",
    "ChatThread",
    "ClassGrade",
    "Classroom",
    "CommunicationAnnouncement",
    "Message",
    "Notification",
    "ConflictLog",
    "EmployeeContract",
    "CorporateDepartment",
    "CorporateEmployee",
    "Currency",
    "DeviceChangeRequest",
    "DeviceFingerprint",
    "EmployeeCard",
    "Event",
    "Exam",
    "ExamResult",
    "ExamType",
    "FeeAssignment",
    "FeeStructure",
    "FeeType",
    "SchoolHeartbeat",
    "InventoryCategory",
    "InventoryItem",
    "StockMovement",
    "Supplier",
    "InventoryAsset",
    "Invoice",
    "InvoiceLine",
    "JournalEntry",
    "JournalLine",
    "LeaveBalance",
    "LeaveRequest",
    "LeaveType",
    "Book",
    "BookBorrowing",
    "BookCategory",
    "LibraryFine",
    "LibraryMember",
    "License",
    "LicenseStatus",
    "LicenseType",
    "MonthlyPlatformInvoice",
    "NFCCard",
    "NfcScanLog",
    "NotificationPreference",
    "NumberSequence",
    "Parent",
    "ParentCard",
    "ParentStudentLink",
    "PasswordAudit",
    "PasswordResetRequest",
    "RecoveryCode",
    "Payment",
    "PaymentGatewayConfig",
    "PaymentSession",
    "PayrollItem",
    "PayrollRun",
    "PerformanceReview",
    "AccountingPeriod",
    "PlatformFee",
    "GoodsReceipt",
    "GoodsReceiptLine",
    "PurchaseOrder",
    "PurchaseOrderItem",
    "PurchaseRequest",
    "PushDevice",
    "QRCode",
    "Receipt",
    "ReceiptLine",
    "JobPosting",
    "Refund",
    "Report",
    "PromotionRecord",
    "ReportCard",
    "Role",
    "RolePermission",
    "Scholarship",
    "School",
    "SchoolSettings",
    "SchoolTransaction",
    "Section",
    "ServerIdentity",
    "ServerRole",
    "StaffCard",
    "StaffProfile",
    "Student",
    "StudentCard",
    "StudentDocument",
    "Subject",
    "SupportTicket",
    "SyncInbound",
    "SyncOperation",
    "SyncQueue",
    "SyncStatus",
    "TeacherGradeAssignment",
    "TeacherProfile",
    "TeacherSectionAssignment",
    "TeacherSubject",
    "SchoolTelegramBot",
    "TimetableEntry",
    "User",
    "UserRole",
    "Wallet",
    "WalletTransaction",
    "WebAuthnCredential",
]
