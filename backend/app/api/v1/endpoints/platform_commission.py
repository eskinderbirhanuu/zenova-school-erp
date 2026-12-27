"""Platform Commission API Endpoints — director dashboard, super admin dashboard, invoice payment."""
import logging
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

from fastapi import Request

from app.api.v1.deps import get_current_user
from app.config import settings
from app.core.payment_gateway import PaymentGatewayFactory
from app.core.permissions import Permission, require_permission
from app.database import get_db
from app.models.monthly_platform_invoice import MonthlyPlatformInvoice
from app.models.platform_fee import PlatformFee
from app.models.school import School
from app.models.user import User
from app.services.health_alert_service import notify_health_flip
from app.services.license_authority_client import PING_PATH
from app.services.platform_commission_service import (
    get_school_dashboard,
    get_super_admin_dashboard,
    mark_invoice_paid,

    verify_platform_invoice_payment,
    PlatformCommissionError,
    PLATFORM_FEE_PER_TRANSACTION,
)

router = APIRouter(tags=["platform-commission"])


def _license_server_status() -> dict:
    """Probe the licence authority (a real dependency) with a short timeout.

    Probes `/api/v1/license/ping` — the only health route both authority
    implementations expose. This used to probe `/health/live`, which no licence
    authority serves, so the super-admin dashboard reported a healthy authority
    as degraded on every load.
    """
    url = (settings.license_server_url or "").rstrip("/")
    try:
        import httpx

        resp = httpx.get(f"{url}{PING_PATH}", timeout=2.0)
    except Exception as e:
        return {"status": "down", "detail": str(e)[:120], "url": url}
    if resp.status_code == 200:
        return {"status": "operational", "url": url}
    if resp.status_code == 404:
        return {
            "status": "degraded",
            "detail": "no /api/v1/license/ping here — point LICENSE_SERVER_URL at a licence authority",
            "url": url,
        }
    return {"status": "degraded", "detail": f"HTTP {resp.status_code}", "url": url}


@router.get("/platform/health")
def platform_health(
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.LICENSE_MANAGE),
):
    """Super admin health overview — REAL infrastructure checks, no mocks.

    Returns the live status of each core dependency plus alerts derived from
    actual failures (services down, expired/suspended licenses, sync backlog).
    """
    import time as _time

    from sqlalchemy import text as _text

    from app.core import server_identity

    services = []
    alerts = []

    # Database (core dependency)
    try:
        t0 = _time.perf_counter()
        db.execute(_text("SELECT 1"))
        latency = round((_time.perf_counter() - t0) * 1000, 1)
        services.append({"name": "Database", "status": "operational", "detail": f"{latency}ms"})
    except Exception as e:
        services.append({"name": "Database", "status": "down", "detail": str(e)[:120]})
        alerts.append({"severity": "critical", "message": "Database is unreachable", "source": "database"})

    # Redis (rate limiting, license status cache)
    try:
        from app.core.redis_client import get_redis

        get_redis().ping()
        services.append({"name": "Redis", "status": "operational", "detail": None})
    except Exception as e:
        services.append({"name": "Redis", "status": "down", "detail": str(e)[:120]})
        alerts.append({"severity": "warning", "message": "Redis is unreachable (rate limiting degraded)", "source": "redis"})

    # License server (external dependency for cloud-verified licenses)
    lic_status = _license_server_status()
    services.append({"name": "License Server", **lic_status})
    if lic_status["status"] != "operational":
        alerts.append({
            "severity": "warning",
            "message": f"License server is {lic_status['status']} — cloud license verification degraded",
            "source": "license_server",
        })

    # API process (this request serving proves it)
    identity = server_identity.get_server_identity()
    services.append({
        "name": "API",
        "status": "operational",
        "detail": f"role={identity.get('server_role') or 'unknown'}",
    })

    # Expired / suspended licenses (real license rows)
    try:
        from app.models.license import License, LicenseStatus

        # valid_until may be naive (seeded rows carry no tzinfo) — compare with naive UTC.
        now = datetime.now(UTC).replace(tzinfo=None)
        expired = (
            db.query(func.count(License.id))
            .filter(License.valid_until.isnot(None), License.valid_until < now)
            .scalar() or 0
        )
        suspended = (
            db.query(func.count(License.id))
            .filter(License.status == LicenseStatus.SUSPENDED)
            .scalar() or 0
        )
        if expired:
            alerts.append({
                "severity": "warning",
                "message": f"{expired} license(s) expired",
                "source": "licenses",
            })
        if suspended:
            alerts.append({
                "severity": "critical",
                "message": f"{suspended} license(s) suspended",
                "source": "licenses",
            })
        services.append({"name": "Licenses", "status": "operational", "detail": f"{expired} expired, {suspended} suspended"})
    except Exception as e:
        logger.warning("License status check failed", exc_info=True)
        services.append({"name": "Licenses", "status": "unknown", "detail": str(e)[:120]})

    # Sync backlog (real sync queue)
    try:
        from app.models.sync_queue import SyncQueue

        pending = (
            db.query(func.count(SyncQueue.id))
            .filter(SyncQueue.status.in_(["pending", "retrying"]))
            .scalar() or 0
        )
        if pending > 100:
            alerts.append({
                "severity": "warning",
                "message": f"Sync backlog: {pending} pending items",
                "source": "sync",
            })
        services.append({"name": "Sync Worker", "status": "operational", "detail": f"{pending} pending"})
    except Exception:
        services.append({"name": "Sync Worker", "status": "unknown", "detail": None})

    critical = [a for a in alerts if a["severity"] == "critical"]
    overall = "critical" if critical else ("degraded" if alerts else "ok")

    # Notify super-admins (in-app + WebSocket) when health flips to critical.
    try:
        notify_health_flip(db, overall, critical)
    except Exception:
        logger.warning("Health flip notification failed", exc_info=True)

    return {
        "status": overall,
        "timestamp": datetime.now(UTC).isoformat(),
        "services": services,
        "alerts": alerts,
    }


