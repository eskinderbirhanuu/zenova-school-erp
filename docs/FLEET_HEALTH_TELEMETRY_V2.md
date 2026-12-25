# Fleet Health Telemetry — v2 refinements

**Status:** Implemented (single increment on top of `2c4ef9c`)
**Scope:** additive only — no licensing/auth/isolation changes, no existing feature removed.

## Items

### 1. CPU history (sparkline) per school
- `GET /platform/fleet-health` rows gain `cpu_history`: chronological list (oldest→newest, last 24 samples) of `{received_at, cpu_percent}` from `school_heartbeat_metrics`. Schools with no telemetry → `[]` (never simulated).
- Fleet page renders an inline SVG sparkline (token colors via `currentColor`, same CPU thresholds) next to the CPU badge.

### 2. Telemetry retention (scheduler)
- `app/services/heartbeat_service.py::purge_old_telemetry(db, metrics_days=30, heartbeat_days=90)` — deletes `school_heartbeat_metrics` older than 30 days and `school_heartbeats` older than 90 days; returns deleted counts. Keeps the newest heartbeat row always (fleet "last seen" safety).
- Scheduler job `purge_heartbeat_telemetry`, daily 03:40, same error-isolation pattern as existing jobs.

### 3. Backup unhealthy → CC alert notification
- `app/services/heartbeat_service.py::notify_backup_status_change(db, school_code, healthy)` — called by the heartbeat receiver after persisting metrics.
  - Transition-based (no spam): alert only when previous sample was healthy/absent and the new one is unhealthy → `"Fleet alert — backup unhealthy: {school}"`.
  - Previous unhealthy → now healthy → recovery notification `"Fleet recovered — backup healthy again: {school}"`.
  - Previous unhealthy → still unhealthy → silent.
- Recipients: active superusers + active `ZENOVA_CORPORATE_ADMIN` role holders (CC-side, `school_id=None`), `notification_type="fleet_alert"`, `reference_type="backup_status"`. Best-effort; failures never break the heartbeat.

### 4. Cleanup
- Unused `hb_ids` variable removed from the fleet-health metrics query.

## Tests
- `tests/test_fleet_telemetry.py` extended: cpu_history ordering/presence, backup alert transitions (alert once → silent → recovery), purge deletes only old rows.
