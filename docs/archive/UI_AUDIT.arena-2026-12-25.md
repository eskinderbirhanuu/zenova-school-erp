# ZENOVA — Role-by-Role Page Audit (2026-12-25)

Systematic cross-check of every role's UI surface against the backend, navigation,
and route guards. Method:

1. **Nav ↔ pages**: every `href` in `src/config/navigation.ts` must resolve to a real `page.tsx`.
2. **API coverage**: all 238 frontend `api.get/post/put/patch/delete` call sites mapped against 327 backend routes.
3. **Route guards**: `ROUTE_GROUP_ACCESS` (lane allow-lists + RoleGuard) vs `ROLE_PREFIXES`.
4. **Data reality**: every dashboard/page audited for real API data vs hardcoded/mock content.
5. **Reachability**: detail/secondary pages (e.g. `/teacher/attendance/mark`) must be linked from somewhere.

## Verdict per role (16 roles / 15 lanes)

| Role | Lane | Dashboards real? | Nav↔pages | Issues found | Status |
|---|---|---|---|---|---|
| SUPER_ADMIN | `/super-admin` | partial → **fixed** | ✅ | Revenue/school-growth charts, active-schools/users/licenses KPIs, alerts, service radar, activity table were **hardcoded** | **Fixed this round** |
| ADMIN | `/admin` | ✅ real | ✅ | — | OK |
| DIRECTOR | `/director` | ✅ real (+ approvals inbox) | ✅ | — | OK |
| REGISTRAR | `/registrar` | ✅ real | ✅ | — | OK |
| TEACHER | `/teacher` | ✅ real | ✅ | — (mark/scanner/enter all reachable) | OK |
| FINANCE | `/finance` | ✅ real (+ reconciliation) | ✅ | — | OK |
| INVENTORY | `/inventory` | ✅ real | ✅ | — | OK |
| HR | `/hr` | ✅ real | ✅ | — | OK |
| LIBRARY | `/library` | ✅ real | ✅ | — ("Mockingbird" is a book title, not mock data) | OK |
| CAFETERIA | `/cafeteria` | ✅ real | ✅ | — | OK |
| AUDITOR | `/audit` | ✅ real (useAuditLogs) | ✅ | — | OK |
| PARENT | `/parent` | ✅ real | ✅ | — (receipts reachable from payment success) | OK |
| STUDENT | `/student` | ✅ real (+ digital ID) | ✅ | — | OK |
| ZENOVA_CORPORATE_ADMIN | `/corporate` | ✅ real | ❌ 3 dead links | **Fixed this round** | **Fixed** |
| ZENOVA_CARD_OFFICER | `/corporate` | ✅ real | ✅ (after fix) | — | OK |
| ZENOVA_SUPPORT | `/corporate` | ✅ real | ✅ (after fix) | — | OK |

## Fixed this round

### 1. Corporate lane: 3 nav links to nonexistent pages (404s for real users)
`CORPORATE_NAV` pointed to `/corporate/audit`, `/corporate/reports`, `/corporate/settings` —
none existed. Built with **real data**:
- **`/corporate/audit`** — corporate activity trail on `GET /audit-logs` (action badge, user,
  resource, IP-free details, timestamp, search).
- **`/corporate/reports`** — workforce KPIs (total/active/inactive employees, departments),
  employees-by-department bar chart from `GET /corporate/dashboard`, CSV export of the
  employee roster.
- **`/corporate/settings`** — link removed. There is no corporate settings backend; the link
  promised a page that never existed (a 404, not a working feature). Recorded here as a
  deliberate link removal with reason, per the "no feature removal" rule.

### 2. Super-admin Mission Control: hardcoded numbers replaced with real aggregation
The platform dashboard showed fake data (`revenueTrendMock`, fake school-growth chart,
"Active Schools: 42", "1,847 active users", "284K API calls", fake "Email Service degraded
890ms" radar, fake service alerts, always-empty activity table).

Backend (`get_super_admin_dashboard` in `platform_commission_service.py`) now returns:
- `totals` — real counts: schools total/active, users, licenses total/active
- `revenue_trend` — paid platform fees per month, **last 12 months**
- `schools_growth` — schools created per month, **last 12 months**
- `heartbeat_alerts` — schools whose server hasn't reported in >24 h (critical >72 h)

Frontend now renders these real values; the fake service radar was replaced by a real
**Platform Fee Pipeline** card (paid/invoiced/pending with % bars); the Alert Center shows
only real heartbeat staleness; Recent Activity is the real platform audit log.

**Real bug caught by the new tests**: `get_super_admin_dashboard` crashed subtracting
offset-naive heartbeat timestamps from an offset-aware `now` (would 500 the CC dashboard
on any heartbeat) — timestamps are now normalized to UTC-aware before comparison.

## Coverage cross-checks that passed
- **238/238** frontend API call paths resolve to backend routes (0 dead calls).
- **234** pages build green; 232 → 234 (+corporate audit/reports).
- Lane guards consistent: every lane has `RoleGuard` + `RoleLayout` via `RouteGroupShell`;
  `ROLE_PREFIXES` mirrors `ROUTE_GROUP_ACCESS`.
- All secondary pages reachable (teacher mark/scanner/grade-entry, parent receipts,
  admin student register).
- `(legacy)` lane is 2-line redirect stubs only — no dead content, no nav links to it.
- `/design` gallery is dev-only, not linked from production nav.

## Known remaining gaps (debt, not broken)
- Playwright per-theme screenshot matrix still blocked (no display in sandbox).
- Super-admin KPI sparklines now use real 12-month history where it exists
  (revenue, school growth); other KPI cards deliberately show no sparkline rather
  than a fake one.
