"""Student portal API (role STUDENT)."""
import json
import random
import re

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import rules, services as svc
from .db import get_db
from .models import Course, Enrollment, Invoice, Notification, Request, Role, RS, ServiceType, User, utcnow
from .realtime import hub
from .security import require_role

router = APIRouter(prefix="/api/student")
me = require_role(Role.STUDENT)
COMPLAINT_CATS = ("REGISTRATION", "GRADES", "EXAM_SCHEDULE", "TUITION", "ADMIN")
FILE_ITEMS = ("national_id", "hs_certificate", "birth_certificate", "nomination_card", "military_status")


def _own(db: Session, rid: int, u: User) -> Request:
    r = db.get(Request, rid)
    if not r or r.user_id != u.id:
        raise HTTPException(404, "Request not found")
    return r


def _done(db: Session, r: Request, u: User):
    db.commit()
    hub.request_changed(u.id, r.id)
    return svc.req_json(db, r, True)


@router.get("/summary")
def summary(u: User = Depends(me), db: Session = Depends(get_db)):
    s = svc.student_summary(db, u)
    ready = db.scalars(select(Request).where(Request.user_id == u.id, Request.status == RS.READY).order_by(Request.ready_at.desc())).all()
    openc = db.scalar(select(func.count(Request.id)).where(Request.user_id == u.id, Request.status.in_(RS.OPEN))) or 0
    unpaid = db.scalar(select(func.coalesce(func.sum(Invoice.total), 0)).where(Invoice.user_id == u.id, Invoice.status == "UNPAID")) or 0
    return {**s, "ready": [svc.req_json(db, r) for r in ready], "open_requests": openc, "unpaid_total": unpaid,
            "add_drop_open": svc.setting(db, "add_drop_open", "1") == "1"}


@router.get("/services")
def services(db: Session = Depends(get_db), u: User = Depends(me)):
    return [{"code": s.code, "category": s.category, "name": s.name, "name_ar": s.name_ar, "fee": s.fee, "requires_pickup": s.requires_pickup, "sla_hours": s.sla_hours}
            for s in db.scalars(select(ServiceType).where(ServiceType.active).order_by(ServiceType.id))]


# ------------------------------------------------------------------ catalog + registration
@router.get("/courses")
def courses(dept: str = "", level: int = 0, q: str = "", u: User = Depends(me), db: Session = Depends(get_db)):
    p = u.profile
    lv = rules.level_for(p.completed_credits)
    st = {e.course_id: e.status for e in db.scalars(select(Enrollment).where(Enrollment.user_id == u.id))}
    passed = svc.passed_codes(db, u.id)
    query = select(Course).where(Course.active).order_by(Course.level, Course.department, Course.code)
    if dept:
        query = query.where(Course.department == dept)
    if level:
        query = query.where(Course.level == level)
    out = []
    for c in db.scalars(query):
        if q and q.lower() not in (c.code + c.name + c.name_ar).lower():
            continue
        d = svc.course_dict(c)
        d["status"] = st.get(c.id, "AVAILABLE")
        reasons = []
        if d["status"] in ("AVAILABLE", "DROPPED", "DRAFT"):
            if c.department not in ("GEN", p.department):
                reasons.append({"rule": "DEPARTMENT", "dept": c.department})
            if c.level > lv:
                reasons.append({"rule": "LEVEL", "level": c.level})
            miss = [x for x in c.prereq_list() if x not in passed]
            if miss:
                reasons.append({"rule": "PREREQUISITE", "missing": miss})
        d["blocked"] = reasons
        out.append(d)
    return out


@router.get("/registration")
def registration(u: User = Depends(me), db: Session = Depends(get_db)):
    draft = list(svc.codes_by_status(db, u.id, "DRAFT"))
    reg = [svc.course_dict(c) for c in svc.codes_by_status(db, u.id, "REGISTERED").values()]
    pend = [svc.course_dict(c) for c in svc.codes_by_status(db, u.id, "PENDING").values()]
    openreq = db.scalar(select(Request).where(Request.user_id == u.id, Request.category == "REGISTRATION", Request.status.in_(RS.OPEN)))
    return {"draft": draft, "registered": reg, "pending": pend, "report": svc.registration_report(db, u, draft),
            "open_request": svc.req_json(db, openreq) if openreq else None,
            "rates": dict(zip(("credit_hour_rate", "admin_fee"), svc.fee_rates(db)))}


