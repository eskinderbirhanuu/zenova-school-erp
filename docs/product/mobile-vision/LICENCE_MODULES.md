# Licence modules — proposed bundles

Existing flags (VERIFIED `backend/app/config.py:217-231`): `FEATURE_CHAPA`,
`FEATURE_TELEBIRR`, `FEATURE_NFC`, `FEATURE_QR`, `FEATURE_LIBRARY`,
`FEATURE_CAFETERIA`, `FEATURE_AI`, `FEATURE_SMS`, `FEATURE_PUSH`.

## Proposed tiers

| Tier | For | Modules | Suggested framing |
|---|---|---|---|
| **Core** (always on) | every school | attendance, timetable, exams/results, report cards, announcements, parent portal, student portal, chat, digital ID (QR) | the school cannot run without these |
| **Plus** | schools that want to grow | `FEATURE_FINANCE_SNAPSHOT`, `FEATURE_INSTALLMENTS`, `FEATURE_SLIP_UPLOAD`, `FEATURE_DIRECTOR_ALERTS`, `FEATURE_EARLY_WARNING`, `FEATURE_HOMEWORK`, `FEATURE_CLASS_MESSAGES`, `FEATURE_DIRECTOR_DIGEST` | "the director's phone" |
| **Premium** | groups and large schools | `FEATURE_APPROVALS`, `FEATURE_BROADCAST`, `FEATURE_GATE_ALERTS`, `FEATURE_PICKUP`, `FEATURE_AI`, `FEATURE_EXAM_PRACTICE`, `FEATURE_MULTI_CAMPUS`, `FEATURE_EMERGENCY`, `FEATURE_READ_ALOUD` | safety + automation |

## New flag names (proposed, one per capability)

| Flag | Capability | Default |
|---|---|---|
| `FEATURE_DIRECTOR_ALERTS` | ranked "needs you" alerts + teacher nudges | off |
| `FEATURE_APPROVALS` | approvals queue (leave, waiver, grade change) | off |
| `FEATURE_FINANCE_SNAPSHOT` | collection snapshot + reminder sending | off |
| `FEATURE_INSTALLMENTS` | installment plans | off |
| `FEATURE_SLIP_UPLOAD` | bank-slip upload and finance approval | off |
| `FEATURE_EARLY_WARNING` | combined risk list | off |
| `FEATURE_DIRECTOR_DIGEST` | 17:00 Amharic digest | off |
| `FEATURE_BROADCAST` | multi-language broadcast with approval | off |
| `FEATURE_GATE_ALERTS` | arrival/absence alerts to parents | off (needs the gate module) |
| `FEATURE_PICKUP` | pickup authorisation QR | off |
| `FEATURE_HOMEWORK` | homework create/submit/remind | off |
| `FEATURE_CLASS_MESSAGES` | templates + translation between parent and teacher | off |
| `FEATURE_SPEAK_UP` | anonymous safety reports | off |
| `FEATURE_WELLBEING` | private wellbeing check-in (aggregate only) | off |
| `FEATURE_EXAM_PRACTICE` | national-exam practice content | off |
| `FEATURE_STUDY_PLANNER` | suggested weekly plan | off |
| `FEATURE_LESSON_PLANS` | lesson plans + syllabus coverage | off |
| `FEATURE_STAFF_SELF_SERVICE` | leave, cover duties, payslip | off |
| `FEATURE_MULTI_CAMPUS` | owner-level school switching | off |
| `FEATURE_EMERGENCY` | emergency broadcast | off, **two-person confirm** |
| `FEATURE_READ_ALOUD` | device text-to-speech | off (labelled experimental) |
| `FEATURE_FEEDBACK` | private parent feedback inbox | off |
| `FEATURE_MEETINGS` | parent–teacher slot booking | off |

## Behaviour when a module is off

1. **Never a crash, never an empty screen.** The card is replaced by a calm
   state: title + one sentence + a "Contact the school office" line.
   Example: *"Installment plans are not included in Omega Academy's plan.
   Contact the school office to add it."* — and in Amharic.
2. **API refuses the call** with `403` and `code: "MOD_001"` — the UI never
   decides access on its own.
3. **Menu entry stays visible but disabled** with a small "Coming soon" pill, so
   the parent understands the feature exists and can ask the school for it
   (this is also a sales channel for ZENOVA).
4. **Data already collected stays readable.** Turning a module off never deletes
   history; it only stops new actions.
5. **Graceful degradation between modules:** `FEATURE_GATE_ALERTS` requires
   `FEATURE_QR`; `FEATURE_INSTALLMENTS` requires `FEATURE_CHAPA` or
   `FEATURE_TELEBIRR`; if the parent module is off, `FEATURE_AI` hides.

## How the flag reaches the app

`GET /api/v1/config/features` → `useFeatures()` (already implemented;
VERIFIED `frontend/src/hooks/use-features.ts`). The mobile app caches the flag
set with the school branding so a cold start with no network still draws the
right screens.

## Selling rules (proposal)

- A module is sold **per school, per term**; the school, not the parent, decides.
- Parents never see a price inside the app.
- Turning a module off mid-term → the school keeps read access until the term
  ends (support call avoided, trust kept).
