# TEACHER dashboard — product vision

Sample school: **Omega Academy** — teacher in the mock: *Ato Bekele*, Grade 7B
Mathematics, 5 periods today.

## 1. Purpose & daily moment

**Purpose:** save the teacher time so they trust the app more than paper.
**Daily moment:** 07:55, walking to class — *what am I teaching next, is the room
known, take attendance in one tap.* Later: enter marks, tell a parent.

**Success metric:** attendance taken **within 3 minutes** of lesson start for
≥ 90 % of lessons; marking entered **before** the report-card deadline.

## 2. Home layout

### English (light)

```
┌──────────────────────────────────────┐
│  Good morning, Ato Bekele       ⏻    │
├──────────────────────────────────────┤
│  NEXT · 08:00            in 6 min    │
│  ┌────────────────────────────────┐  │
│  │ Mathematics · Grade 7B          │  │
│  │ Room 12 · 42 students           │  │
│  │ [ Take attendance ]  (1 tap)    │  │
│  └────────────────────────────────┘  │
├──────────────────────────────────────┤
│  LATER TODAY                         │
│  09:00 Grade 8A Maths · Room 14      │
│  11:20 Grade 7B Maths · Room 12      │
├──────────────────────────────────────┤
│  ⚠ Grade 7B attendance not taken     │
│  ⬆ 3 assignments to mark             │
│  ✎ 1 grade-change request waiting    │
├──────────────────────────────────────┤
│  OFFLINE  ·  2 attendance items queued│
├──────────────────────────────────────┤
│  [ Today ] [ Attendance ] [ Marks ] [⋯]│
└──────────────────────────────────────┘
```

### አማርኛ (dark)

```
┌──────────────────────────────────────┐
│  እንደምን አደሩ፣ አቶ በቀለ            ⏻    │
├──────────────────────────────────────┤
│  ቀጣይ · 08:00          በ6 ደቂቃ       │
│  ┌────────────────────────────────┐  │
│  │ ሒሳብ · 7ኛ ለ                    │  │
│  │ ክፍል 12 · 42 ተማሪዎች             │  │
│  │ [ መገኘት ምዝገብ ]  (አንድ ጠቅታ)     │  │
│  └────────────────────────────────┘  │
├──────────────────────────────────────┤
│  ቀሪ የዛሬ                            │
│  09:00 8ኛ ሀ ሒሳብ · ክፍል 14          │
│  11:20 7ኛ ለ ሒሳብ · ክፍል 12          │
├──────────────────────────────────────┤
│  ⚠ 7ኛ ለ መገኘት አልተመዘገበም              │
│  ⬆ 3 የቤት ስራዎች ያልተረጋገጡ            │
├──────────────────────────────────────┤
│  ከመስመር ውጭ · 2 የመገኘት ምዝገባ ተሰልፏል │
├──────────────────────────────────────┤
│  [ ዛሬ ] [ መገኘት ] [ ውጤት ] [⋯]      │
└──────────────────────────────────────┘
```

## 3. Feature table

| # | Feature | Status | User story | Screens | Data | Actions | States | Notify | Permissions | Licence flag | Backend | Effort | Pri | Value | Risk |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| T1 | Teacher home hero | P | I see my next class and start attendance in one tap | Teacher Home | next period, subject, room, count | take attendance | offline banner | class-start nudge | TEACHER | — | `/timetable/by-teacher` (exists) | S | P0 | H | none |
| T2 | Attendance 2.0 (all present one tap, photo verify on scan, undo) | P | I finish a 42-child register in 40 seconds | Attendance list, scan mode | student list, status, scan event | mark, undo, note | window closed → ask for correction | parent absence alert | TEACHER (own sections) | `FEATURE_ATTENDANCE_SCAN` | `POST /attendance` exists; add `POST /attendance/undo` | M | P0 | H | window rule 08:00–10:00 is server-side |
| T3 | Gradebook entry on phone | P (mobile-v2 `05c1f9c`) | I enter marks for my class, offline, with class stats | Marksheet | assessment, max mark, per-student mark | save, lock, submit | invalid mark → inline error | head-teacher lock notice | TEACHER (own sections, `GRADE_WRITE`) | — | `/exam-results` exists | M | P0 | H | **grades are money** — audit + lock |
| T4 | Homework & assignments | P | I create homework in 20 seconds and see who submitted | Create homework, submission list | title, due date, photo, voice note | send, remind late | empty → "no submissions yet" | parent sees assignment | TEACHER | `FEATURE_HOMEWORK` | `POST /assignments`, `POST /assignments/{id}/submit`, `POST /assignments/{id}/remind` | M | P1 | H | voice notes = storage size |
| T5 | Lesson plan & syllabus coverage | N | I see how much of the term's syllabus I have covered | Coverage screen | topic, planned date, done % | mark covered | no plan → prompt | weekly | TEACHER, HEAD | `FEATURE_LESSON_PLANS` | `GET/POST /lesson-plans` | L | P2 | M | low |
| T6 | Class message templates | N | I tell parents "absent today" in their own language | Composer | template, child, language | send, translate | quiet hours blocked | push + SMS | TEACHER | `FEATURE_CLASS_MESSAGES` | `POST /messages/template` | M | P1 | H | moderation + logging |
| T7 | Parent–teacher chat | P (`chat.py`) | A parent asks me a question and I answer | Chat | thread, messages, read state | send | offline queue | push | TEACHER, PARENT | — | `/chat/threads` exists | S | P1 | M | logged, hours-limited |
| T8 | Behaviour points & incidents | P (`behavior.py`) | I record a positive point in 2 taps | Behaviour | type, note, points | add | none | parent on positive/negative | TEACHER | `FEATURE_BEHAVIOR` | exists | S | P1 | M | negative notes private to staff |
| T9 | Leave & cover duties | P (`hr.py`) | I request leave and accept a cover duty | Leave | balance, request, cover | request, accept | pending/approved | push on decision | TEACHER | `FEATURE_STAFF_SELF_SERVICE` | extend `hr.py` with `accept_cover` | M | P1 | M | cover duty needs director approval |
| T10 | Student profile card (health alerts, guardians, risk) | P | I know a student's basics before I call home | Student card | photo, guardians, allergies, risk | call guardian | access-logged | none | TEACHER | `FEATURE_STUDENT_CARD` | `GET /students/{id}/card` | S | P1 | M | **high privacy** — access log required |
| T11 | Exam duties & mark deadlines | N | I see when I invigilate and when marks are due | Duties | schedule, deadlines | — | none | reminder | TEACHER | `FEATURE_EXAMS` | `GET /teachers/me/duties` | M | P2 | M | low |
| T12 | Payslip & my attendance | N | I see my own staff record | Staff self-service | payslip, attendance | — | locked without module | payslip posted | TEACHER | `FEATURE_PAYSLIP` | `GET /staff/me/payslip` | S | P2 | L | payroll = sensitive data |
| T13 | AI comment drafts | N | The app writes a draft report-card comment in the parent's language; I edit it | Report-card editor | student grades, anecdote | accept draft, edit | never auto-save as final | none | TEACHER | `FEATURE_AI` | `POST /ai/report-comment` | M | P2 | H | **honest automation** — draft only, teacher confirms |
| T14 | Reminders & smart nudges | N | The app tells me what I forgot | Home cards | missing attendance, unmarked homework, deadline | open | none | push | TEACHER | `FEATURE_DIRECTOR_ALERTS` | derives from existing data | S | P1 | M | not too chatty: max 1/day |