@router.get("/platform/dashboard")
def platform_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Director dashboard — current month fees, invoice, history."""
    if not current_user.school_id:
        raise HTTPException(status_code=400, detail="No school associated")
    return get_school_dashboard(db, current_user.school_id)


@router.get("/platform/admin/dashboard")
def platform_admin_dashboard(
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.LICENSE_MANAGE),
):
    """Super admin dashboard — platform revenue overview (super-admin only)."""
    return get_super_admin_dashboard(db)


@router.post("/platform/invoice/{invoice_id}/pay")
def pay_platform_invoice(
    invoice_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Initialize payment for a platform invoice via configured gateway."""
    if not settings.feature_chapa:
        raise HTTPException(status_code=503, detail="Chapa is not available")
    if not current_user.school_id:
        raise HTTPException(status_code=400, detail="No school associated")

    inv = db.query(MonthlyPlatformInvoice).filter(
        MonthlyPlatformInvoice.id == invoice_id,
        MonthlyPlatformInvoice.school_id == current_user.school_id,
    ).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Invoice not found")
    if inv.status == "paid":
        raise HTTPException(status_code=400, detail="Invoice already paid")

    school = db.query(School).filter(School.id == current_user.school_id).first()

    gateway = PaymentGatewayFactory.get_gateway(settings.payment_gateway, db=db, school_id=current_user.school_id)

    try:
        result = gateway.initialize_payment(
            amount=inv.total_amount,
            currency=settings.payment_currency,
            email=current_user.email or settings.payment_platform_email,
            first_name=school.name if school else "School",
            last_name="Platform Fee",
            tx_ref=f"{settings.payment_invoice_prefix}{inv.invoice_number}",
            callback_url=f"{settings.base_url}/api/v1/platform/invoice/webhook",
            return_url=f"{settings.base_url}/platform/invoice/success?invoice={inv.invoice_number}",
            description=f"Platform fee invoice {inv.invoice_number}",
        )
        return {
            "checkout_url": result.checkout_url,
            "reference": result.gateway_reference,
            "invoice_number": inv.invoice_number,
            "amount": inv.total_amount,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/platform/invoice/webhook")
async def platform_invoice_webhook(
    request: Request,
    db: Session = Depends(get_db),
):
    """Handle payment gateway webhook for platform invoice payments."""
    if not settings.feature_chapa:
        raise HTTPException(status_code=503, detail="Chapa is not available")
    payload = await request.body()
    data = await request.json()
    tx_ref = data.get("tx_ref", "")
    status = data.get("status", "")

    gateway = PaymentGatewayFactory.get_gateway(settings.payment_gateway, db=db)
    signature = request.headers.get("X-Chapa-Signature", "")
    if not gateway.verify_webhook_signature(payload, signature):
        raise HTTPException(status_code=400, detail="Invalid webhook signature")

    try:
        prefix = settings.payment_invoice_prefix
        if status == "success" and tx_ref.startswith(prefix):
            invoice_number = tx_ref.replace(prefix, "")
            inv = db.query(MonthlyPlatformInvoice).filter(
                MonthlyPlatformInvoice.invoice_number == invoice_number,
            ).with_for_update().first()
            if inv and inv.status != "paid":
                # SECURITY (A-03/A-04): confirm amount, currency and tx_ref with Chapa first.
                verification = gateway.verify_transaction(tx_ref)
                try:
                    verify_platform_invoice_payment(inv, tx_ref, verification.raw)
                except PlatformCommissionError as exc:
                    logger.warning("Platform invoice verification mismatch for %s: %s", tx_ref, exc)
                    raise HTTPException(status_code=400, detail="Chapa verification does not match the invoice")
                mark_invoice_paid(db, inv.id, data.get("reference", ""), "system")
                db.commit()
            return {"status": "success"}

        return {"status": "ignored"}
    except HTTPException:
        raise
    except Exception:
        logger.exception("Platform invoice webhook processing failed")
        raise HTTPException(status_code=500, detail="Webhook processing failed")


@router.get("/platform/reports/daily")
def daily_revenue_report(
    date_str: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.LICENSE_MANAGE),
):
    """Daily platform revenue report (super-admin only)."""
    from datetime import date as dt_date
    target = dt_date.fromisoformat(date_str) if date_str else dt_date.today()

    fees = db.query(PlatformFee).filter(
        func.date(PlatformFee.created_at) == target,
    ).all()

    total = sum(f.fee_amount for f in fees)
    return {
        "date": target.isoformat(),
        "total_fees": float(total),
        "pending": sum(1 for f in fees if f.status == "pending"),
        "paid": sum(1 for f in fees if f.status == "paid"),
        "invoiced": sum(1 for f in fees if f.status == "invoiced"),
        "count": len(fees),
    }


