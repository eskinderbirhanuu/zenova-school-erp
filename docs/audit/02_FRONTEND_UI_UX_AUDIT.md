# 02 — Frontend / UI-UX Audit

**Basis:** source inspection of `frontend/src` (244 routes, 85 components, 5 hooks) plus the
frontend unit suite. **No browser was driven against a running build** (Docker daemon
unavailable), so visual and responsive verdicts are source-level and are labelled
`(source-level)`.

---

## 1. Route inventory (244 `page.tsx`)

| Route group | Pages | Purpose | Notes |
|---|---|---|---|
| `(admin)` | 28 | School admin: students, classes, subjects, branches, directors, timetable, report cards, exports, settings, audit, telegram | Modern, consistent dashboard shell |
| `(super-admin)` | 19 | Org/CC admin: licenses, schools, branches, admins, monitoring, revenue, reports, backups, support, device changes | Includes `/super-admin/login` |
| `(public)` | 19 | Login, activation, recovery, legal, marketing | Includes installer-adjacent activation pages |
| `(finance)` | 17 | Invoices, payments, ledger, trial balance, budgets, payroll, AR/AP aging, approvals | 2 routes unreachable via export? (see §6) |
| `(director)` | 15 | Director dashboards and staff/teacher/registrar creation | |
| `(corporate)` | 15 | Corporate cards, employees, departments, scans | No `school_id` on models (ZEN-014) |
| `(registrar)` | 13 | Student register/edit/import, parents, NFC/QR, promotions, transfers, documents | Highest form density |
| `(teacher)` | 13 | Attendance (list/mark/scanner), grades, marksheet, results, timetable, students, messages, profile | |
| `(hr)` | 10 | Employees, contracts, leave, payroll, performance, recruitment, reports | |
| `(inventory)` | 10 | Items, suppliers, purchases/GRN, transfers, assets, procurement, reports | |
| `(parent)` | 9 | Dashboard, children, attendance, results, messages, notifications, wallet, profile | Cloud-only portal |
| `(student)` | 8 | Dashboard, assignments, attendance, results, timetable, wallet, profile | Cloud-only portal |
| `(cafeteria)` | 7 | POS, orders, products, sales, wallet, reports | |
| `(library)` | 7 | Books, borrow, returns, fines, members, reports | |
| `(installer)` | 5 | `/installer` + school/main/branch/super-admin branches | Mode-aware redirect via `proxy.ts` |
| `(legacy)` | 37 | Older duplicate tree gated by `RouteReachability.test.ts` allowlist | 20 pages remain reachable → duplicates (§7) |
| `(auditor)` | 4 | Dashboards, logs, security, reports | |
| `dashboard`, `parent`, `platform` (ungrouped) | 7 | `/dashboard` legacy, `/parent/payments`, `/parent/receipts`, `/parent/payment/{success,failed}`, `/platform/{admin,services}` | `/dashboard` is allowlisted as unreachable |
| Root `page.tsx` | 1 | Redirects via `proxy.ts` | |

**Coverage of review:** 35 routes were read closely (all seven role dashboards, login,
student register/edit/import, finance invoices/payments/exports, super-admin
schools/licenses/backups/settings, teacher attendance/marksheet, HR leave, inventory
purchases, cafeteria POS). The remaining routes were scanned structurally (imports, state
hooks, form controls, error paths). No route was runtime-rendered.

---

## 2. Architecture and state handling (source-level, mostly good)

- **Layout composition**: `components/dashboard/dashboard-shell.tsx` + `widget-registry.ts`
  give every dashboard a single loading state and widget grid; 14 shared dashboard widgets.
- **Data layer**: 173 pages consume `@/hooks/queries` (TanStack Query wrappers with
  `unwrapPaginated`, `retryUnlessClientError`); 61 pages call `@/services/api` directly;
  only 28 pages still use `useEffect` for fetching (good drift direction).
- **Shared state components exist and are used through composition**: `data-table.tsx`
  renders `EmptyState`/`ErrorState`/`TableSkeleton`; `generic-form-card.tsx`,
  `generic-detail-card.tsx` and `payments/payment-result.tsx` reuse the same primitives.
  (A naive grep for page-level `EmptyState` usage reports zero — the components are consumed
  one level down, not in pages. Do not "fix" this.)
