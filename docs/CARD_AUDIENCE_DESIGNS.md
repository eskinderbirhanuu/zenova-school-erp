# Card PDF — Distinct Design per Audience

**Status:** Implemented
**Scope:** Backend PDF generation only (`backend/app/services/card_pdf_service.py`) — additive. No licensing/auth/isolation changes; print stays Control-Center-only.

## Requirement

Printed card PDFs must look **visibly different per audience**: student, teacher, staff (non-teaching), parent. Corporate employees also exist in the model (`card_type="employee"`) and get their own look for consistency. Tier (premium/classic) badge stays — nothing removed.

## Audience mapping (data-driven)

| card_type   | Audience   | Derived from                          |
|-------------|------------|---------------------------------------|
| `student`   | student    | direct                                |
| `parent`    | parent     | direct                                |
| `employee`  | corporate  | direct                                |
| `staff`     | **teacher** | linked user holds a role containing "TEACHER" |
| `staff`     | **staff**  | otherwise                             |

Role lookup is best-effort (any failure → plain "staff" look). No schema changes.

## Visual language (5 distinct layouts)

| Audience  | Front treatment                          | Accent    | Label shown        |
|-----------|------------------------------------------|-----------|--------------------|
| student   | solid top band                           | blue      | STUDENT CARD       |
| teacher   | left vertical stripe                     | violet    | TEACHER ID         |
| staff     | bottom band + thin top rule              | teal      | STAFF ID           |
| parent    | light tinted background + accent header  | amber     | PARENT / GUARDIAN  |
| corporate | dark full-width header band              | slate     | CORPORATE ID       |

Back side: accent footer bar + audience-specific possession/usage note. School address, emergency, website, QR placeholder, ZENOVA watermark/branding preserved for all.

## Files

- `backend/app/services/card_pdf_service.py` — `_AUDIENCE_STYLES`, `_resolve_staff_audience()`, audience-aware `_draw_front` / `_draw_back`, `audience` key in `_get_person_info` results.
- `backend/tests/test_card_audience_designs.py` — PDF bytes distinct pairwise per audience + audience label present in stream; legacy single-path regression guard.

## Verification

- pytest new tests + existing `test_nfc_v2_service.py` / print-flow tests green.
- E2E: CC officer downloads student PDF from demo DB (existing flow) still 200.
