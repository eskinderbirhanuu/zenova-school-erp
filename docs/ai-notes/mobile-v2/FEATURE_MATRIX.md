# Feature matrix — mobile v2.0.0

Status: **DONE** (shipped and verified), **PARTIAL** (exists, needs v2 work),
**NEW** (to build), **HIDDEN** (no backend source → not shown, gap recorded).

| Feature | Role | Status | Backend endpoint | Licence flag | Priority |
| --- | --- | --- | --- | --- | --- |
| Find your school (code) | all | DONE | `POST /public/schools/resolve` (CC) | — | — |
| Find your school — growing code boxes | all | DONE | — (UI) | — | — |
| School search by name | all | DONE (UX Pilot) | `GET /public/schools` (CC) | — | — |
| School QR scan | all | DONE | resolve | — | — |
| Update required / maintenance | all | DONE | `GET /public/config` (CC) | — | — |
| Licence lock screen | all | DONE | resolve `license_status` | — | — |
| MFA login + setup + backup codes | all | DONE | `/auth/mfa/*` | — | — |
| Announcements | all | DONE | `/announcements` | — | — |
| Notifications inbox | all | DONE | `/notifications` (+ school announcements merged) | — | — |
| Security / sessions | all | DONE | `/auth/*` | — | — |
| Parent: children + Pay card | PARENT | DONE | `/parent-portal/dashboard` | — | — |
| Parent: pay fees | PARENT | DONE | `/parent-portal/payments` | `FEATURE_CHAPA` | — |
| Parent: receipts | PARENT | DONE | `/parent-portal/invoices` | — | — |
| Parent: results / report cards | PARENT | DONE | `/report-cards` | — | — |
| Parent: chat | PARENT | DONE | `/chat/threads` | — | — |
| Parent: behaviour | PARENT | DONE | `/behavior/records` | — | — |
| Parent: attendance note | PARENT | DONE | `POST /parent-portal/attendance-comment` | — | — |
| Parent: absence notice (2 taps) | PARENT | HIDDEN | — (no endpoint) | — | P2 |
| Student: today + periods | STUDENT | DONE | `/student-portal/dashboard`, `/timetable/today` | — | — |
| Student: assignments | STUDENT | DONE | `/assignments` | — | — |
| Student: exams & results | STUDENT | DONE | `/exams` | — | — |
| Student: wallet | STUDENT | DONE | `/student-portal/finance` | — | — |
| Student: ID card (QR) | STUDENT | DONE | `/student-portal/id-card` | — | — |
| Student: documents | STUDENT | DONE | `/student-portal/documents` | — | — |
| Student: assignment submission | STUDENT | HIDDEN | — (no endpoint) | — | P2 |
| Teacher: timetable / roster | TEACHER | DONE | `/timetable/*`, `/teachers/*` | — | — |
| Teacher: take attendance + offline queue | TEACHER | DONE | `/attendance/*` | — | — |
| Teacher: scan ID card | TEACHER | DONE | `/qr/{uuid}` | — | — |
| Teacher: behaviour note after scan | TEACHER | DONE | `POST /behavior/records` | — | — |
| Teacher: marksheet entry | TEACHER | DONE (own sections, `grades.enter`) | `/exam-results/marksheet` + scoped save | — | — |
| Director: today at school | DIRECTOR | DONE | `/director/overview` | — | — |
| Director: attendance by section | DIRECTOR | DONE | `/attendance/summary` | — | — |
| Director: behaviour overview | DIRECTOR | DONE | `/director/behavior-summary` | — | — |
| Director: at-risk students | DIRECTOR | DONE | `/director/at-risk-students` | — | — |
| Director: approvals queue | DIRECTOR | HIDDEN | — (no approval endpoint) | — | P2 |
| Settings: language, appearance, calendar | all | DONE | — (local) | — | — |
| Data-saver mode | all | DONE | — (local) | — | — |
| Partner pill / sheet rules | all | DONE | `GET /public/partners` (CC) | — | — |
| Push (relay, school-scoped) | all | HIDDEN | school push registration | `FEATURE_PUSH` | P1 |
| Multi-school 20-school audit | — | PARTIAL (directory + load measured, namespacing verified in code; in-app walkthrough pending) | CC + school servers | — | P0 |