- **Auth**: `services/auth-context.tsx` holds `user`, `roles`, `permissions`, MFA flows and
  role switching; `hasPermission/hasAnyPermission/hasRole` are the gate used by pages.
- **Route gate**: `src/proxy.ts` runs before render: mode redirects (school/org), public
  route CSRF cookie minting, role-prefix authorisation, dashboard fallback. A regression
  test (`src/test/RouteReachability.test.ts`) asserts no page is unreachable by every role.

---

## 3. Accessibility findings (measured)

| Metric | Count | Source |
|---|---|---|
| `<Input>` usages in pages | 242 | `grep -o '<Input'` |
| Inputs carrying an `id` | 56 (23 %) | attribute scan |
| Inputs carrying `aria-label` | 2 | attribute scan |
| `<Label>` usages | 112 | `grep -o '<Label'` |
| `htmlFor` attributes in pages | 41 | attribute scan |
| Inputs implicitly wrapped in a `<label>` | **0** | regex over all pages |
| Raw `<select>` usages | 59 (5 with `id`, 2 with `required`) | attribute scan |
| Controls with `aria-invalid` | **0** | attribute scan |
| Inputs with `type="email"` | **0** | attribute scan |
| Inputs with `pattern` | **0** | attribute scan |
| Inputs with `maxLength` | 10 | attribute scan |
| Icon-only buttons (`size="icon"`) | 26, of which 23 have no `aria-label` | grep |

**ZEN-009 (MEDIUM, CONFIRMED):** at most **58 of 242 inputs have a programmatic name**
(56 carry an `id`, 2 an `aria-label`), **no input is implicitly wrapped in a `<label>`**, and
only 41 `htmlFor` attributes exist across all pages — so roughly **184–186 inputs have no
label association at all**. The dominant pattern is a page-local `Field` helper that renders
`<label>` text next to `<Input name=…>` with no `id`/`htmlFor` pair:

```tsx
// frontend/src/app/(registrar)/registrar/students/new/page.tsx:40-75 (abridged)
<label className="...">{label}</label>
<Input name={name} type={type} required={required} … />
```

Consequences: (a) clicking the label does not focus the field; (b) screen readers announce
"edit text, blank" for most fields; (c) validation errors (server `422` or local state)
cannot be attached to the control because no control identity exists.

Positive counter-examples: `(public)/login/page.tsx` uses `role="radiogroup"` +
`aria-label`, `components/ui/input.tsx` styles `aria-[invalid=true]` (so the *plumbing*
exists — it is simply never set), and `RoleLayout` uses `aria-label="Main navigation"` and
labelled mobile open/close buttons.

**ZEN-010 (MEDIUM, CONFIRMED):** no native format validation anywhere in the frontend
(0 `type="email"`, 0 `pattern`), while the backend also types email as a bare `str`
(`backend/app/schemas/auth.py:9`) — so a malformed address can be submitted, accepted and
stored. Validation is effectively "required + numeric min/max (34/19 usages) + server 422".

---

## 4. Interaction design findings

| Observation | Evidence | Severity |
|---|---|---|
| Destructive action without confirmation: deleting a database backup | `(super-admin)/super-admin/backups/page.tsx:86-90` calls `handleDelete` directly from a trash icon; no `ConfirmDialog` | HIGH (data-loss shaped) |
| `ConfirmDialog` exists but is used in only 6 files | `grep` → corporate employees, finance approvals, inventory purchases, … | MEDIUM |
| Export failures reported with `alert()` — the only `alert()` in the app | `(admin)/admin/exports/page.tsx:45` | LOW |
| Backup table is a raw `<table>` with no `overflow-x-auto` wrapper | same page, lines 63-96 | MEDIUM (mobile overflow) |
| Toast system exists and is used widely (`hooks/use-toast.ts`, `<Toaster/>` in root layout) | — | positive |
| Icon-only row actions rely on `title` instead of `aria-label` | backups page lines 86-90 | LOW |

---

## 5. Responsive design (source-level)

- 52 raw `<table>` elements across pages; only 17 files under `app/` + `components/` contain
  an `overflow-x` wrapper → horizontal scrolling is **not systematic**; dense tables (backups,
  statements, marksheet) will overflow on narrow screens.
