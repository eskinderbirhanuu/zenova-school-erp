# Student Import Validation and Preview

## Root cause

The registrar import page only previewed the first ten CSV rows and imported immediately. Excel uploads had no preview at all. The CSV template included a fictional student row, and import results collapsed row failures into a message. The backend validated basic required fields and protected user-account links, but did not check duplicate student IDs or the school/grade/section/parent references before insertion.

## Files changed

- `frontend/src/app/(registrar)/registrar/students/import/page.tsx`
- `frontend/src/components/students/student-import-workflow.tsx`
- `frontend/src/components/students/student-import-workflow.test.tsx`
- `backend/app/api/v1/endpoints/students.py`
- `backend/app/core/upload_limit_middleware.py`
- `backend/app/schemas/student.py`
- `backend/app/services/student_service.py`
- `backend/tests/test_student_import_workflow.py`
- `backend/tests/test_student_import_hardening.py`

## Database/API changes

- No schema migration.
- Added authenticated/licensed `POST /students/import-preview` for JSON rows and `POST /students/import-preview-file` for CSV/XLSX previews. Preview is read-only and reports source row numbers and errors.
- Added a blank `GET /students/import-template` workbook; no demo student data is included.
- Import responses now include total/imported/failed/duplicate/skipped counts and structured row errors while retaining the existing `count`, `message`, and `errors` fields.
- The final import revalidates rows, inserts students, linked parent relationships, and an audit-log operation record in one database transaction. A database failure rolls back the batch.
- Student and parent/guardian relationships use existing tables. The `parent_id` value may identify the parent record or its existing public parent ID; it must resolve in the current school.
- Uploads are limited to 10 MB. CSV and XLSX are accepted; legacy XLS is explicitly rejected.

## Implementation

- Added editable, row-by-row preview for both CSV and Excel. Header aliases such as “First Name”, “Admission Number”, “Class ID”, and “Guardian ID” map to canonical import fields.
- The UI displays all preview rows, supports editing fields and removing rows, requires revalidation after edits, and requires explicit confirmation before posting the import.
- Server-side checks cover required schema fields, same-file duplicate student IDs and exact name/date-of-birth duplicates, existing student IDs (including soft-deleted IDs), school-scoped grade/section/academic-year/branch references, grade-section consistency, parent ownership, and student-account ownership.
- Invalid rows are not silently discarded. Partial import responses identify row failures; the UI presents the full count summary and keeps failed rows available for correction.
- Imported parent links are created as primary links in the same transaction. Each import is recorded in the existing audit log as `STUDENT_IMPORT`; no standalone import-history table was added.

## Tests and verification

- **PASS** — Backend import/student service tests: 71 passed across import workflow, import hardening, student service, and student portal dashboard tests.
- **PASS** — Frontend import and parent/student dashboard tests: 9 passed.
- **PASS** — Frontend whole-tree TypeScript check.
- **PASS** — ESLint on changed student import/dashboard frontend files.
- **PASS** — CSV and XLSX parsing, preview-only behavior, duplicate-ID detection, cross-school grade rejection, parent-link transaction/audit creation, invalid file extension/size handling, editable row revalidation, and confirmation-before-import covered by tests.
- **NOT EXECUTED** — Live end-to-end import against an isolated database, including real duplicate/parent/class records. WSL/Docker startup remains unavailable.

## Remaining limitations

- Grade, section, year, branch, and parent columns require existing internal IDs (or the public parent ID); the UI does not resolve human-readable names into IDs.
- Duplicate-name/date-of-birth detection is limited to duplicates within the submitted file. Existing student IDs are checked against persisted rows; same-name siblings are not rejected against existing records.
- Import operation history is represented in the existing audit log, not a separately browsable import-history page.
- Excel output and upload have unit coverage, but real spreadsheet applications and production upload infrastructure were not exercised.