class Draft(BaseModel):
    codes: list[str] = Field(max_length=12)


@router.put("/registration/draft")
def save_draft(body: Draft, u: User = Depends(me), db: Session = Depends(get_db)):
    if svc.codes_by_status(db, u.id, "REGISTERED") or svc.codes_by_status(db, u.id, "PENDING"):
        raise HTTPException(409, "You already have a semester registration. Use Add / Drop to change it.")
    codes = list(dict.fromkeys(body.codes))
    found = {c.code: c for c in db.scalars(select(Course).where(Course.code.in_(codes), Course.active))} if codes else {}
    for e in db.scalars(select(Enrollment).where(Enrollment.user_id == u.id, Enrollment.status == "DRAFT")):
        db.delete(e)
    db.flush()
    passed = svc.passed_codes(db, u.id)
    for c in found.values():
        if c.code not in passed and not db.scalar(select(Enrollment.id).where(Enrollment.user_id == u.id, Enrollment.course_id == c.id)):
            db.add(Enrollment(user_id=u.id, course_id=c.id, status="DRAFT"))
    db.commit()
    return svc.registration_report(db, u, [c for c in codes if c not in passed])


@router.post("/registration/submit")
def submit_registration(u: User = Depends(me), db: Session = Depends(get_db)):
    if db.scalar(select(Request.id).where(Request.user_id == u.id, Request.category == "REGISTRATION", Request.status.in_(RS.OPEN))):
        raise HTTPException(409, "You already have an open registration request")
    draft = svc.codes_by_status(db, u.id, "DRAFT")
    if not draft:
        raise HTTPException(422, "Select at least one course")
    rep = svc.registration_report(db, u, list(draft))
    if rep["errors"]:
        raise HTTPException(422, "Registration rules not satisfied: " + ", ".join(sorted({e["rule"] for e in rep["errors"]})))
    credits = sum(c.credits for c in draft.values())
    r = svc.create_request(db, u, "REGISTRATION", {"courses": sorted(draft), "credits": credits}, lines=svc.registration_invoice_lines(db, credits))
    for e in db.scalars(select(Enrollment).where(Enrollment.user_id == u.id, Enrollment.status == "DRAFT")):
        e.status, e.request_id = "PENDING", r.id
    return _done(db, r, u)


class AddDrop(BaseModel):
    action: str
    code: str
    reason: str = ""


@router.post("/requests/add-drop")
def add_drop(body: AddDrop, u: User = Depends(me), db: Session = Depends(get_db)):
    if svc.setting(db, "add_drop_open", "1") != "1":
        raise HTTPException(409, "The Add / Drop window is closed")
    if body.action not in ("ADD", "DROP"):
        raise HTTPException(422, "Invalid action")
    course = db.scalar(select(Course).where(Course.code == body.code, Course.active))
    if not course:
        raise HTTPException(404, "Course not found")
    for r in db.scalars(select(Request).where(Request.user_id == u.id, Request.category == "ADD_DROP", Request.status.in_(RS.OPEN))):
        if svc.jl(r.payload).get("code") == course.code:
            raise HTTPException(409, "There is already an open request for this course")
    reg = svc.codes_by_status(db, u.id, "REGISTERED")
    if body.action == "DROP":
        if course.code not in reg:
            raise HTTPException(409, "You are not registered in this course")
        left = sum(c.credits for c in reg.values()) - course.credits
        lim = rules.load_limits(u.profile.gpa, u.profile.completed_credits)
        if left < lim["min"]:
            raise HTTPException(422, f"Dropping would leave {left} credits, below the minimum load of {lim['min']}")
    else:
        if not reg:
            raise HTTPException(409, "Register your semester courses first")
        rep = svc.registration_report(db, u, [course.code])
        if rep["errors"]:
            raise HTTPException(422, "Cannot add: " + ", ".join(sorted({e["rule"] for e in rep["errors"]})))
    r = svc.create_request(db, u, "ADD_DROP", {"action": body.action, "code": course.code, "name": course.name, "name_ar": course.name_ar, "credits": course.credits, "reason": body.reason})
    return _done(db, r, u)


