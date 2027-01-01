# DIRECTOR dashboard — product vision

Sample school for all mock text: **Omega Academy** (1,360 students, 62 teachers,
Addis Ababa).

## 1. Purpose & daily moment

**Purpose:** the buyer's command centre — the one screen that answers *"is my
school fine right now?"* without calling anyone.
**Daily moment:** 7:30 with coffee (did the school open on time, who is missing,
what needs my signature) and 17:00 (what happened today, what do I owe/am owed).

**Success metric:** the director opens the app **≥ 1× per school day** and
clears the approvals queue to **zero within 24 h**.

## 2. Home layout

### English (light)

```
┌──────────────────────────────────────┐
│  Omega Academy            🔔 3    ⏻  │   header: school · unread · avatar
├──────────────────────────────────────┤
│  SCHOOL PULSE                        │
│  ┌────────────────────────────────┐  │
│  │ 1,284 / 1,360     94 %          │  │   hero: one number that matters
│  │ students present today          │  │
│  │ ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░░             │  │
│  │ Teachers 58/62 · 3 classes late │  │
│  └────────────────────────────────┘  │
│  Fees today  18,450 ETB ▲ 12 %       │
│  This week   126,300 / 400,000       │
│  Outstanding 412,850 ETB             │
├──────────────────────────────────────┤
│  NEEDS YOU (3)                       │
│  ● Grade 7B attendance not taken     │
│    09:12 · tap to nudge the teacher  │
│  ● 2 leave requests waiting          │
│  ● Fee waiver 2,400 ETB — Meron T.   │
├──────────────────────────────────────┤
│  EARLY WARNING (5)                   │
│  ● Eden A. · Grade 9A · 3 absences   │
│    + Math 41 %  → open plan          │
│  ● Yonas K. · Grade 11B · fees 68 d  │
├──────────────────────────────────────┤
│  TODAY                               │
│  07:52 gate 412 in · 08:05 late 12   │
│  Exams: Grade 10 Maths 09:00         │
├──────────────────────────────────────┤
│  [ Today ] [ Money ] [ People ] [⋯]  │   floating pill tab bar
└──────────────────────────────────────┘
```

### አማርኛ (dark)

```
┌──────────────────────────────────────┐
│  ኦሜጋ አካዳሚ              🔔 3    ⏻  │
├──────────────────────────────────────┤
│  የትምህርት ቤቱ ሁኔታ                    │
│  ┌────────────────────────────────┐  │
│  │ 1,284 / 1,360     94 %          │  │
│  │ ዛሬ የተገኙ ተማሪዎች                │  │
│  │ ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░░             │  │
│  │ መምህራን 58/62 · 3 ክፍሎች ዘገዩ    │  │
│  └────────────────────────────────┘  │
│  ዛሬ የተሰበሰበ  18,450 ብር ▲ 12 %       │
│  በዚህ ሳምንት   126,300 / 400,000      │
│  ያልተከፈለ     412,850 ብር            │
├──────────────────────────────────────┤
│  ትኩረትህን ይፈልጋል (3)                 │
│  ● 7ኛ ለ መገኘት አልተመዘገበም 09:12      │
│  ● 2 የእረፍት ጥያቄዎች                 │
│  ● የክፍያ ቅናሽ 2,400 ብር — መሮን ተ.      │
├──────────────────────────────────────┤
│  ቀድመው የሚታዩ (5)                     │
│  ● ኤደን አ. · 9ኛ ሀ · 3 ቀን አልመጣም   │
│    + ሂሳብ 41 %  → እቅድ ክፈት        │
├──────────────────────────────────────┤
│  ዛሬ                                  │
│  07:52 በር 412 ገቡ · 08:05 ዘገዩ 12    │
├──────────────────────────────────────┤
│  [ ዛሬ ] [ ገንዘብ ] [ ሰዎች ] [⋯]      │
└──────────────────────────────────────┘
```

## 3. Feature table

Legend — **Status:** E exists · P partial · N new. **Effort:** S/M/L.
**Priority:** P0/P1/P2. **Value:** market value H/M/L.
**Licence flag:** proposed name (all new).

