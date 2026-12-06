"""Student Affairs officer workspace. Managers may use the same actions (mark ready / confirm pickup)."""
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from . import rules, services as svc
from .db import get_db
from .models import Course, Enrollment, Invoice, Notification, Request, Role, RS, ServiceType, User, Window, utcnow
from .realtime import hub
from .security import require_role

officer = APIRouter(prefix="/api/officer")
router = officer
staff = require_role(Role.OFFICER, Role.MANAGER)


def listing(db: Session, *, status="", category="", dept="", search="", page=1, page_size=10, overdue=False) -> dict:
    q = select(Request).join(User, User.id == Request.user_id)
    if status:
        q = q.where(Request.status.in_(status.split(",")))
    if category:
        q = q.where(Request.category == category)
    if dept:
        q = q.where(Request.department == dept)
    if search:
        q = q.where(or_(Request.number.ilike(f"%{search}%"), User.username.ilike(f"%{search}%"), User.full_name.ilike(f"%{search}%"), User.full_name_ar.ilike(f"%{search}%")))
    if overdue:
        q = q.where(Request.status.in_((RS.SUBMITTED, RS.PROCESSING, RS.NEEDS_ACTION)), Request.sla_due < utcnow())
    total = db.scalar(select(func.count()).select_from(q.subquery())) or 0
    # READY first, then oldest first for work in progress
    rows = db.scalars(q.order_by(Request.created_at.asc() if status and status != RS.COMPLETED else Request.updated_at.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    items = []
    for r in rows:
        d = svc.req_json(db, r)
        d["student"] = {"student_id": r.student.username, "name": r.student.full_name, "name_ar": r.student.full_name_ar}
        items.append(d)
    return {"items": items, "total": total, "page": page, "page_size": page_size}


def _get(db: Session, rid: int) -> Request:
    r = db.get(Request, rid)
    if not r:
        raise HTTPException(404, "Request not found")
    return r


def _out(db: Session, r: Request):
    db.commit()
    hub.request_changed(r.user_id, r.id)
    return svc.req_json(db, r, True)


@officer.get("/overview")
def overview(u: User = Depends(staff), db: Session = Depends(get_db)):
    cnt = lambda *st: db.scalar(select(func.count(Request.id)).where(Request.status.in_(st))) or 0
    today = utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    done_today = db.scalar(select(func.count(Request.id)).where(Request.status == RS.COMPLETED, Request.done_at >= today)) or 0
    overdue = db.scalar(select(func.count(Request.id)).where(Request.status.in_((RS.SUBMITTED, RS.PROCESSING, RS.NEEDS_ACTION)), Request.sla_due < utcnow())) or 0
    by_dept = {d: db.scalar(select(func.count(Request.id)).where(Request.department == d, Request.status.in_((RS.SUBMITTED, RS.PROCESSING)))) or 0 for d in ("General", *rules.DEPARTMENTS)}
    spark = {"created": [], "completed": []}
    for i in range(6, -1, -1):
        a = today - timedelta(days=i)
        b = a + timedelta(days=1)
        spark["created"].append(db.scalar(select(func.count(Request.id)).where(Request.created_at >= a, Request.created_at < b)) or 0)
        spark["completed"].append(db.scalar(select(func.count(Request.id)).where(Request.done_at >= a, Request.done_at < b)) or 0)
    return {"awaiting": cnt(RS.SUBMITTED), "processing": cnt(RS.PROCESSING), "ready": cnt(RS.READY), "needs_action": cnt(RS.NEEDS_ACTION),
            "pending_payment": cnt(RS.PENDING_PAYMENT), "picked_up_today": done_today, "overdue": overdue, "by_dept": by_dept, "spark": spark,
            "window": u.window.name if u.window else None, "window_ar": u.window.name_ar if u.window else None}


@officer.get("/requests")
def requests(status: str = "", category: str = "", dept: str = "", search: str = "", page: int = 1, page_size: int = 10, overdue: bool = False,
             u: User = Depends(staff), db: Session = Depends(get_db)):
    return listing(db, status=status, category=category, dept=dept, search=search, page=max(1, page), page_size=min(50, page_size), overdue=overdue)


@officer.get("/requests/{rid}")
def detail(rid: int, u: User = Depends(staff), db: Session = Depends(get_db)):
    r = _get(db, rid)
    out = svc.req_json(db, r, True)
    s = svc.student_summary(db, r.student)
    out["student"] = {**s, "student_id": r.student.username}
    inv = db.scalar(select(Invoice).where(Invoice.request_id == r.id))
    checks = [{"key": "payment", "ok": r.status != RS.PENDING_PAYMENT and (inv is None or inv.status == "PAID"), "na": inv is None},
              {"key": "financial", "ok": s["financial_clearance"]}]
    if r.category in ("REGISTRATION", "ADD_DROP"):
        pl = out["payload"]
        codes = pl.get("courses") or [pl.get("code")]
        passed = svc.passed_codes(db, r.user_id)
        cs = list(db.scalars(select(Course).where(Course.code.in_(codes))))
        out["courses"] = [{**svc.course_dict(c), "prereq_ok": all(p in passed for p in c.prereq_list()), "dept_ok": c.department in ("GEN", s["department"]), "level_ok": c.level <= s["level"]} for c in cs]
        held = sum(c.credits for c in svc.codes_by_status(db, r.user_id, "REGISTERED").values())
        pend = sum(c.credits for c in svc.codes_by_status(db, r.user_id, "PENDING").values())
        total = pend if r.category == "REGISTRATION" else held + (cs[0].credits if cs and pl.get("action") == "ADD" else -(cs[0].credits if cs else 0))
        lim = s["limits"]
        checks.append({"key": "prerequisites", "ok": all(c["prereq_ok"] and c["dept_ok"] and c["level_ok"] for c in out["courses"])})
        checks.append({"key": "load", "ok": lim["min"] <= total <= lim["max"], "value": total})
    out["checks"] = checks
    return out


class Win(BaseModel):
    window_id: int | None = None


class Code(BaseModel):
    code: str


class Text(BaseModel):
    note: str = ""


class Item(BaseModel):
    key: str
    value: str | bool


@officer.post("/requests/{rid}/start")
def start(rid: int, u: User = Depends(staff), db: Session = Depends(get_db)):
    r = _get(db, rid)
    svc.start(db, r, u)
    return _out(db, r)


@officer.post("/requests/{rid}/ready")
def ready(rid: int, body: Win, u: User = Depends(staff), db: Session = Depends(get_db)):
    r = _get(db, rid)
    svc.mark_ready(db, r, u, body.window_id)
    out = _out(db, r)
    hub.notify(f"student:{r.user_id}", "ready", r.id)
    return out


@officer.post("/requests/{rid}/pickup")
def pickup(rid: int, body: Code, u: User = Depends(staff), db: Session = Depends(get_db)):
    r = _get(db, rid)
    svc.confirm_pickup(db, r, u, body.code)
    return _out(db, r)


@officer.post("/requests/{rid}/needs-action")
def needs_action(rid: int, body: Text, u: User = Depends(staff), db: Session = Depends(get_db)):
    r = _get(db, rid)
    svc.needs_action(db, r, u, body.note)
    return _out(db, r)


@officer.post("/requests/{rid}/reject")
def reject(rid: int, body: Text, u: User = Depends(staff), db: Session = Depends(get_db)):
    r = _get(db, rid)
    svc.needs_action(db, r, u, body.note, reject=True)
    return _out(db, r)


@officer.post("/requests/{rid}/respond")
def respond(rid: int, body: Text, u: User = Depends(staff), db: Session = Depends(get_db)):
    r = _get(db, rid)
    svc.respond(db, r, u, body.note)
    return _out(db, r)


@officer.patch("/requests/{rid}/checklist")
def checklist(rid: int, body: Item, u: User = Depends(staff), db: Session = Depends(get_db)):
    r = _get(db, rid)
    pl = svc.jl(r.payload)
    if r.category != "FILE" or body.key not in pl.get("checklist", {}) or body.value not in ("RECEIVED", "MISSING", "INVALID", "NA", "SUBMITTED"):
        raise HTTPException(422, "Invalid checklist update")
    if r.status not in (RS.SUBMITTED, RS.PROCESSING):
        raise HTTPException(409, "File is not under review")
    pl["checklist"][body.key] = body.value
    import json
    r.payload = json.dumps(pl, ensure_ascii=False)
    svc.audit(db, u, "file.checklist", r.number, f"{body.key}={body.value}")
    return _out(db, r)


@officer.patch("/requests/{rid}/clearance")
def clearance(rid: int, body: Item, u: User = Depends(staff), db: Session = Depends(get_db)):
    r = _get(db, rid)
    pl = svc.jl(r.payload)
    if r.category != "WITHDRAWAL" or body.key not in ("library", "lab") or not isinstance(body.value, bool):
        raise HTTPException(422, "Invalid clearance update")
    if r.status not in (RS.SUBMITTED, RS.PROCESSING):
        raise HTTPException(409, "Request is not under review")
    pl.setdefault("clearance", {})[body.key] = body.value
    import json
    r.payload = json.dumps(pl, ensure_ascii=False)
    svc.audit(db, u, "withdrawal.clearance", r.number, f"{body.key}={body.value}")
    return _out(db, r)


@officer.get("/windows")
def windows(u: User = Depends(staff), db: Session = Depends(get_db)):
    busy = {w: n for w, n in db.execute(select(Request.window_id, func.count(Request.id)).where(Request.status == RS.READY).group_by(Request.window_id))}
    return [{"id": w.id, "name": w.name, "name_ar": w.name_ar, "status": w.status, "ready": busy.get(w.id, 0), "mine": w.id == u.window_id} for w in db.scalars(select(Window).order_by(Window.id))]


class WinStatus(BaseModel):
    status: str


@officer.post("/windows/{wid}/status")
def window_status(wid: int, body: WinStatus, u: User = Depends(staff), db: Session = Depends(get_db)):
    w = db.get(Window, wid)
    if not w or body.status not in ("ONLINE", "BUSY", "BREAK", "OFFLINE"):
        raise HTTPException(422, "Invalid window or status")
    w.status = body.status
    svc.audit(db, u, "window.status", w.name, body.status)
    db.commit()
    hub.notify("display", "window")
    hub.notify("affairs", "window")
    return {"ok": True}


@officer.get("/alerts")
def alerts(u: User = Depends(staff), db: Session = Depends(get_db)):
    """Delivery log of Ready-for-Pickup alerts (in-app / SMS / email)."""
    rows = db.execute(select(Notification, User).join(User, User.id == Notification.user_id).where(Notification.kind == "READY").order_by(Notification.id.desc()).limit(60)).all()
    return [{"id": n.id, "channel": n.channel, "student": rules.mask_id(us.username), "meta": svc.jl(n.meta), "at": n.created_at.isoformat(), "read": n.read} for n, us in rows]