## 4. Screen inventory & navigation

**New:** Create homework, Homework submissions, Syllabus coverage, Class message
composer, Staff self-service, AI comment draft.
**Modified:** Home (hero + nudges), Attendance (all-present, undo, scan),
Marksheet (offline entry), Behaviour (quick add).

| Pill | Contains |
|---|---|
| **Today** | Home hero, later today, nudges, offline queue |
| **Attendance** | Take attendance, scan, corrections |
| **Marks** | Marksheet, homework, coverage |
| **More** | Class message, behaviour, leave/cover, chat, student card, duties, payslip |

## 5. Notifications catalogue

| Type | Trigger | Channel | Quiet hours |
|---|---|---|---|
| `teacher.class_now` | 5 min before a period | push | 06:00–21:00 |
| `teacher.attendance_missing` | 09:00, own class | push | 06:00–21:00 |
| `teacher.cover_request` | a colleague is absent | push | 06:00–21:00 |
| `teacher.mark_deadline` | 2 days before the deadline | push | 06:00–21:00 |

Examples:

**1 — class now**
- EN: *Grade 7B Mathematics starts in 5 minutes — Room 12.*
- አማ: *7ኛ ለ ሒሳብ በ5 ደቂቃ ይጀምራል — ክፍል 12።*
- OM: *Kutaa 7B Herrega daqiiqaa 5 keessatti jalqaba — Kutaa 12.*
- ትግ: *7ይ ለ ሒሳብ ብ5 ደቒቕ ይጅምር — ክፍሊ 12።*

**2 — attendance missing**
- EN: *You have not taken attendance for Grade 7B yet.*
- አማ: *የ7ኛ ለ መገኘት እስካሁን አልመዘገቡም።*
- OM: *Kutaa 7B argamuu hanga ammaatti hin galmeessine.*
- ትግ: *ናይ 7ይ ለ ምህላው ክሳብ ሕጂ ኣይመዝገብካን።*

**3 — cover request**
- EN: *Ato Dawit is on leave today. Can you cover 10:40 Grade 8A?*
- አማ: *አቶ ዳዊት ዛሬ እረፍት ላይ ነው። 10:40 8ኛ ሀን መሸፈን ትችላለህ?*
- OM: *Atoo Daawit har'a boqonnaa irra jira. 10:40 Kutaa 8A uwwisuu dandeessaa?*
- ትግ: *ኣቶ ዳዊት ሎሚ ዕረፍቲ ኣለዎ። 10:40 8ይ ሀ ክትሸፍን ትኽእል ዲኻ?*

## 6. Edge cases & abuse

- **Attendance window closed** (server 08:00–10:00) → the screen shows the reason
  and offers *request correction*, which goes to the director's approvals.
- **Offline duplicates** — attendance is queued with an idempotency key per
  (section, date, student); a second submission is a no-op, never a double row.
- **Teacher covers another section** → write access is checked server-side per
  section assignment, not per "is a teacher".
- **A mark typed by mistake after lock** → only a grade-change *request*, never
  a silent edit.
- **Shared phone in the staff room** → auto-logout after 10 minutes of no
  activity; the scan camera never stores student photos.
- **Payslip** → blocked when the module is off rather than showing an empty page.
