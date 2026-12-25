# Phase 9 — Performance (J)

Measured on this machine with `curl -w '%{time_starttransfer} %{time_total}'` through
nginx (`https`-equivalent path: `http://localhost:8080` loopback listener). Single run per
row, authenticated as ADMIN unless noted. These are wall-clock numbers from one laptop, not
a benchmark: they show where latency sits, not a capacity ceiling.

## Page TTFB (seconds)

| Page | TTFB | Total |
|---|---|---|
| `/login` | 0.045 | 0.047 |
| `/admin/dashboard` | 0.024 | 0.024 |
| `/admin/students` | 1.276 | 1.276 (cold — first request after deploy) |
| `/admin/students` (warm, repeat) | 0.123 then **0.052** | — |
| `/admin/report-cards` | 0.025 | 0.026 |
| `/finance/payroll` | 0.033 | 0.034 |
| `/teacher/dashboard` | 0.025 | 0.025 |
| `/student/dashboard` | 0.035 | 1.128 (cold) / 0.051 warm |
| `/parent/dashboard` | 0.035 | 0.035 |

The 1.1–1.3 s entries are **cold renders**: the first hit to a Next.js route after a new
image starts, when the standalone server compiles/prepares it. Re-measured, the same pages
answer in 52–123 ms. No route showed sustained slowness.

## API latency (seconds)

| Endpoint | TTFB |
|---|---|
| `/api/v1/dashboard/overview` | 0.229 |
| `/api/v1/audit-logs` | 0.189 |
| `/api/v1/invoices` | 0.112 |
| `/api/v1/students?limit=50` | 0.081 |
| `/api/v1/inventory/items` | 0.076 |
| `/api/v1/library/books` | 0.044 |

`/dashboard/overview` at ~229 ms is the heaviest read (it aggregates several modules in one
call); `/audit-logs` at ~189 ms is the next. Both are acceptable for a single-school
deployment and neither is near a problem threshold.

## Not measured

- Load/concurrency, because a laptop running the whole stack plus a browser is not a load
  generator and the numbers would mislead.
- Database query plans (`EXPLAIN`) — out of scope for this pass; the 6-student, 1-school
  demo dataset would not exercise real index behaviour anyway.
