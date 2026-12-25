# Cross-Portal Integration Verification

## Scope

This report records the cross-portal checks possible from the changed code and focused test suites. Live role-by-role browser checks were not possible because Docker/WSL failed to start with `Wsl/Service/RegisterDistro/CreateVm/ERROR_TIMEOUT`. No production server or production data was accessed.

## Findings and implementation

- **Director → student enrollment notification:** Student creation stores a notification for eligible same-school administrators/directors with the created student's persisted UUID as `reference_id`. The frontend routes supported admin/director roles to the student detail route. Read-state persistence remains user-scoped. The detail endpoint continues to enforce school scope and student-access permissions.
- **Teacher attendance → parent/student views:** Parent and student dashboard endpoints derive results from persisted attendance records, not client placeholders. Parent results are limited to linked children, and student queries are restricted to the authenticated student and school.
- **Teacher grades → parent/student views:** Dashboard grade lists are sourced from existing exam-result records and are scoped through the linked student or authenticated student. Student results use the endpoint's actual `subject_grades` field.
- **Import → student/parent/class relationships:** Import revalidates existing school-scoped grade, section, year, branch, and parent records before writing. Student rows, optional parent links, and the audit record are committed in one transaction. Duplicate student IDs and duplicate submitted name/date-of-birth rows are reported instead of silently overwritten.
- **ID card → selected student:** The preview component consumes the selected student record and displays only available record and school-branding fields. It does not use a sample student.
- **Notification → record access:** Notification references carry the student UUID; frontend role routing is not treated as authorization. The backend student-detail permission and tenant checks remain authoritative.

## Test evidence

- **PASS** — Focused backend notification, student service, parent portal, student portal, and import regression suites: 80 passed.
- **PASS** — Focused frontend notification, ID-card preview, parent dashboard, student dashboard, and import suites: 23 passed across 6 files.
- **PASS** — Whole-tree frontend TypeScript check.
- **PASS** — ESLint on changed frontend components.
- **NOT EXECUTED** — Director creates a test student named Abebe in a running local database, then independent Director/Teacher/Parent/Student sessions click the persisted notification.
- **NOT EXECUTED** — Live teacher attendance and grade changes followed by parent/student browser refresh and visual confirmation.
- **NOT EXECUTED** — End-to-end import followed by login as each linked parent/student and checking their resulting portal data.
- **NOT EXECUTED** — Live school branding/photo verification and actual printer/browser print output.

## Result

Source and focused test evidence support the expected ownership and tenant boundaries; a complete cross-portal runtime pass is **BLOCKED**, not passed. The focused tests used test fixtures only. No destructive migration or production-data operation was performed.

## Remaining limitations

- Running local DB/browser tests require restoring Docker Desktop/WSL so the isolated development stack can start.
- A notification for an enrollment is generated for eligible same-school Admin/Director recipients; teacher, parent, and student accounts are not enrollment-notification recipients under current service behavior.
- No live role-specific test accounts or persistent test student were created during this work.
