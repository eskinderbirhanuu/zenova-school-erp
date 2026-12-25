# 09 — Deployment Results

**Status: NOT DEPLOYED — Phase 5 approval pending.**
This page is the single source of truth for what was actually executed. Nothing here is marked PASS until it has been run and observed on `192.168.128.140`.

---

## 1. Baseline (recorded before any change)

| Item | Value | When |
|---|---|---|
| Host | `john` @ `192.168.128.140`, Ubuntu 26.04 LTS, kernel 7.0.0-14 | 2026-11-29 14:12 UTC |
| Address source | DHCP from `192.168.128.1`, MAC `84:2a:fd:cb:6a:3f` | same |
| Listening ports | 22 (sshd), 53 (resolved stub) | same |
| Firewall | UFW inactive, iptables ACCEPT / 0 rules | same |
| Containers | none (Docker absent) | same |
| ZENOVA artefacts | none | same |
| Disk free | 86 GB of 98 GB on `/` | same |
| RAM | 6.3 GiB available of 7.1 GiB | same |
| Pending updates | 245 (191 security) | same |

## 2. Code changes made before deployment

| Change | File | Verification |
|---|---|---|
| Reject unparseable `valid_until` instead of silently issuing `now + 365d` | `license-server/app/services/license_service.py` | `test_generate_rejects_unparseable_expiry` |
| Back-dated licence is created `EXPIRED`, never `ACTIVE` (issue + expire audit) | same | `test_backdated_license_is_never_active` |
| Renewal to a past date rejected, licence left unchanged | same | `test_renew_rejects_past_expiry` |
| `/license/generate` maps validation failure to HTTP 422 and returns `status` | `license-server/app/api/v1/endpoints/licenses.py` | suite 30/30 |

Licence-server suite: **30 passed, exit 0** (`license-server/tests`, 2026-11-29).

## 3. Execution log

| Phase | Step | Status | Evidence |
|---|---|---|---|
| 1 | Read-only inspection | **DONE** | `01_SERVER_INSPECTION.md` |
| 2 | Repository/architecture inspection | **DONE** | `03`, `05` |
| 3 | Network and security plan | **DONE** | `02`, `06` |
| 4 | Deployment and backup plan | **DONE** | `04`, `07`, `10` |
| 5 | **Approval** | **PENDING** | — |
| 6 | Controlled deployment | not started | — |
| 7 | Licence integration | not started | — |
| 8 | LAN / Android tests | not started | — |
| 9 | Backup + restore test | not started | — |
| 10 | Final documentation | this set | — |

## 4. Phase 6 results (to fill)

| Check | Expected | Observed | Status |
|---|---|---|---|
| Docker version | ≥ 27, compose v2 | | |
| `docker network ls` contains `zenova-shared` | yes | | |
| Containers running | 12 | | |
| Containers healthy | 12 | | |
| `ss -tlnp` | only 22/80/443/8443 | | |
| `ufw status` | active, 4 rules | | |
| ERP `/api/v1/health/live` | 200 | | |
| ERP `/api/v1/health/ready` | 200 | | |
| CC `/api/v1/health/live` | 200 (via 8443) | | |
| Licence `/api/v1/license/ping` | 200 (internal) | | |
| Reboot survival | all healthy, no manual action | | |

## 5. Licence matrix results (from `05` §6)

| ID | Check | Observed | Status |
|---|---|---|---|
| L1 | Authority liveness | | |
| L2 | CC → authority admin login | | |
| L3 | School + licence created via CC | | |
| L4 | Installer accepts matching School ID | | |
| L5 | Installer rejects wrong School ID | | |
| L6 | Installer rejects expired licence | | |
| L7 | Suspended licence rejected | | |
| L8 | Revoked licence rejected permanently | | |
| L9 | Renewal restores validity | | |
| L10 | Heartbeat visible on the authority | | |
| L11 | Authority down → grace, not "valid" | | |
| L12 | Audit trail complete and ordered | | |

## 6. Phase 8 results

To be recorded per `08_LAN_AND_MOBILE_TESTS.md`: W1–W12, A1–A12, CC checks, N1–N5.

## 7. Phase 9 results

| Check | Observed | Status |
|---|---|---|
| Daily ERP dump created | | |
| CC dump created | | |
| Licence SQLite backup created (integrity_check ok) | | |
| Config archive created and encrypted | | |
| Scratch restore table count matches production | | |
| Off-box copy taken to the workstation | | |

## 8. Known limitations at hand-over

- Self-signed certificate (LAN only) — devices need to trust it or accept the warning.
- SSH password authentication still enabled until a key login is proven.
- 245 pending package updates, including 191 security fixes.
- No off-site/cloud backup; off-box copy is to the administrator workstation only.
- Single disk, no RAID.
