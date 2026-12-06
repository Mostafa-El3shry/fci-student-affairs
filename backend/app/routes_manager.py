"""Student Affairs manager: department analytics, SLA, bottlenecks (read-only) + audit viewer shared with admin."""
from datetime import timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import rules
from .db import get_db
from .models import AuditLog, Request, Role, RS, ServiceType, User, utcnow
from .routes_staff import listing
from .security import require_role

router = APIRouter(prefix="/api/manager")
mgr = require_role(Role.MANAGER)
PENDING = (RS.SUBMITTED, RS.PROCESSING, RS.NEEDS_ACTION)


def _hours(a, b) -> float:
    return (b - a).total_seconds() / 3600


@router.get("/overview")
def overview(days: int = 14, u: User = Depends(mgr), db: Session = Depends(get_db)):
    now = utcnow()
    since = now - timedelta(days=max(1, min(60, days)))
    rows = list(db.scalars(select(Request).where(Request.created_at >= since)))
    svc = {s.code: s for s in db.scalars(select(ServiceType))}
    def stats(rs):
        done = [r for r in rs if r.done_at and r.status == RS.COMPLETED]
        return {"total": len(rs), "pending": sum(r.status in PENDING for r in rs), "ready": sum(r.status == RS.READY for r in rs),
                "completed": len(done), "needs_action": sum(r.status == RS.NEEDS_ACTION for r in rs),
                "avg_hours": round(sum(_hours(r.created_at, r.done_at) for r in done) / len(done), 1) if done else None}
    per_dept = [{"dept": d, **stats([r for r in rows if r.department == d])} for d in (*rules.DEPARTMENTS, "General")]
    done = [r for r in rows if r.status == RS.COMPLETED and r.done_at and r.sla_due]
    sla = round(100 * sum(r.done_at <= r.sla_due for r in done) / len(done)) if done else None
    comp = [r for r in rows if r.category == "COMPLAINT"]
    comp_done = [r for r in comp if r.status == RS.COMPLETED and r.done_at and r.sla_due]
    daily = []
    for i in range(min(days, 14) - 1, -1, -1):
        a = (now - timedelta(days=i)).replace(hour=0, minute=0, second=0, microsecond=0)
        b = a + timedelta(days=1)
        daily.append({"day": a.strftime("%d/%m"), "created": sum(a <= r.created_at < b for r in rows), "completed": sum(bool(r.done_at) and a <= r.done_at < b and r.status == RS.COMPLETED for r in rows)})
    live = list(db.scalars(select(Request).where(Request.status.in_(RS.OPEN))))
    bottlenecks = []
    for code, s in svc.items():
        mine = [r for r in live if r.service_code == code and r.status != RS.PENDING_PAYMENT]
        if not mine:
            continue
        bottlenecks.append({"service": s.name, "service_ar": s.name_ar, "open": len(mine), "overdue": sum(bool(r.sla_due and r.sla_due < now and r.status != RS.READY) for r in mine),
                            "oldest_hours": round(max(_hours(r.created_at, now) for r in mine), 1),
                            "stuck_ready": sum(r.status == RS.READY and bool(r.ready_at) and _hours(r.ready_at, now) > 24 for r in mine)})
    bottlenecks.sort(key=lambda b: (-b["overdue"], -b["open"]))
    return {"kpis": {"total": len(rows), "pending": sum(r.status in PENDING for r in live), "ready": sum(r.status == RS.READY for r in live),
                     "pending_payment": sum(r.status == RS.PENDING_PAYMENT for r in live),
                     "overdue": sum(bool(r.sla_due and r.sla_due < now) and r.status in PENDING for r in live),
                     "sla_pct": sla, "complaints_open": sum(r.category == "COMPLAINT" for r in live),
                     "complaint_sla_pct": round(100 * sum(r.done_at <= r.sla_due for r in comp_done) / len(comp_done)) if comp_done else None,
                     "stuck_ready": sum(r.status == RS.READY and bool(r.ready_at) and _hours(r.ready_at, now) > 24 for r in live)},
            "per_dept": per_dept, "daily": daily, "bottlenecks": bottlenecks}


@router.get("/complaints")
def complaints(u: User = Depends(mgr), db: Session = Depends(get_db)):
    now = utcnow()
    rows = list(db.scalars(select(Request).where(Request.category == "COMPLAINT").order_by(Request.created_at.desc()).limit(100)))
    cats: dict[str, int] = {}
    out = []
    for r in rows:
        import json
        pl = json.loads(r.payload or "{}")
        cats[pl.get("category", "?")] = cats.get(pl.get("category", "?"), 0) + 1
        open_ = r.status in RS.OPEN
        out.append({"id": r.id, "number": r.number, "status": r.status, "category": pl.get("category"), "subject": pl.get("subject"), "department": r.department,
                    "student_id": rules.mask_id(r.student.username), "age_hours": round(_hours(r.created_at, r.done_at or now), 1),
                    "breached": bool(r.sla_due and ((r.done_at or now) > r.sla_due)), "open": open_, "response": r.response})
    return {"items": out, "by_category": cats}


@router.get("/requests")
def all_requests(status: str = "", category: str = "", dept: str = "", search: str = "", page: int = 1, overdue: bool = False, u: User = Depends(mgr), db: Session = Depends(get_db)):
    return listing(db, status=status, category=category, dept=dept, search=search, page=max(1, page), page_size=12, overdue=overdue)


@router.get("/officers")
def officers(u: User = Depends(mgr), db: Session = Depends(get_db)):
    out = []
    for o in db.scalars(select(User).where(User.role == Role.OFFICER)):
        mine = list(db.scalars(select(Request).where(Request.assigned_to == o.id)))
        done = [r for r in mine if r.status == RS.COMPLETED and r.done_at]
        out.append({"id": o.id, "name": o.full_name, "name_ar": o.full_name_ar, "window": o.window.name if o.window else None, "active": o.active,
                    "handled": len(mine), "open": sum(r.status in (RS.PROCESSING, RS.READY) for r in mine), "completed": len(done),
                    "avg_hours": round(sum(_hours(r.created_at, r.done_at) for r in done) / len(done), 1) if done else None})
    return out


def audit_rows(db: Session, actor: str = "", action: str = "", page: int = 1, size: int = 15):
    q = select(AuditLog)
    if actor:
        q = q.where(AuditLog.actor.ilike(f"%{actor}%"))
    if action:
        q = q.where(AuditLog.action.ilike(f"%{action}%"))
    total = db.scalar(select(func.count()).select_from(q.subquery())) or 0
    rows = db.scalars(q.order_by(AuditLog.id.desc()).offset((page - 1) * size).limit(size))
    return {"items": [{"id": a.id, "at": a.at.isoformat(), "actor": a.actor, "role": a.role, "action": a.action, "target": a.target, "detail": a.detail} for a in rows], "total": total, "page": page, "page_size": size}


@router.get("/audit")
def audit(actor: str = "", action: str = "", page: int = 1, u: User = Depends(mgr), db: Session = Depends(get_db)):
    return audit_rows(db, actor, action, max(1, page))
