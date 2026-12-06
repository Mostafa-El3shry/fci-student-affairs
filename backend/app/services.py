"""Business logic: registration validation, request lifecycle, invoices/payments and the Ready-for-Pickup alert."""
import json
import random
import string
from datetime import timedelta

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import rules
from .models import (AuditLog, Course, Enrollment, Invoice, Notification, Request, RequestEvent, RS, ServiceType,
                     Setting, StudentProfile, User, Window, utcnow)
from .realtime import hub

READY_TITLE = "Your request is ready — please visit Student Affairs to collect it"
READY_TITLE_AR = "طلبك جاهز الآن — يرجى التوجه إلى شئون الطلاب للاستلام"
REQUIRED_ID = {
    "REGISTRATION": ("University ID card + payment receipt", "كارنيه الجامعة + إيصال السداد"),
    "ADD_DROP": ("University ID card", "كارنيه الجامعة"),
    "FILE": ("Original documents + National ID card", "الأصول + بطاقة الرقم القومي"),
    "WITHDRAWAL": ("National ID card + clearance slips", "بطاقة الرقم القومي + إخلاء الطرف"),
    "DOCUMENT": ("University ID card + payment receipt", "كارنيه الجامعة + إيصال السداد"),
}
GATED = {"REGISTRATION", "ADD_DROP", "DOCUMENT", "WITHDRAWAL"}  # blocked while there is an unpaid balance


def jl(s: str, default=None):
    try:
        return json.loads(s)
    except Exception:
        return default if default is not None else {}


def audit(db: Session, user: User | None, action: str, target: str = "", detail: str = "") -> None:
    db.add(AuditLog(actor=user.username if user else "system", role=user.role if user else "", action=action, target=target, detail=detail))


def setting(db: Session, key: str, default: str = "") -> str:
    s = db.get(Setting, key)
    return s.value if s else default


def put_setting(db: Session, key: str, value: str) -> None:
    s = db.get(Setting, key)
    if s:
        s.value = value
    else:
        db.add(Setting(key=key, value=value))


# ---------------------------------------------------------------- academic helpers
def course_dict(c: Course) -> dict:
    return {"id": c.id, "code": c.code, "name": c.name, "name_ar": c.name_ar, "credits": c.credits, "level": c.level,
            "department": c.department, "elective": c.elective, "prerequisites": c.prereq_list(), "active": c.active}


def codes_by_status(db: Session, uid: int, *statuses: str) -> dict[str, Course]:
    rows = db.execute(select(Enrollment, Course).join(Course, Course.id == Enrollment.course_id)
                      .where(Enrollment.user_id == uid, Enrollment.status.in_(statuses))).all()
    return {c.code: c for _, c in rows}


def passed_codes(db: Session, uid: int) -> set[str]:
    return set(codes_by_status(db, uid, "PASSED"))


def student_summary(db: Session, user: User) -> dict:
    p = user.profile
    registered = codes_by_status(db, user.id, "REGISTERED")
    pending = codes_by_status(db, user.id, "PENDING")
    draft = codes_by_status(db, user.id, "DRAFT")
    reg_cr = sum(c.credits for c in registered.values()) + sum(c.credits for c in pending.values())
    level = rules.level_for(p.completed_credits)
    unpaid = db.scalar(select(func.count(Invoice.id)).where(Invoice.user_id == user.id, Invoice.kind == "ARREARS", Invoice.status == "UNPAID")) or 0
    return {
        "student_id": user.username, "name": user.full_name, "name_ar": user.full_name_ar, "department": p.department,
        "level": level, "completed_credits": p.completed_credits, "total_credits": rules.TOTAL_CREDITS,
        "registered_credits": reg_cr, "draft_credits": sum(c.credits for c in draft.values()),
        "gpa": round(p.gpa, 2), "standing": rules.standing(p.gpa), "financial_clearance": p.financial_clearance,
        "unpaid_arrears": unpaid, "limits": rules.load_limits(p.gpa, p.completed_credits), "email": p.email, "phone": p.phone,
        "remaining_credits": max(0, rules.TOTAL_CREDITS - p.completed_credits),
    }


