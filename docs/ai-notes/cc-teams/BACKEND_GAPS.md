# BACKEND_GAPS — data that has no source yet (never faked)

| Area | Gap | What the UI shows today |
|---|---|---|
| Printing | No printer table (model, status, ink, last job per device) exists in the CC database | The Printing portal shows the job queue (queued/printing/done/failed), batches, reprints and the assignee. A "Printers" section is **not** shown instead of inventing one |
| Printing | No card-preview image is stored on the CC side (card previews live in the school ERP, not in the CC DB) | Printing shows job item/quantity/school; no preview image |
| Finance | No refund/discount tables exist | The Manager approvals queue shows licence requests only |
| Support | No SLA start/stop timestamps per ticket | Support shows status counts and the ticket list; no SLA percentage |
| Director | "Revenue" is invoice/payment based (the CC billing tables), not the schools' own fee collection | The Overview says "billed / collected / outstanding" from `invoices` + `payments` |
| Manager | Assignment targets are staff accounts with a team; no capacity/leave data | Workload shows open tickets and queued print jobs per staff account |
| Any team | `assigned_to` on print jobs is new (1.2.0) — old rows are empty | Empty assignee renders as `—` |

Filling a gap means adding a real table + endpoint + test; the portal already renders
"No data recorded" for a section that returns no numbers.