| # | Feature | Status | User story | Screens | Data | Actions | States | Notify | Permissions | Licence flag | Backend | Effort | Pri | Value | Risk |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| D1 | School pulse hero | P (`/director/overview`, `/attendance/summary`) | As a director I see today's presence in one number | Director Home | present, total, teachers present, classes not marked | tap → section list | loading / empty / offline-stale / error | daily 17:00 digest | DIRECTOR, PRINCIPAL | — (core) | extend `/director/overview` with `present_today`, `teachers_present`, `classes_late` | S | P0 | H | low |
| D2 | Alerts "needs you" | N | I see only what needs my decision, ranked | Home, Alert detail | alert type, severity, link, actor | open, dismiss, nudge | empty = "Nothing needs you" | push on new P0 alert | DIRECTOR | `FEATURE_DIRECTOR_ALERTS` | `GET /director/alerts`, `POST /director/alerts/{id}/ack` | M | P0 | H | low |
| D3 | Approvals queue | N | I approve leave/waiver/grade-change from my phone | Approvals list + detail | request type, requester, amount, reason | approve / reject / ask, with reason | locked (no permission) | push to requester on decision | DIRECTOR, owner | `FEATURE_APPROVALS` | `GET /approvals`, `POST /approvals/{id}/decide` (audit-logged) | L | P0 | H | **medium** — money changes must be audit-logged |
| D4 | Finance snapshot | P (`finance.py`) | I know today's collection and who hasn't paid | Money tab | collected today/week, by grade, channel, defaulters | send reminder, export PDF | offline shows last snapshot + time | reminder sent → parent push/SMS | DIRECTOR, FINANCE | `FEATURE_FINANCE_SNAPSHOT` | `GET /director/finance/snapshot`, `POST /director/finance/remind` | M | P0 | H | reminder spam → rate-limit 1/child/day |
| D5 | Academic snapshot | P (`gradebook-status`, `report_cards.py`) | I see averages by grade and subject at a glance | People tab → Academics | avg by grade/subject, term delta | drill into subject | no data before first exam | none | DIRECTOR | `FEATURE_ACADEMIC_INSIGHTS` | `GET /director/academics/snapshot` | M | P1 | H | low; never show per-teacher ranking publicly |
| D6 | Early-warning list | P (`/director/at-risk-students`) | I see which children need help before they fail | Home card, list, student detail | attendance %, grade trend, unpaid fees, discipline | open plan (meet parent / counsellor) | list empty | push weekly | DIRECTOR, COUNSELLOR | `FEATURE_EARLY_WARNING` | extend `/director/at-risk-students` with a combined `risk_badge` | M | P1 | H | **high privacy** — never shown to other parents or students |
| D7 | Staff view | P (`/director/staff-duty`, `hr.py`) | I see who is late and who covers | People tab → Staff | attendance, punctuality, workload, substitutions | assign substitute | no staff | none | DIRECTOR | `FEATURE_STAFF_INSIGHTS` | `GET /director/staff/overview` | M | P1 | M | low |
| D8 | Live campus (gate in/out) | P (`qr.py`, `nfc.py`) | I see who is on campus now | Today → Live campus | scan events, visitor log, late arrivals | call guard, open visitor | offline: last scan time | arrival alerts to parents | DIRECTOR, SECURITY | `FEATURE_GATE` | `GET /director/campus/live` | M | P2 | H | visitor photos = personal data |
| D9 | Broadcast composer | P (`announcements.py`) | I write once and reach all parents in their language | Broadcast composer | audience, text, translations, schedule | preview 4 languages, approve, send | sending/failed | push + SMS | DIRECTOR, PRINCIPAL | `FEATURE_BROADCAST` | `POST /broadcasts` + translation job | M | P1 | H | **medium** — auto-translation must be approved by a human |
| D10 | Reports & 17:00 digest | N | The app reports to me in Amharic at 17:00 | Digest screen | today's numbers, 3 bullets, source links | share | no data → skip | push at 17:00 local | DIRECTOR | `FEATURE_DIGEST` | `GET /director/digest?date=` | M | P1 | H | numbers must be computed server-side, never generated text-only |
| D11 | Complaints & feedback inbox | N | Parents' complaints reach me with an SLA timer | Inbox | category, text, age, SLA | reply, resolve, assign | offline read | push on new | DIRECTOR | `FEATURE_FEEDBACK` | `GET/POST /feedback` | M | P2 | M | abuse → moderation |
| D12 | Calendar (Ethiopian + Gregorian) | P (`events.py`) | I see exams and holidays in both calendars | Calendar | events, RSVP, holidays | add event | none | reminders | DIRECTOR | — | reuse `/events` + calendar converter | S | P2 | M | low |
| D13 | Multi-campus switcher | N | I own 3 schools and switch between them | Header switcher | school list, per-school KPI | switch | not owner → hidden | none | OWNER only | `FEATURE_MULTI_CAMPUS` | `GET /owner/schools` | L | P2 | H | cross-school data leakage — scope every query by school_id |
| D14 | Emergency alert | N | I close the school and every parent knows in 2 minutes | Emergency composer | message, confirmation | confirm twice, send | audit entry | push + SMS, bypass quiet hours | DIRECTOR + 1 confirm | `FEATURE_EMERGENCY` | `POST /emergency` | S | P2 | M | **high** — two-person confirm, audit, no recall after send |
| D15 | Roles & quiet hours | N | I control who sees what and when we may ping | Settings | role matrix, quiet hours | toggle | locked by plan | — | DIRECTOR | `FEATURE_POLICY` | extend `roles.py` | M | P2 | M | misconfiguration locks people out |

