# PARENT dashboard — product vision

Sample school: **Omega Academy** — parent in the mock: *W/ro Meron*, two children
(Eden A. Grade 9A, Sami A. Grade 5B), 2,400 ETB outstanding.

## 1. Purpose & daily moment

**Purpose:** answer *"is my child OK, and what do I owe?"* — the strongest
reason in the Ethiopian market to download a school app.
**Daily moment:** 08:20 after dropping the child (did they arrive), and on the
fee deadline day (pay in 3 taps).

**Success metric:** fee payment time **down from weeks to same-day**; ≥ 60 % of
fee payments start in the app; parent opens the app ≥ 3×/week.

## 2. Home layout

### English (light)

```
┌──────────────────────────────────────┐
│  Omega Academy          🔔 2     ⏻   │
│  ( Eden ▾ )  ( Sami )                │   child switcher chips
├──────────────────────────────────────┤
│  ┌────────────────────────────────┐  │  ZENOVA PAY card hero
│  │ ZENOVA PAY        Eden · 9A     │  │
│  │ 2,400 ETB                       │  │
│  │ outstanding · due 12 Jan        │  │
│  │ [ Pay now ]   [ Plan ]          │  │
│  └────────────────────────────────┘  │
├──────────────────────────────────────┤
│  ◯ 92 % attendance   78 % average    │
│  Maths ▲ 85  ·  Physics needs help   │
├──────────────────────────────────────┤
│  TODAY                               │
│  ✅ Arrived 07:52 at the gate         │
│  📄 Physics worksheet due tomorrow    │
├──────────────────────────────────────┤
│  TALK TO SCHOOL                      │
│  [ Absent today ]  [ Message office ] │
├──────────────────────────────────────┤
│  [ Home ] [ Pay ] [ Child ] [⋯]      │
└──────────────────────────────────────┘
```

### አማርኛ (dark)

```
┌──────────────────────────────────────┐
│  ኦሜጋ አካዳሚ            🔔 2      ⏻   │
│  ( ኤደን ▾ )  ( ሳሚ )                   │
├──────────────────────────────────────┤
│  ┌────────────────────────────────┐  │
│  │ ዜኖቫ ፔይ         ኤደን · 9ኛ ሀ     │  │
│  │ 2,400 ብር                       │  │
│  │ ያልተከፈለ · የሚጠበቅ 12 ጃንዋሪ       │  │
│  │ [ አሁን ክፈል ]   [ በክፍያ እቅድ ]     │  │
│  └────────────────────────────────┘  │
├──────────────────────────────────────┤
│  ◯ መገኘት 92 %     አማካይ 78 %          │
│  ሒሳብ ▲ 85 · ፊዚክስ እርዳታ ይፈልጋል      │
├──────────────────────────────────────┤
│  ዛሬ                                  │
│  ✅ በ07:52 በር ገብታለች                │
│  📄 የፊዚክስ ስራ ነገ ይጠበቃል              │
├──────────────────────────────────────┤
│  ከትምህርት ቤቱ ጋር ይነጋገሩ               │
│  [ ዛሬ አልመጣችም ]  [ ለቢሮ መልእክት ]     │
├──────────────────────────────────────┤
│  [ ዋና ] [ ክፍያ ] [ ልጅ ] [⋯]          │
└──────────────────────────────────────┘
```

## 3. Feature table