def registration_report(db: Session, user: User, codes: list[str]) -> dict:
    """Validate a course selection (the cart + courses already registered) against every FCI rule."""
    p = user.profile
    level = rules.level_for(p.completed_credits)
    held = {**codes_by_status(db, user.id, "REGISTERED"), **codes_by_status(db, user.id, "PENDING")}
    wanted = list(dict.fromkeys(codes))
    found = {c.code: c for c in db.scalars(select(Course).where(Course.code.in_(wanted), Course.active))} if wanted else {}
    errors = [{"code": c, "rule": "UNKNOWN_COURSE"} for c in wanted if c not in found]
    allc = {**held, **found}
    r = rules.validate_selection(dept=p.department, level=level, gpa=p.gpa, completed=p.completed_credits,
                                 passed=passed_codes(db, user.id), courses=[course_dict(c) for c in allc.values()])
    errors += [e for e in r["errors"] if e["code"] in found]
    errors += rules.check_load(r["credits"], r["limits"])
    if not p.financial_clearance:
        errors.append({"rule": "FINANCIAL_HOLD"})
    return {"credits": r["credits"], "new_credits": sum(c.credits for c in found.values()), "limits": r["limits"],
            "errors": errors, "ok": not errors and bool(found or held)}


# ---------------------------------------------------------------- numbering, events, notifications
def next_number(db: Session, prefix: str) -> str:
    n = (db.scalar(select(func.count(Request.id)).where(Request.number.like(f"{prefix}-%"))) or 0) + 1
    return f"{prefix}-{utcnow():%y%m}-{n:04d}"


def event(db: Session, req: Request, to: str, actor: str = "", note: str = "") -> None:
    req.status = to
    req.updated_at = utcnow()
    db.add(RequestEvent(request_id=req.id, to_status=to, actor=actor, note=note))


def notify(db: Session, user_id: int, req: Request | None, kind: str, title: str, title_ar: str, body: str = "", body_ar: str = "",
           meta: dict | None = None, channels=("IN_APP",)) -> None:
    for ch in channels:
        db.add(Notification(user_id=user_id, request_id=req.id if req else None, channel=ch, kind=kind, title=title, title_ar=title_ar,
                            body=body, body_ar=body_ar, meta=json.dumps(meta or {}), read=ch != "IN_APP"))


def req_json(db: Session, r: Request, detail: bool = False) -> dict:
    svc = db.scalar(select(ServiceType).where(ServiceType.code == r.service_code))
    out = {"id": r.id, "number": r.number, "service_code": r.service_code, "category": r.category, "status": r.status,
           "service": svc.name if svc else r.service_code, "service_ar": svc.name_ar if svc else "",
           "department": r.department, "level": r.level, "fee": r.fee, "payload": jl(r.payload), "response": r.response,
           "window": r.window.name if r.window else None, "window_ar": r.window.name_ar if r.window else None,
           "pickup_code": r.pickup_code if r.status in (RS.READY, RS.COMPLETED) else "",
           "required_id": r.required_id, "required_id_ar": REQUIRED_ID.get(r.category, ("", ""))[1],
           "requires_pickup": svc.requires_pickup if svc else True,
           "created_at": r.created_at.isoformat(), "updated_at": r.updated_at.isoformat(),
           "ready_at": r.ready_at.isoformat() if r.ready_at else None, "done_at": r.done_at.isoformat() if r.done_at else None,
           "sla_due": r.sla_due.isoformat() if r.sla_due else None,
           "overdue": bool(r.sla_due and r.status in RS.OPEN and r.status != RS.READY and r.sla_due < utcnow())}
    if detail:
        inv = db.scalar(select(Invoice).where(Invoice.request_id == r.id))
        out["invoice"] = inv_json(inv) if inv else None
        out["events"] = [{"to": e.to_status, "at": e.at.isoformat(), "actor": e.actor, "note": e.note}
                         for e in db.scalars(select(RequestEvent).where(RequestEvent.request_id == r.id).order_by(RequestEvent.id))]
    return out


def inv_json(i: Invoice) -> dict:
    return {"id": i.id, "number": i.number, "kind": i.kind, "request_id": i.request_id, "lines": jl(i.lines, []), "total": i.total,
            "status": i.status, "method": i.method, "reference": i.reference, "created_at": i.created_at.isoformat(),
            "paid_at": i.paid_at.isoformat() if i.paid_at else None}