class FileSub(BaseModel):
    checklist: dict[str, str]
    notes: str = ""


@router.post("/requests/file-submission")
def file_submission(body: FileSub, u: User = Depends(me), db: Session = Depends(get_db)):
    if db.scalar(select(Request.id).where(Request.user_id == u.id, Request.category == "FILE", Request.status.in_(RS.OPEN))):
        raise HTTPException(409, "You already have an open file submission")
    cl = {k: ("SUBMITTED" if body.checklist.get(k) in ("SUBMITTED", "RECEIVED") else "NA" if body.checklist.get(k) == "NA" and k == "military_status" else "MISSING") for k in FILE_ITEMS}
    if any(cl[k] != "SUBMITTED" for k in ("national_id", "hs_certificate", "birth_certificate")):
        raise HTTPException(422, "National ID, high-school certificate and birth certificate are mandatory")
    return _done(db, svc.create_request(db, u, "FILE_SUBMISSION", {"checklist": cl, "notes": body.notes[:500]}), u)


class Withdraw(BaseModel):
    kind: str = "WITHDRAW"
    target: str = ""
    reason: str = Field(min_length=5, max_length=500)


@router.post("/requests/withdrawal")
def withdrawal(body: Withdraw, u: User = Depends(me), db: Session = Depends(get_db)):
    if body.kind not in ("WITHDRAW", "TRANSFER") or (body.kind == "TRANSFER" and len(body.target.strip()) < 2):
        raise HTTPException(422, "Choose withdraw or transfer and name the target institution")
    if db.scalar(select(Request.id).where(Request.user_id == u.id, Request.category == "WITHDRAWAL", Request.status.in_(RS.OPEN))):
        raise HTTPException(409, "You already have an open withdrawal request")
    r = svc.create_request(db, u, "FILE_WITHDRAWAL", {"kind": body.kind, "target": body.target, "reason": body.reason, "clearance": {"library": False, "lab": False}})
    return _done(db, r, u)


class Complaint(BaseModel):
    category: str
    subject: str = Field(min_length=3, max_length=120)
    description: str = Field(min_length=10, max_length=2000)
    attachment_name: str = ""


@router.post("/requests/complaint")
def complaint(body: Complaint, u: User = Depends(me), db: Session = Depends(get_db)):
    if body.category not in COMPLAINT_CATS:
        raise HTTPException(422, "Invalid category")
    return _done(db, svc.create_request(db, u, "COMPLAINT", body.model_dump()), u)


class DocReq(BaseModel):
    service_code: str
    target_entity: str = Field(min_length=2, max_length=120)
    language: str = "AR"


@router.post("/requests/document")
def document(body: DocReq, u: User = Depends(me), db: Session = Depends(get_db)):
    s = db.scalar(select(ServiceType).where(ServiceType.code == body.service_code, ServiceType.category == "DOCUMENT"))
    if not s or body.language not in ("AR", "EN"):
        raise HTTPException(422, "Invalid document type or language")
    p = u.profile
    if s.code == "GRAD_CLEARANCE" and p.completed_credits < rules.TOTAL_CREDITS:
        raise HTTPException(422, f"Graduation clearance requires {rules.TOTAL_CREDITS} completed credits (you have {p.completed_credits})")
    if s.code == "DEPT_AFFILIATION" and p.department not in rules.DEPARTMENTS:
        raise HTTPException(422, "Department affiliation is available after you join CS, SE, IT or IS")
    return _done(db, svc.create_request(db, u, s.code, {"target_entity": body.target_entity.strip(), "language": body.language, "department": p.department}), u)