- `RoleLayout` implements a mobile drawer (`lg:hidden` trigger + overlay), so navigation is
  usable on small screens.
- Dashboard grids use `lg:grid-cols-*`/`md:grid-cols-*` breakpoints consistently
  (e.g. `(admin)/admin/dashboard/page.tsx:41-54`).
- No runtime verification at 360/768/1280 px was performed — **responsive verdicts are
  source-level only**.

---

## 6. Navigation completeness

- `src/config/navigation.ts` defines **151** `href` entries consumed by `RoleLayout` /
  `RouteGroupShell`.
- 34 non-legacy, non-public routes have no sidebar entry. Most are index redirects
  (`/admin`, `/teacher`, `/parent`, …) or sub-pages reached from a row action. **Four have
  zero inbound links anywhere in the app** (no nav entry, no page link, no redirect):

  | Route | What the operator loses |
  |---|---|
  | `/admin/password-recovery` | Offline recovery workflow for school users — unreachable by clicking |
  | `/super-admin/backups` | Backup create/download/delete — the entire backup UI |
  | `/platform/admin` | Platform admin console |
  | `/platform/services` | Platform service status |

  Verified with `grep -rn 'href="/<route>"|router.push("/<route>' frontend/src` → 0 matches
  (except `/parent/receipts`, which has 1). **ZEN-011 (MEDIUM, CONFIRMED).**

---

## 7. Duplicate / legacy surface

- `(legacy)/` holds 37 pages. `RouteReachability.test.ts` allowlists only
  `/`, `/dashboard`, `/academic*`, `/bulk-import`, `/calendar`, `/communications`,
  `/payroll-budget`, `/procurement`, `/reports`, `/settings`, `/users` as intentionally
  unreachable. The remaining **20 legacy pages stay reachable** and duplicate modern pages:

  | Legacy page | Modern equivalent |
  |---|---|
  | `/finance`, `/finance/create-invoice`, `/finance/create-journal`, `/finance/fee-structures`, `/finance/record-payment`, `/finance/accounts` | `(finance)/finance/dashboard`, `invoices/new`, `journal`, `fee-collection`, `payments`, `ledger` |
  | `/students`, `/students/[id]`, `/students/register` | `/admin/students*`, `/registrar/students*` |
  | `/inventory`, `/inventory/add-item`, `/inventory/categories`, `/inventory/stock-movement` | `(inventory)/inventory/items`, `suppliers`, purchases |
  | `/library`, `/library/add-book` | `(library)/library/books` |
  | `/cafeteria`, `/cafeteria/add-product` | `(cafeteria)/cafeteria/products`, `pos` |
  | `/hr`, `/hr/attendance/mark`, `/hr/contracts/new` | `(hr)/hr/*` |

  Effect: two different UIs for the same job, different validation, different feedback, and a
  support burden. **Not a functional bug** — an architecture/UX debt item, sequenced last in
  the plan.

---

## 8. Visual system assessment

- Tokens are centralised (`globals.css` CSS variables + Tailwind v4 `@theme`; Button/Input/Card
  primitives with consistent radii/heights; `--dur-fast`/`--ease-standard` motion tokens;
  theme + surface classes applied pre-paint by an inline script in `app/layout.tsx`).
- Fonts are self-hosted via `next/font` (Inter, JetBrains Mono, Noto Sans Ethiopic) — correct
  for offline school LANs, and Amharic has a real Ethiopic subset.
- Consistency is strong inside a role group and **inconsistent between modern and legacy
  groups** (§7) — e.g. legacy pages use ad-hoc `div`-based tables/inputs, modern pages use
  the shared primitives.
- No recommendation is made to change the visual language itself; the actionable visual work
  is (a) table overflow containment, (b) label/error affordances, (c) removing the legacy
  duplicates.

---

## 9. What this report does **not** claim

- It does not claim any screen renders correctly at any viewport (no browser session).
- It does not claim colour contrast passes WCAG AA for every token (not measured; the mobile
  design system has such a test, the web design system does not).
- It does not claim keyboard traversal works end-to-end (only that focus styles and
  `aria-label`s exist on some controls).