| # | Feature | Status | User story | Screens | Data | Actions | States | Notify | Permissions | Licence flag | Backend | Effort | Pri | Value | Risk |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| P1 | ZENOVA Pay card + child switcher | P (`parent-portal/dashboard`, `parent_payments.py`) | I see what I owe for each child at a glance | Home | outstanding, due date, plan | pay, plan | no invoice → calm empty | due-date reminders | PARENT (own children) | `FEATURE_CHAPA` (for online pay) | exists | S | P0 | H | money: idempotent payments |
| P2 | Pay in app (Telebirr / CBE Birr / Chapa) | P (`chapa_service.py`) | I pay fees from my phone | Pay sheet | invoice, amount, channel | pay | pending → success → receipt | receipt push | PARENT | `FEATURE_TELEBIRR`, `FEATURE_CHAPA` | exists behind flags | M | P0 | H | **high** — receipts must be server-generated |
| P3 | Installment plan | N | I split a big fee into dates I can meet | Plan screen | schedule, due dates, status | choose plan, accept | overdue → reminder | push + SMS before each date | PARENT, FINANCE approves | `FEATURE_INSTALLMENTS` | `POST /parent-portal/installment-plan` + `payment_plans` table + alembic | L | P1 | H | **medium** — a plan is a contract: print it on the receipt |
| P4 | Bank-slip upload | N | I paid at the bank and send the photo of the slip | Upload sheet | invoice, photo, amount | upload, track approval | pending approval / rejected + reason | approved → receipt | PARENT | `FEATURE_SLIP_UPLOAD` | `POST /parent-portal/payments/slip` + `finance` approval (uses D3) | M | P1 | H | fraud: one slip per invoice, finance must confirm |
| P5 | Receipt PDF share (Telegram / WhatsApp) | P (share added in mobile-v2) | I keep proof and send it to my employer | Receipt | receipt pdf | share | no receipts → empty | — | PARENT | — | exists | S | P1 | M | none |
| P6 | Live arrival / absence alert | P (scans exist, alert does not) | I know my child reached school | Home card + push | gate scan time, absence at 09:00 | call school | no scan yet → "not scanned" | push + SMS | PARENT | `FEATURE_GATE_ALERTS` | `GET /parent-portal/arrivals` | M | P1 | H | **medium** — false alarms are worse than silence: only send after the 09:00 cut-off |
| P7 | Absence notice in 2 taps | N | I tell the school my child is sick | Notice sheet | reason, date, photo of note | send | sent → seen by teacher | teacher push | PARENT | `FEATURE_ATTENDANCE_NOTICES` | `POST /parent-portal/absence-notice` | S | P1 | H | abuse: 1 notice per child per day |
| P8 | Child progress insights | P (average + latest results in mobile-v2) | I understand how my child is doing in plain words | Child tab | subject %, trend, class average (anonymised) | open subject | no grades → prompt | term digest | PARENT | `FEATURE_ACADEMIC_INSIGHTS` | `GET /parent-portal/child-insights` | M | P1 | H | never show another child's marks |
| P9 | Talk to school (templates + translation) | P (`chat.py`) | I send "absent today" in my language; the teacher reads it in theirs | Chat | template, language | send | quiet hours | push to teacher | PARENT | `FEATURE_CLASS_MESSAGES` | `POST /messages/template` (shared with T6) | M | P1 | H | moderation, logging |
| P10 | Family wallet: top-up + daily limit | P (wallet exists) | I control what my child can spend on lunch | Wallet | balance, limit, history | top up, set limit | limit reached → block | low balance | PARENT | `FEATURE_CAFETERIA` | extend `cafeteria.py` wallet | M | P1 | H | child safety: limits enforced server-side |
| P11 | Pickup authorisation QR | N | I authorise my sister to collect my child today | Pickup | authorised person, one-time QR | generate, share | used / expired | guard verifies | PARENT | `FEATURE_PICKUP` | `POST /parent-portal/pickup-passes` | M | P2 | H | **high** — one-time, expires, logged at the gate |
| P12 | AI assistant (Amharic first) | N | I ask "how much do I owe and when?" and get a real answer | Assistant | own invoices, attendance, grades | ask | "I don't know" when no data | — | PARENT | `FEATURE_AI` | `POST /ai/parent-assistant` (read-only, source-linked) | M | P1 | H | **high** — answer only from own data, always show the source |
| P13 | Meeting booking | N | I book a slot instead of queueing | Meetings | slots, teacher | book | full → waitlist | reminder | PARENT | `FEATURE_MEETINGS` | `POST /parent-portal/meetings` | M | P2 | M | low |
| P14 | Calendar (Ethiopian + Gregorian) | P (`events.py`) | I see exams and holidays and add them to my phone | Calendar | events, holidays | add to phone | — | reminders | PARENT | — | reuse `/events` | S | P2 | M | low |
| P15 | Read-aloud for key screens | N | I can listen instead of reading | Home, Pay | text | play | — | — | PARENT | `FEATURE_READ_ALOUD` | device TTS, no backend | M | P2 | H | **medium** — Amharic TTS quality varies; label as experimental |
| P16 | School feedback / rating (private) | N | I tell the director privately how the school is doing | Feedback | category, text | send | sent | director inbox | PARENT | `FEATURE_FEEDBACK` | `POST /feedback` (shared with D11) | S | P2 | M | never public ratings |