# ------------------------------------------------------------------ requests, invoices, notifications
@router.get("/requests")
def my_requests(status: str = "", category: str = "", u: User = Depends(me), db: Session = Depends(get_db)):
    q = select(Request).where(Request.user_id == u.id).order_by(Request.id.desc())
    if status:
        q = q.where(Request.status == status)
    if category:
        q = q.where(Request.category == category)
    return [svc.req_json(db, r) for r in db.scalars(q.limit(200))]


@router.get("/requests/{rid}")
def request_detail(rid: int, u: User = Depends(me), db: Session = Depends(get_db)):
    return svc.req_json(db, _own(db, rid, u), True)


class Note(BaseModel):
    note: str = ""


@router.post("/requests/{rid}/cancel")
def cancel(rid: int, u: User = Depends(me), db: Session = Depends(get_db)):
    r = _own(db, rid, u)
    svc.student_cancel(db, r, u)
    return _done(db, r, u)


@router.post("/requests/{rid}/resubmit")
def resubmit(rid: int, body: Note, u: User = Depends(me), db: Session = Depends(get_db)):
    r = _own(db, rid, u)
    svc.student_resubmit(db, r, u, body.note.strip()[:500])
    return _done(db, r, u)


@router.get("/invoices")
def invoices(u: User = Depends(me), db: Session = Depends(get_db)):
    return [svc.inv_json(i) for i in db.scalars(select(Invoice).where(Invoice.user_id == u.id, Invoice.status != "VOID").order_by(Invoice.id.desc()))]


class Pay(BaseModel):
    method: str
    card_number: str = ""


@router.post("/invoices/{iid}/pay")
def pay(iid: int, body: Pay, u: User = Depends(me), db: Session = Depends(get_db)):
    inv = db.get(Invoice, iid)
    if not inv or inv.user_id != u.id:
        raise HTTPException(404, "Invoice not found")
    if body.method not in ("CARD", "FAWRY", "EPAY"):
        raise HTTPException(422, "Unsupported payment method")
    if body.method == "CARD":
        digits = re.sub(r"\D", "", body.card_number)
        if not 13 <= len(digits) <= 19:
            raise HTTPException(422, "Enter a valid card number")
        if digits.endswith("0002"):
            raise HTTPException(402, "Card declined by the issuer (simulation)")
        ref = f"CARD-{digits[-4:]}-{random.randint(100000, 999999)}"
    else:
        ref = ("FWR-" if body.method == "FAWRY" else "EPAY-") + str(random.randint(1000000, 9999999))
    svc.pay_invoice(db, u, inv, body.method, ref)
    db.commit()
    hub.notify("affairs", "payment")
    return {"invoice": svc.inv_json(inv), "receipt": {"receipt_no": "RCP-" + inv.number[4:], "paid_at": inv.paid_at.isoformat(), "student": u.full_name, "student_ar": u.full_name_ar, "student_id": u.username}}


@router.get("/notifications")
def notifications(channel: str = "IN_APP", u: User = Depends(me), db: Session = Depends(get_db)):
    q = select(Notification).where(Notification.user_id == u.id).order_by(Notification.id.desc()).limit(60)
    if channel != "ALL":
        q = q.where(Notification.channel == channel)
    items = [{"id": n.id, "request_id": n.request_id, "channel": n.channel, "kind": n.kind, "title": n.title, "title_ar": n.title_ar, "body": n.body, "body_ar": n.body_ar,
              "meta": svc.jl(n.meta), "read": n.read, "created_at": n.created_at.isoformat()} for n in db.scalars(q)]
    unread = db.scalar(select(func.count(Notification.id)).where(Notification.user_id == u.id, Notification.channel == "IN_APP", Notification.read.is_(False))) or 0
    return {"items": items, "unread": unread}


@router.post("/notifications/read")
def mark_read(u: User = Depends(me), db: Session = Depends(get_db)):
    for n in db.scalars(select(Notification).where(Notification.user_id == u.id, Notification.channel == "IN_APP", Notification.read.is_(False))):
        n.read = True
    db.commit()
    return {"ok": True}