## 4. Screen inventory & navigation

**New screens:** Director Home (exists — extend), Alert detail, Approvals list,
Approval detail, Finance snapshot, Early-warning list, Student risk detail,
Staff overview, Live campus, Broadcast composer, Digest, Feedback inbox,
Emergency composer, Multi-campus switcher.

**Navigation (≤ 4 pills + More):**

| Pill | Contains |
|---|---|
| **Today** | Home pulse, alerts, live campus, today's calendar |
| **Money** | Finance snapshot, defaulters, reminders, receipts |
| **People** | Academics, early warning, staff, approvals |
| **More** | Broadcast, digest, feedback, emergency, roles, settings |

## 5. Notifications catalogue

| Type | Trigger | Channel | Quiet hours |
|---|---|---|---|
| `director.attendance_missing` | 09:00 and a class still has no attendance | push | 06:00–21:00 |
| `director.approval_waiting` | a request is filed | push | 06:00–21:00 |
| `director.fee_threshold` | outstanding crosses 100,000 ETB | push (daily max 1) | 06:00–21:00 |
| `director.digest` | 17:00 local, school days | push | bypass (it *is* the time) |
| `director.emergency_receipt` | an emergency broadcast was sent | push + in-app | bypass |

Three examples in four languages:

**1 — attendance missing**
- EN: *Grade 7B has not taken attendance yet. Tap to remind the teacher.*
- አማ: *7ኛ ለ መገኘት አልመዘገበም። መምህሩን ለማስታወስ ይንኩ።*
- OM: *Kutaa 7B argamuu hin galmeessine. Barsiisaa yaadachiisuuf tuqi.*
- ትግ: *7ይ ለ ምህላው ኣይመዝገበን። ነቲ መምህር ንምዝካር ጠውቕ።*

**2 — approval waiting**
- EN: *Meron T. asked for a 2,400 ETB fee waiver. Waiting for you.*
- አማ: *መሮን ተ. 2,400 ብር የክፍያ ቅናሽ ጠይቃለች። በአንተ ላይ ተጠብቋል።*
- OM: *Meron T. hir'isa 2,400 ETB hir'isuu gaafatte. Si eegaa jirti.*
- ትግ: *መሮን ተ. 2,400 ብር ሓሪስ ክፍሊት ሓቲታ። ኣባኻ ትጽበ ኣላ።*

**3 — fee threshold**
- EN: *Unpaid fees reached 412,850 ETB (102 families). Send reminders?*
- አማ: *ያልተከፈለ ክፍያ 412,850 ብር ደርሷል (102 ቤተሰብ)። እናስታውስ?*
- OM: *Kaffaltii hin kaffalamne 412,850 ETB gaha (maatii 102). Yaadachiisuu?*
- ትግ: *ዘይተኸፍለ ክፍሊት 412,850 ብር በጺሑ (ስድራ 102)። ከነዘካር?*

## 6. Edge cases & abuse

- **Two directors, same decision** → both see the request; the second gets
  "already decided by X" and the button disables (server wins, audit has both).
- **Director loses the phone** → session revoke from the web ERP; approval
  actions always re-check `school_id` + role server-side.
- **Reminder spam** → one reminder per child per day, logged; the parent can
  mute fee reminders (they still get them in-app).
- **Early-warning list is sensitive** → a student's risk badge is never visible
  to other students or parents; export is audit-logged.
- **Emergency alert mistake** → two-tap confirm with the exact audience count
  ("send to 1,284 parents?") and a 60-second cancel window before the send.
- **Offline** → the home screen shows the cached pulse with "as of 07:42" and a
  Retry; approvals queue is never allowed offline (no optimistic approve).
- **Multi-campus** → every widget is scoped to the selected school; switching
  clears cached KPI state to avoid cross-school numbers.
