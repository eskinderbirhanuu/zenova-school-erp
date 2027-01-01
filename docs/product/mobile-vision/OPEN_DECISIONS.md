# Decisions taken on the owner's behalf

Each decision has a reason and a way to reverse it. Nothing here is a question
— the work continues either way.

## D-01 — The Director is a first-class role in the app

**Decision:** build the Director dashboard rather than a read-only "reports"
tab for the web ERP.
**Why:** the director is the buyer; the app is the cheapest place to make them
open ZENOVA every day. The role and its screen already exist in code
(**VERIFIED** `mobile-app/src/screens/DirectorPortal.tsx`).
**Reverse:** hide the DIRECTOR route in `roleRouting.ts` and remove the pill bar.

## D-02 — Approvals live in the phone app

**Decision:** the approvals queue (leave, waiver, grade change, purchase) ships
in the app, not only in the web ERP.
**Why:** the paper bottleneck is the reason directors do not renew software.
**Reverse:** keep the endpoint, hide the screen behind `FEATURE_APPROVALS=false`.
**Guardrail:** every decision is audit-logged with the reason text; money
decisions require the amount to be re-typed.

## D-03 — Money starts in the app but is always confirmed server-side

**Decision:** installment plans and bank slips are accepted in the app and
**approved by finance**, never auto-booked.
**Why:** a wrong "paid" state destroys trust in the school's accounting.
**Reverse:** `FEATURE_INSTALLMENTS=false` / `FEATURE_SLIP_UPLOAD=false`.

## D-04 — SMS is reserved for money and safety

**Decision:** only `parent.absent`, `parent.fee_due`, `parent.installment_overdue`
and emergencies go by SMS; everything else is push/in-app.
**Why:** SMS is the school's real monthly cost; overusing it kills the margin.
**Reverse:** a per-school "SMS budget" setting later; the sender is one place
(§4 of `BACKEND_GAPS.md`).

## D-05 — Auto-translation is always approved by a human

**Decision:** broadcast and message templates are translated automatically but a
person (director or teacher) taps *Approve* before a message reaches a parent.
**Why:** a wrong translation in an emergency or a discipline message is worse
than no message.
**Reverse:** remove the approval step per school when a provider proves reliable.

## D-06 — AI only answers from the parent's own data

**Decision:** the parent assistant is read-only, cites the numbers it used and
says "I don't know" when data is missing. It never estimates fees or grades.
**Why:** a confidently wrong number about money ends trust immediately.
**Reverse:** turn `FEATURE_AI` off per school.

## D-07 — No public ranking, no ads to children

**Decision:** attendance streaks are private; students never see each other's
standing; partner cards never appear on student screens or on payment/MFA
screens.
**Why:** child safety and the rules schools and ministries ask about.
**Reverse:** don't — this one is a principle, not a setting.

## D-08 — Speak-up must be genuinely anonymous

**Decision:** the anonymous safety report stores no user id, no IP and no
user-agent; it is throttled per device hash only.
**Why:** a report form that can be traced will not be used, and could put a
child at risk.
**Reverse:** none — if anonymity cannot be guaranteed, the feature is not
shipped at all.

## D-09 — Directors get an Amharic 17:00 digest, computed not written

**Decision:** the digest is generated from server numbers (attendance, fee
collection, alerts) and phrased in Amharic; nothing is invented.
**Why:** it makes the app part of the director's day and gives ZENOVA a
defensible differentiator in this market.
**Reverse:** `FEATURE_DIRECTOR_DIGEST=false`.

## D-10 — One app, many schools, one push project

**Decision:** the push token is registered with the school server, which sends
through a ZENOVA relay; the app never ships a per-school
`google-services.json`.
**Why:** a store app has exactly one Firebase project — per-school files cannot
work. (Assumption: a relay is acceptable to the owner's hosting budget.)
**Reverse:** a per-school relay URL in the school row.

## D-11 — Programs may be school-specific: modules are sold per school per term

**Decision:** the school, not the parent, buys a module; parents never see a
price.
**Why:** the parent is not the customer, and pricing inside the app invites
complaints.
**Reverse:** a per-school flag that shows an "ask the office" hint only.

## D-12 — Read-aloud ships as experimental

**Decision:** read-aloud uses device TTS and is labelled experimental for am/om/ti.
**Why:** Amharic/Oromo/Tigrinya TTS quality is device-dependent; shipping it
silently would disappoint.
**Reverse:** `FEATURE_READ_ALOUD=false`.

## Assumptions that need the owner's confirmation later (not blockers)

1. **A1** SMS provider and unit cost per school (affects Release 2 pricing).
2. **A2** Whether bank-slip photos may be stored on the school's own server
   (default: yes, private, encrypted at rest).
3. **A3** Whether a school may switch a module off mid-term (default: read-only
   access until the term ends).
4. **A4** Exam-practice content will come from a partner, not from ZENOVA
   authoring papers.