## 4. Screen inventory & navigation

**New:** Pay with plan, Bank-slip upload, Absence notice, Pickup QR,
Child insights, Assistant, Meeting booking, Feedback.
**Modified:** Home (Pay card + child chips + arrival card), Receipts (share).

| Pill | Contains |
|---|---|
| **Home** | Pay card, attendance ring, average, today, talk-to-school |
| **Pay** | Invoices, plan, slip upload, receipts, history |
| **Child** | Insights, results, behaviour, report cards, wallet, calendar |
| **More** | Chat, absence notice, pickup QR, assistant, meetings, feedback, settings |

## 5. Notifications catalogue

| Type | Trigger | Channel | Quiet hours |
|---|---|---|---|
| `parent.arrived` | gate scan before 09:00 | push | 06:00–20:00 |
| `parent.absent` | no scan by 09:00 on a school day | push + SMS | send at 09:00 only |
| `parent.fee_due` | 3 days and 1 day before a due date | push + SMS | 08:00–20:00 |
| `parent.payment_received` | payment approved | push | any (it is good news) |
| `parent.installment_overdue` | 1 day after a missed date | push + SMS | 08:00–20:00 |

**1 — arrived**
- EN: *Eden arrived at school at 07:52.*
- አማ: *ኤደን በ07:52 ትምህርት ቤት ደርሳለች።*
- OM: *Eden sa'aatii 07:52 mana barumsaa geesse.*
- ትግ: *ኤደን ብ07:52 ኣብ ቤት ትምህርቲ በጺሓ።*

**2 — fee due**
- EN: *2,400 ETB for Eden is due on 12 Jan. Pay now or choose a plan.*
- አማ: *የኤደን 2,400 ብር በ12 ጃንዋሪ ይጠበቃል። አሁን ይክፈሉ ወይም የክፍያ እቅድ ይምረጡ።*
- OM: *Kaffaltiin Eden 2,400 ETB Guyyaa 12 Janitti eegama. Amma kaffali yookaan karoora filadhu.*
- ትግ: *ናይ ኤደን 2,400 ብር ብ12 ጃንዋሪ ይጽበ። ሕጂ ክፈል ወይ ናይ ክፍሊት መደብ ምረጽ።*

**3 — absent**
- EN: *Eden has not been marked present today. Call the school or send a notice.*
- አማ: *ኤደን ዛሬ አልተመዘገበችም። ትምህርት ቤቱን ይደውሉ ወይም ማስታወቂያ ይላኩ።*
- OM: *Eden har'a argamuu hin galmoofne. Mana barumsaa bilbili yookaan beeksisa ergi.*
- ትግ: *ኤደን ሎሚ ኣይተመዝገበትን። ነቲ ቤት ትምህርቲ ደውል ወይ መግለጺ ስደድ።*

## 6. Edge cases & abuse

- **Divorced / separated guardians** → each guardian has their own login and
  sees only children they are linked to (`parent_student_links`); one guardian
  cannot see the other's messages or payments.
- **Wrong child** → the child chips are always visible at the top; every sheet
  repeats the child's name and grade before a money action.
- **Duplicate payment** → payments carry an idempotency key; a double tap
  returns the same receipt, never two charges.
- **Refund** → request from the receipt; finance approves; the wallet/invoice is
  never edited silently (a credit note is created instead).
- **Bank slip rejected** → the parent sees the reason ("amount does not match
  invoice") and can upload again; the invoice stays unpaid.
- **Child's phone in the parent's hands** → the parent session can view but the
  student app on the other device is logged out when the password changes.
- **SMS costs** → SMS is only sent for the three money/safety types above; all
  other notices are in-app (school data costs matter).
- **No smartphone** → the school office can trigger the same SMS from the web
  ERP, so a parent without the app is never cut out.