@router.get("/platform/reports/monthly")
def monthly_revenue_report(
    month: int | None = None,
    year: int | None = None,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.LICENSE_MANAGE),
):
    """Monthly platform revenue report (super-admin only)."""
    now = datetime.now(UTC)

    m = month or now.month
    y = year or now.year

    invoices = db.query(MonthlyPlatformInvoice).filter(
        MonthlyPlatformInvoice.month == m,
        MonthlyPlatformInvoice.year == y,
    ).all()

    total_invoiced = sum(inv.total_amount for inv in invoices)
    total_paid = sum(inv.total_amount for inv in invoices if inv.status == "paid")
    total_transactions = sum(inv.transaction_count for inv in invoices)

    return {
        "month": m,
        "year": y,
        "total_transactions": total_transactions,
        "total_invoiced": float(total_invoiced),
        "total_paid": float(total_paid),
        "total_pending": float(total_invoiced - total_paid),
        "schools_invoiced": len(invoices),
    }


@router.get("/platform/fleet-health")
def platform_fleet_health(
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.AUDIT_VIEW),
):
    """ZENOVA staff fleet monitor — real per-school telemetry only.

    Online/last-seen/version come from received heartbeats; user counts and
    24h security events from the platform DB. CPU/backup-per-school telemetry
    is intentionally absent until the heartbeat schema carries it (never faked).
    """
    from datetime import timedelta, datetime, timezone
    from sqlalchemy import or_
    from app.models.heartbeat import SchoolHeartbeat, SchoolHeartbeatMetrics
    from app.models.audit_log import AuditLog
    from app.models.license import License
    from app.models.user import User as UserModel

    now = datetime.now(timezone.utc)
    since = now - timedelta(hours=24)

    schools = db.query(School).order_by(School.name).all()
    latest_hb = {}
    for hb in (
        db.query(SchoolHeartbeat)
        .filter(SchoolHeartbeat.received_at >= now - timedelta(days=30))
        .order_by(SchoolHeartbeat.received_at.desc())
        .all()
    ):
        if hb.school_code not in latest_hb:
            latest_hb[hb.school_code] = hb

    # Latest CPU/backup telemetry per school (from the newest heartbeat that carried it)
    latest_metrics = {}
    history_metrics = {}
    for m in (
        db.query(SchoolHeartbeatMetrics)
        .filter(SchoolHeartbeatMetrics.school_code.in_(list(latest_hb.keys())))
        .order_by(SchoolHeartbeatMetrics.received_at.desc())
        .limit(200)
        .all()
        if latest_hb else []
    ):
        if m.school_code not in latest_metrics:
            latest_metrics[m.school_code] = m
        history_metrics.setdefault(m.school_code, []).append(m)

    user_counts = dict(
        db.query(UserModel.school_id, func.count(UserModel.id))
        .filter(UserModel.school_id.isnot(None), UserModel.is_active == True)
        .group_by(UserModel.school_id)
        .all()
    )

    sec_counts = dict(
        db.query(AuditLog.school_id, func.count(AuditLog.id))
        .filter(
            AuditLog.school_id.isnot(None),
            AuditLog.created_at >= since,
            or_(AuditLog.action.ilike("%FAILED%"), AuditLog.action.ilike("%SECURITY%")),
        )
        .group_by(AuditLog.school_id)
        .all()
    )

    license_by_school = {}
    for lic in db.query(License).order_by(License.valid_until.desc()).all():
        if lic.school_id and lic.school_id not in license_by_school:
            license_by_school[lic.school_id] = lic

    rows = []
    for s in schools:
        hb = latest_hb.get(s.code)
        offline_for = None
        last_seen = None
        version = None
        online = False
        if hb and hb.received_at:
            received = hb.received_at if hb.received_at.tzinfo else hb.received_at.replace(tzinfo=timezone.utc)
            offline_for = int((now - received).total_seconds() / 3600)
            last_seen = hb.received_at.isoformat()
            version = hb.version
            online = offline_for <= 2
        lic = license_by_school.get(s.id)
        rows.append({
            "id": s.id,
            "name": s.name,
            "code": s.code,
            "is_active": s.is_active,
            "online": online,
            "last_seen": last_seen,
            "offline_for_hours": offline_for,
            "last_version": version,
            "license_status": lic.status if lic else None,
            "license_valid_until": lic.valid_until.isoformat() if lic and lic.valid_until else None,
            "active_users": user_counts.get(s.id, 0),
            "security_events_24h": sec_counts.get(s.id, 0),
            "cpu_percent": latest_metrics[s.code].cpu_percent if s.code in latest_metrics else None,
            "backup_healthy": latest_metrics[s.code].backup_healthy if s.code in latest_metrics else None,
            "cpu_history": [
                {"received_at": m.received_at.isoformat() if m.received_at else None, "cpu_percent": m.cpu_percent}
                for m in list(reversed(history_metrics.get(s.code, [])))[-24:]
            ],
        })

    return {
        "generated_at": now.isoformat(),
        "summary": {
            "total_schools": len(rows),
            "online": sum(1 for r in rows if r["online"]),
            "offline_over_24h": sum(1 for r in rows if r["offline_for_hours"] is None or r["offline_for_hours"] > 24),
            "security_events_24h": sum(r["security_events_24h"] for r in rows),
            "backup_unhealthy": sum(1 for r in rows if r["backup_healthy"] is False),
        },
        "schools": rows,
    }


@router.get("/platform/reports/schools")
def school_revenue_report(
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.LICENSE_MANAGE),
):
    """Per-school revenue breakdown (super-admin only)."""

    schools = db.query(School).filter(School.is_active == True).all()
    school_ids = [s.id for s in schools]

    # Batch-load platform fees to avoid N+1 queries
    all_fees = db.query(PlatformFee).filter(
        PlatformFee.school_id.in_(school_ids),
    ).all() if school_ids else []

    # Group fees by school_id
    fees_by_school = {}
    for f in all_fees:
        fees_by_school.setdefault(f.school_id, []).append(f)

    results = []
    for school in schools:
        fees = fees_by_school.get(school.id, [])
        total_fees = sum(f.fee_amount for f in fees)
        paid_fees = sum(f.fee_amount for f in fees if f.status == "paid")
        results.append({
            "school_id": school.id,
            "school_name": school.name,
            "total_fees": float(total_fees),
            "paid_fees": float(paid_fees),
            "pending_fees": float(total_fees - paid_fees),
            "transaction_count": len(fees),
        })

    return results