# ---------------------------------------------------------------- creating requests
def create_request(db: Session, user: User, service_code: str, payload: dict, *, lines: list[dict] | None = None) -> Request:
    svc = db.scalar(select(ServiceType).where(ServiceType.code == service_code, ServiceType.active))
    if not svc:
        raise HTTPException(404, "Service not available")
    p = user.profile
    if svc.category in GATED and not p.financial_clearance:
        raise HTTPException(409, "Outstanding balance: pay your arrears to unlock this service")
    lines = lines if lines is not None else ([{"label": svc.name, "label_ar": svc.name_ar, "amount": svc.fee}] if svc.fee > 0 else [])
    total = round(sum(l["amount"] for l in lines), 2)
    now = utcnow()
    req = Request(number=next_number(db, svc.prefix), user_id=user.id, service_code=svc.code, category=svc.category,
                  status=RS.PENDING_PAYMENT if total > 0 else RS.SUBMITTED, department=p.department,
                  level=rules.level_for(p.completed_credits), payload=json.dumps(payload, ensure_ascii=False), fee=total,
                  required_id=REQUIRED_ID.get(svc.category, ("", ""))[0], created_at=now, updated_at=now,
                  sla_due=now + timedelta(hours=svc.sla_hours))
    db.add(req)
    db.flush()
    db.add(RequestEvent(request_id=req.id, to_status=req.status, actor=user.username, note="Created"))
    if total > 0:
        db.add(Invoice(number=f"INV-{now:%y%m}-{req.id:05d}", user_id=user.id, request_id=req.id,
                       kind="REGISTRATION" if svc.category == "REGISTRATION" else "SERVICE", lines=json.dumps(lines, ensure_ascii=False), total=total))
        notify(db, user.id, req, "PAYMENT", f"Payment required for {req.number}", f"مطلوب سداد الرسوم للطلب {req.number}",
               f"Pay {total:.2f} EGP to submit your request.", f"سدد {total:.2f} جنيه لتقديم طلبك.")
    audit(db, user, "request.create", req.number, svc.code)
    return req


def fee_rates(db: Session) -> tuple[float, float]:
    return float(setting(db, "credit_hour_rate", "350")), float(setting(db, "admin_fee", "150"))


def registration_invoice_lines(db: Session, credits: int) -> list[dict]:
    rate, admin = fee_rates(db)
    return [{"label": f"Tuition: {credits} credit hours × {rate:g} EGP", "label_ar": f"المصروفات: {credits} ساعة معتمدة × {rate:g} جنيه", "amount": round(credits * rate, 2)},
            {"label": "Administrative & service fees", "label_ar": "مصروفات إدارية وخدمات", "amount": admin}]


# ---------------------------------------------------------------- payment
def pay_invoice(db: Session, user: User, inv: Invoice, method: str, reference: str) -> Invoice:
    if inv.status != "UNPAID":
        raise HTTPException(409, "Invoice is not payable")
    inv.status, inv.method, inv.reference, inv.paid_at = "PAID", method, reference, utcnow()
    unlocked = []
    if inv.kind == "ARREARS":
        left = db.scalar(select(func.count(Invoice.id)).where(Invoice.user_id == user.id, Invoice.kind == "ARREARS", Invoice.status == "UNPAID", Invoice.id != inv.id)) or 0
        if left == 0:
            user.profile.financial_clearance = True
            unlocked = ["registration", "documents"]
            notify(db, user.id, None, "PAYMENT", "Financial clearance restored — registration and documents are unlocked",
                   "تم رفع الإيقاف المالي — تم فتح التسجيل وطلب الإفادات")
    req = db.get(Request, inv.request_id) if inv.request_id else None
    if req and req.status == RS.PENDING_PAYMENT:
        event(db, req, RS.SUBMITTED, user.username, f"Paid ({method})")
        notify(db, user.id, req, "STATUS", f"{req.number} submitted for review", f"تم تقديم الطلب {req.number} للمراجعة")
        hub.request_changed(user.id, req.id)
    notify(db, user.id, req, "PAYMENT", f"Payment received for {inv.number}", f"تم استلام السداد للفاتورة {inv.number}",
           f"{inv.total:.2f} EGP via {method}. Reference {reference}.", f"{inv.total:.2f} جنيه عبر {method}. المرجع {reference}.")
    audit(db, user, "payment", inv.number, f"{method} {inv.total}")
    hub.notify(f"student:{user.id}", "payment")
    return inv


