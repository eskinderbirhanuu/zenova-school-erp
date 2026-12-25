# Student ID Card Preview and Print

## Root cause

Student detail pages showed student data and offered QR/NFC actions, but did not provide an ID-card preview or a print workflow. The separate corporate Card Designer contains sample student values and is not bound to the selected student's persisted record, so it is not an accurate student-card print surface.

The existing PDF endpoint is not a suitable fallback for a selected student: it requires a `StudentCard` issuance row and its current renderer contains a QR placeholder and fallback contact details. This change uses browser print instead of passing misleading data through that endpoint.

## Files changed

- `frontend/src/components/students/student-id-card-preview.tsx`
- `frontend/src/components/students/student-id-card-preview.test.tsx`
- `frontend/src/app/(admin)/admin/students/[studentId]/page.tsx`
- `frontend/src/app/(registrar)/registrar/students/[id]/page.tsx`
- `frontend/src/types/api.ts`
- `frontend/src/app/globals.css`

## Database/API changes

- No database change or migration.
- The preview reads the existing authenticated `GET /schools/me` endpoint for school name, logo, address, phone, and website.
- If an academic-year ID is present on the student, the existing `/academic-years` list is used to resolve its display name.
- The existing `photo_url`, student ID, name, grade/section, admission date, status, emergency contact, and optional generated QR UUID are used. No student information is fabricated.

## Implementation

- Added a reusable two-sided ID preview to both administrator and registrar student detail pages.
- The front includes available student photo, full name, student/admission ID, grade, section, academic year (when resolvable), enrollment status, admission date, and configured school branding.
- The back includes the generated student QR code only when one is available, plus configured student/school contact details. Missing photos and QR codes are explicitly labeled.
- Registrar users can open the existing student edit page from the preview; administrator detail pages do not expose an edit link because that route has no corresponding admin edit page.
- Print opens the browser print dialog. Scoped print rules isolate both card sides and set each to CR80 dimensions (85.6 × 54 mm); the browser can also save the output as PDF.
- School branding loading/error states are shown, and printing is disabled until branding is available.

## Tests and verification

- **PASS** — Focused Vitest suite: 3 tests passed for selected-record data, optional photo/QR behavior, and print-mode cleanup.
- **PASS** — Whole frontend TypeScript check.
- **PASS** — ESLint on new component and tests; modified student-detail pages have four pre-existing `no-explicit-any` warnings and no errors.
- **NOT EXECUTED** — Real browser print preview, printer-margin/scaling check, and duplex output. The environment had no shared browser page and its WSL/Docker startup had timed out. The jsdom test verifies print invocation and cleanup, not physical output quality.

## Remaining limitations

- The existing card PDF service remains unchanged; its issuance-row prerequisite and placeholder QR/contact rendering make it unsuitable for arbitrary student records.
- Two-page front/back output is configured at CR80 size. Duplex alignment depends on the user's printer settings and must be checked on the target printer.
- The student academic year is shown only when its ID resolves to an academic-year record. No internal UUID is printed as a substitute.
- Card visuals have been validated by component tests and type/lint checks, not a screenshot or real browser.
