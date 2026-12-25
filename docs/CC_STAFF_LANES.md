# Control-Center staff lanes (frontend routing + support permissions)

**Status:** Implemented
**Scope:** additive routing/permission wiring only — no licensing/auth/isolation logic weakened; CC staff get narrow URL prefixes, not the whole super-admin area.

## Problem

CC staff accounts (CCOFF001/CSUP001/CADMIN001, seeded in `2c4ef9c`) landed in the
`/corporate/*` tenant lane after login (roles.ts mapped them there). Those are
business-tenant pages — not ZENOVA-staff tooling. The ZENOVA tooling pages already
exist under `(super-admin)`: card-print desk, Support Center, Fleet Health, Revenue.

## Changes

### roles.ts (routing source of truth — mirrors proxy.ts + route-group-shell)
- `ROLE_DASHBOARD`: CCOFF001 → `/super-admin/card-print`, CSUP001 → `/super-admin/support`, CADMIN001 → `/super-admin/fleet`.
- `ROLE_PREFIXES` (URL access): card officer → `["/super-admin/card-print"]`, support → `["/super-admin/support", "/super-admin/fleet"]` (support holds `audit.view`), corporate admin → `["/super-admin/fleet", "/super-admin/revenue"]`. Narrow on purpose.
- `ROUTE_GROUP_ACCESS["super-admin"].allowedRoles` += the three ZENOVA roles (proxy prefix check still constrains which pages).

### navigation.ts
- `ROLE_NAV_MAP` gains dedicated navs (replaces the CORPORATE_NAV fallback):
  - ZENOVA_CARD_OFFICER → Card Print Desk
  - ZENOVA_SUPPORT → Support Center
  - ZENOVA_CORPORATE_ADMIN → Fleet Health + Revenue

### route-group-shell.tsx
- Picks the sidebar nav from the signed-in user's best role (ROLE_PRIORITY order)
  instead of always the group's primary role; falls back to group role. Existing
  role behavior unchanged. Shell chrome stays the CC "org" look.

### Backend permissions (support desk)
- New `Permission.SUPPORT_TICKET_VIEW` (`support.ticket.view`) and
  `Permission.SUPPORT_TICKET_MANAGE` (`support.ticket.manage`).
- `support_tickets.py`: GET endpoints accept LICENSE_MANAGE **or** SUPPORT_TICKET_VIEW;
  PATCH accepts LICENSE_MANAGE **or** SUPPORT_TICKET_MANAGE (SUPER_ADMIN access unchanged).
- `ROLE_PERMISSIONS["ZENOVA_SUPPORT"]` gains both.

### Verified endpoint permissions (no change needed)
- `/nfc/print-requests` + `/nfc/print-request/{id}/process` → CARD_PRINT (CCOFF001 has it; `school_id=None` lists all schools).
- `/platform/fleet-health`, `/platform/admin/dashboard` → AUDIT_VIEW (CADMIN001 has it).
- `/platform/reports/daily`, `/platform/reports/schools` → authenticated only.

## Tests / E2E
- Login each CC account; GET the lane endpoints (200); CSUP001 PATCH ticket 200.
- tsc clean; fleet/support/card-print pages still render for SUPER_ADMIN.