# ---------------------------------------------------------------- staff transitions
def _apply_approval(db: Session, req: Request) -> None:
    """Affairs approval: turn the submitted enrollment changes into real registrations."""
    pl = jl(req.payload)
    if req.category == "REGISTRATION":
        rep = registration_report(db, db.get(User, req.user_id), [])
        if rep["errors"]:
            raise HTTPException(422, "Registration no longer valid: " + ", ".join(x["rule"] for x in rep["errors"]))
        for e in db.scalars(select(Enrollment).where(Enrollment.request_id == req.id, Enrollment.status == "PENDING")):
            e.status = "REGISTERED"
    elif req.category == "ADD_DROP":
        c = db.scalar(select(Course).where(Course.code == pl.get("code")))
        user = db.get(User, req.user_id)
        e = db.scalar(select(Enrollment).where(Enrollment.user_id == req.user_id, Enrollment.course_id == c.id)) if c else None
        if pl.get("action") == "DROP" and e:
            e.status = "DROPPED"
        elif pl.get("action") == "ADD" and c:
            rep = registration_report(db, user, [c.code])
            if rep["errors"]:
                raise HTTPException(422, "Add request no longer valid: " + ", ".join(x["rule"] for x in rep["errors"]))
            if e:
                e.status = "REGISTERED"
            else:
                db.add(Enrollment(user_id=req.user_id, course_id=c.id, status="REGISTERED", request_id=req.id))


def _revert_enrollments(db: Session, req: Request) -> None:
    if req.category == "REGISTRATION":
        for e in db.scalars(select(Enrollment).where(Enrollment.request_id == req.id, Enrollment.status == "PENDING")):
            e.status = "DRAFT"


def _check_open(req: Request, *allowed: str) -> None:
    if req.status not in allowed:
        raise HTTPException(409, f"Not allowed from status {req.status}")


def start(db: Session, req: Request, staff: User) -> None:
    _check_open(req, RS.SUBMITTED)
    req.assigned_to = staff.id
    event(db, req, RS.PROCESSING, staff.username)
    notify(db, req.user_id, req, "STATUS", f"{req.number} is being processed", f"الطلب {req.number} قيد المعالجة")
    audit(db, staff, "request.start", req.number)


def mark_ready(db: Session, req: Request, staff: User, window_id: int | None) -> Request:
    _check_open(req, RS.SUBMITTED, RS.PROCESSING)
    svc = db.scalar(select(ServiceType).where(ServiceType.code == req.service_code))
    if svc and not svc.requires_pickup:
        raise HTTPException(409, "This request has no physical pickup: resolve it with a response instead")
    pl = jl(req.payload)
    if req.category == "FILE" and any(v not in ("RECEIVED", "NA") for v in pl.get("checklist", {}).values()):
        raise HTTPException(409, "File checklist is incomplete: every document must be marked RECEIVED")
    if req.category == "WITHDRAWAL":
        cl = pl.get("clearance", {})
        if not all(cl.get(k) for k in ("library", "lab")) or not db.get(StudentProfile, req.user_id).financial_clearance:
            raise HTTPException(409, "Library, lab and financial clearance are all required")
    wid = window_id or (staff.window_id)
    win = db.get(Window, wid) if wid else db.scalar(select(Window).where(Window.status != "OFFLINE").order_by(Window.id))
    if not win:
        raise HTTPException(422, "Choose a pickup window")
    _apply_approval(db, req)
    req.window_id, req.assigned_to = win.id, staff.id
    req.pickup_code = "".join(random.choices(string.ascii_uppercase.replace("O", "").replace("I", "") + "23456789", k=6))
    req.ready_at = utcnow()
    event(db, req, RS.READY, staff.username, f"Window {win.name}")
    meta = {"request_number": req.number, "window": win.name, "window_ar": win.name_ar, "pickup_code": req.pickup_code,
            "required_id": req.required_id, "required_id_ar": REQUIRED_ID.get(req.category, ("", ""))[1]}
    body = f"{req.number} · {win.name} · Pickup code {req.pickup_code} · Bring: {req.required_id}"
    body_ar = f"{req.number} · {win.name_ar} · كود الاستلام {req.pickup_code} · أحضر: {meta['required_id_ar']}"
    notify(db, req.user_id, req, "READY", READY_TITLE, READY_TITLE_AR, body, body_ar, meta, channels=("IN_APP", "SMS", "EMAIL"))
    audit(db, staff, "request.ready", req.number, f"window={win.name}")
    return req


