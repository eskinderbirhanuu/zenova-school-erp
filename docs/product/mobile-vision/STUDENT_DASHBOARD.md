# STUDENT dashboard — product vision

Sample school: **Omega Academy** — student in the mock: *Eden A.*, Grade 9A.

## 1. Purpose & daily moment

**Purpose:** answer *"what do I have today and what is due?"* in one screen.
**Daily moment:** 07:40 before school and 16:30 at home.

**Success metric:** opens **≥ 4 days/week**; homework submitted on time rises;
no student shamed by a public ranking (by design).

## 2. Home layout

### English (light)

```
┌──────────────────────────────────────┐
│  Hi Eden                    🔔 2  ⏻  │
├──────────────────────────────────────┤
│  NOW                                 │
│  ┌────────────────────────────────┐  │
│  │ Mathematics · Room 12           │  │
│  │ 08:00 – 08:45 · starts in 8 min │  │
│  └────────────────────────────────┘  │
│  today: Maths · English · Physics    │
│         Biology · Civics             │
├──────────────────────────────────────┤
│  DUE SOON (2)                        │
│  ● Physics worksheet — tomorrow      │
│  ● Maths test — in 3 days            │
├──────────────────────────────────────┤
│  MY WEEK                             │
│  Attendance 92 %   Average 78 %      │
│  Maths ▲ 85 (was 79)                 │
├──────────────────────────────────────┤
│  WALLET  145 ETB   ▸ today's menu    │
├──────────────────────────────────────┤
│  [ Today ] [ Work ] [ ID ] [⋯]       │
└──────────────────────────────────────┘
```

### አማርኛ (dark)

```
┌──────────────────────────────────────┐
│  ሰላም ኤደን                  🔔 2  ⏻  │
├──────────────────────────────────────┤
│  አሁን                                │
│  ┌────────────────────────────────┐  │
│  │ ሒሳብ · ክፍል 12                  │  │
│  │ 08:00 – 08:45 · በ8 ደቂቃ ይጀምራል  │  │
│  └────────────────────────────────┘  │
│  ዛሬ፦ ሒሳብ · እንግሊዝኛ · ፊዚክስ · ባዮ · ሲቪክስ │
├──────────────────────────────────────┤
│  በቅርቡ የሚጠበቅ (2)                  │
│  ● ፊዚክስ ስራ — ነገ                       │
│  ● የሒሳብ ፈተና — በ3 ቀን                 │
├──────────────────────────────────────┤
│  ሳምንቴ                              │
│  መገኘት 92 %   አማካይ 78 %               │
│  ሒሳብ ▲ 85 (ከ79)                     │
├──────────────────────────────────────┤
│  የኪስ ቦርሳ  145 ብር   ▸ የዛሬ ምግብ       │
├──────────────────────────────────────┤
│  [ ዛሬ ] [ ትምህርት ] [ መታወቂያ ] [⋯]    │
└──────────────────────────────────────┘
```

## 3. Feature table

| # | Feature | Status | User story | Screens | Data | Actions | States | Notify | Permissions | Licence flag | Backend | Effort | Pri | Value | Risk |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| S1 | Today hero + timetable rail | P (`/student-portal/dashboard`) | I see my next class and today's periods | Home | next period, day periods | open subject | offline cache | class-start | STUDENT (own data) | — | exists | S | P0 | H | low |
| S2 | Home-screen widget "next class" | N | I see my next class without opening the app | Android widget | next period | — | no data → hidden | — | STUDENT | — | needs `expo` widget plugin + cached JSON | M | P2 | M | battery/data |
| S3 | Assignments tracker + submit photo/PDF | P (read only) | I submit my homework from my phone | Assignments | title, due, attachment, feedback | submit, view feedback | due-soon highlight | due reminders | STUDENT | `FEATURE_HOMEWORK` | `POST /assignments/{id}/submit` | M | P1 | H | file size limits |
| S4 | Exams: timetable, countdown, results trend | P (`/exams`) | I know when my exam is and how I improved | Exams | exam, room, seat, results | — | no exams | countdown alerts | STUDENT | — | exists | S | P1 | M | **no public ranking** |
| S5 | Results & report card PDF | P (`report_cards.py`) | I can download my report card | Report cards | subjects, marks, average | download | generating | report published | STUDENT (own) | `FEATURE_REPORT_CARDS` | exists | S | P1 | M | medium — locked until published |
| S6 | Attendance with private streak | P (`/student-portal/dashboard`) | I see my attendance without being compared to others | Home card | %, days present | — | — | low attendance → parent only | STUDENT | — | exists | S | P1 | M | **no leaderboards** (child-safety rule) |
| S7 | Digital ID (QR + photo) | E (`/student-portal/id-card`) | I show my card at the gate and library | ID card | student id, qr, photo | show fullscreen, brightness | offline works | — | STUDENT | `FEATURE_QR` | exists | S | P0 | H | QR must be short-lived to stop sharing |
| S8 | Wallet + cafeteria menu + pre-order | P (`cafeteria.py`) | I see my balance, today's menu and pre-order lunch | Wallet | balance, transactions, menu | pre-order | low balance → parent alert | low balance to parent | STUDENT (own), PARENT sets limit | `FEATURE_CAFETERIA` | `POST /cafeteria/orders` exists; add pre-order + limits | M | P1 | H | daily limit enforced server-side |
| S9 | Library: borrowed, due, reserve | P (`library.py`) | I know when my book is due | Library | loans, due dates | reserve | overdue | due reminder | STUDENT | `FEATURE_LIBRARY` | exists | S | P2 | M | low |
| S10 | Study planner | N | The app turns my timetable + exams into a weekly plan | Planner | timetable, exams | accept plan | empty | Sunday reminder | STUDENT | `FEATURE_STUDY_PLANNER` | `GET /study-plan` (derived) | M | P2 | M | never guilt-trip |
| S11 | Ask a teacher (moderated) | P (`chat.py`) | I can ask a question safely | Chat | thread, allowed hours | send | outside hours → blocked | teacher reply | STUDENT ↔ TEACHER | `FEATURE_CLASS_MESSAGES` | exists | S | P1 | M | logged, hours-limited |
| S12 | Speak-up (anonymous safety report) | N | I can report bullying without my name showing | Speak-up | category, text | send | confirmation | counsellor/director | STUDENT (anonymous), COUNSELLOR | `FEATURE_SPEAK_UP` | `POST /safety-reports` (no user id stored) | M | P1 | H | **high** — anonymity must be real: no IP/UA stored |
| S13 | Wellbeing check-in | N | I tap how I feel; only totals reach adults | Check-in | mood 1–5 | tap | skip allowed | aggregate weekly to counsellor | STUDENT | `FEATURE_WELLBEING` | `POST /wellbeing/checkin` | S | P2 | M | aggregate only, k-anonymity ≥ 5 |
| S14 | Notice board, clubs, certificates | P (`announcements.py`, `events.py`) | I see school news and events | Notices | announcements, events | RSVP | empty | new announcement | STUDENT | — | exists | S | P2 | L | no ads to students |
| S15 | National-exam practice (Gr 8/10/12) | N | I practise past papers on my phone | Practice | papers, attempts, score | start quiz | no content → module off | streak (private) | STUDENT | `FEATURE_EXAM_PRACTICE` | new content service | L | P2 | H | paid content/partnership |