def confirm_pickup(db: Session, req: Request, staff: User, code: str) -> None:
    _check_open(req, RS.READY)
    if code.strip().upper() != req.pickup_code:
        raise HTTPException(422, "Pickup code does not match")
    req.done_at = utcnow()
    event(db, req, RS.COMPLETED, staff.username, "Picked up by student")
    notify(db, req.user_id, req, "STATUS", f"{req.number} collected — thank you", f"تم استلام الطلب {req.number} — شكرًا لك")
    audit(db, staff, "request.pickup", req.number)


def needs_action(db: Session, req: Request, staff: User, note: str, reject: bool = False) -> None:
    _check_open(req, RS.SUBMITTED, RS.PROCESSING, RS.READY) if not reject else _check_open(req, RS.SUBMITTED, RS.PROCESSING, RS.NEEDS_ACTION)
    if len(note.strip()) < 3:
        raise HTTPException(422, "A reason is required")
    req.response = note.strip()
    _revert_enrollments(db, req)
    if reject:
        req.done_at = utcnow()
    event(db, req, RS.REJECTED if reject else RS.NEEDS_ACTION, staff.username, note)
    notify(db, req.user_id, req, "STATUS", f"{req.number} {'rejected' if reject else 'needs your action'}",
           f"الطلب {req.number} {'مرفوض' if reject else 'يحتاج إجراءً منك'}", note, note)
    audit(db, staff, "request.reject" if reject else "request.needs_action", req.number, note)


def respond(db: Session, req: Request, staff: User, text: str) -> None:
    _check_open(req, RS.SUBMITTED, RS.PROCESSING)
    if req.category != "COMPLAINT":
        raise HTTPException(409, "Only complaints are resolved with a written response")
    if len(text.strip()) < 3:
        raise HTTPException(422, "A response is required")
    req.response, req.done_at, req.assigned_to = text.strip(), utcnow(), staff.id
    event(db, req, RS.COMPLETED, staff.username, "Complaint answered")
    notify(db, req.user_id, req, "STATUS", f"Complaint {req.number} answered", f"تم الرد على الشكوى {req.number}", text, text, channels=("IN_APP", "EMAIL"))
    audit(db, staff, "complaint.respond", req.number)


def student_resubmit(db: Session, req: Request, user: User, note: str) -> None:
    _check_open(req, RS.NEEDS_ACTION)
    pl = jl(req.payload)
    pl["student_note"] = note
    req.payload = json.dumps(pl, ensure_ascii=False)
    event(db, req, RS.SUBMITTED, user.username, note or "Resubmitted")


def student_cancel(db: Session, req: Request, user: User) -> None:
    _check_open(req, RS.PENDING_PAYMENT, RS.SUBMITTED, RS.NEEDS_ACTION)
    _revert_enrollments(db, req)
    inv = db.scalar(select(Invoice).where(Invoice.request_id == req.id, Invoice.status == "UNPAID"))
    if inv:
        inv.status = "VOID"
    req.done_at = utcnow()
    event(db, req, RS.CANCELLED, user.username, "Cancelled by student")


# ---------------------------------------------------------------- display + analytics
def display_feed(db: Session) -> dict:
    ready = db.scalars(select(Request).where(Request.status == RS.READY).order_by(Request.ready_at.desc()).limit(12)).all()
    svc = {s.code: s for s in db.scalars(select(ServiceType))}
    last = db.scalar(select(RequestEvent).where(RequestEvent.to_status == RS.READY).order_by(RequestEvent.id.desc()))
    recent = db.scalars(select(Request).where(Request.status == RS.COMPLETED, Request.ready_at.is_not(None)).order_by(Request.done_at.desc()).limit(8)).all()
    def row(r: Request) -> dict:
        s = svc.get(r.service_code)
        return {"number": r.number, "student": rules.mask_id(r.student.username), "service": s.name if s else r.service_code,
                "service_ar": s.name_ar if s else "", "window": r.window.name if r.window else "", "window_ar": r.window.name_ar if r.window else ""}
    ann = None
    if last and (utcnow() - last.at).total_seconds() < 600:
        r = db.get(Request, last.request_id)
        if r and r.status == RS.READY:
            ann = {**row(r), "event_id": last.id}
    return {"title": "FCI Student Affairs", "refresh_s": 5, "ready": [row(r) for r in ready], "announce": ann,
            "recent": [r.number for r in recent],
            "windows": [{"name": w.name, "name_ar": w.name_ar, "status": w.status} for w in db.scalars(select(Window).order_by(Window.id))]}