## 4. Screen inventory & navigation

**New:** Speak-up, Wellbeing check-in, Study planner, Practice quizzes,
Submission composer, Wallet pre-order.
**Modified:** Home (Today hero), Exams (countdown + trend), ID card (brightness).

| Pill | Contains |
|---|---|
| **Today** | Next class, timetable, due soon |
| **Work** | Assignments, exams, report card, library |
| **ID** | Digital ID (fullscreen QR) |
| **More** | Wallet & menu, notices, ask a teacher, speak-up, wellbeing, planner, practice, settings |

## 5. Notifications catalogue

| Type | Trigger | Channel | Quiet hours |
|---|---|---|---|
| `student.class_now` | 10 min before a period | push | 06:00–21:00 |
| `student.due_soon` | 1 day before an assignment is due | push | 06:00–21:00 |
| `student.result_published` | report card published | push | 06:00–21:00 |
| `student.low_balance` | wallet ≤ 20 ETB | push (also to parent) | 06:00–21:00 |

**1 — class now**
- EN: *Mathematics starts in 10 minutes — Room 12.*
- አማ: *ሒሳብ በ10 ደቂቃ ይጀምራል — ክፍል 12።*
- OM: *Herregni daqiiqaa 10 keessatti jalqaba — Kutaa 12.*
- ትግ: *ሒሳብ ብ10 ደቒቕ ይጅምር — ክፍሊ 12።*

**2 — due soon**
- EN: *Physics worksheet is due tomorrow.*
- አማ: *የፊዚክስ ስራ ነገ ይጠበቃል።*
- OM: *Hojii Fiiziksii boru eegama.*
- ትግ: *ናይ ፊዚክስ ስራዕ ጽባሕ ይጽበ ኣሎ።*

**3 — low balance**
- EN: *Your cafeteria balance is 15 ETB. Ask your parent to top up.*
- አማ: *የካፊቴሪያ ቀሪ ሂሳብህ 15 ብር ነው። ወላጅህን እንዲሞላ ጠይቅ።*
- OM: *Hafteen kaffaltii kaafiterii kee 15 ETB dha. Maatii kee akka guutu gaafadhu.*
- ትግ: *ተረፍቲ ሒሳብ ካፊቴርያኻ 15 ብር እዩ። ወላጅኻ ክምልእ ሕተት።*

## 6. Edge cases & abuse

- **ID QR shared as a photo** → the QR rotates (short-lived token); a screenshot
  is useless at the gate after 60 seconds.
- **Phone lost** → sign out everywhere from the web; the digital ID is the only
  screen that requires re-auth when the device changes.
- **Bullying report** → the sender's identity is never stored; a repeated spam
  report is throttled per device hash, not per student.
- **Offline** → timetable and due list come from cache with "as of 07:40".
- **Two students share one phone** → session is per student account; the child
  switcher is parent-only and never appears on the student side.
- **Wallet limit** → the student cannot raise their own limit; the server
  rejects any attempt, and the attempt is logged.
