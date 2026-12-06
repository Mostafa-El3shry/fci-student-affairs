"""Admin: course catalog & prerequisites, fee rates, service catalog, staff, students, audit."""
import re

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import rules, services as svc
from .db import get_db
from .models import Course, Role, ServiceType, StudentProfile, User, Window
from .routes_manager import audit_rows
from .security import hash_password, require_role

router = APIRouter(prefix="/api/admin")
adm = require_role(Role.ADMIN)
DEPTS = ("GEN", *rules.DEPARTMENTS)


# ---------------------------------------------------------------- courses
class CourseIn(BaseModel):
    code: str = Field(pattern=r"^[A-Za-z]{2,4}\d{3}$")
    name: str = Field(min_length=2, max_length=120)
    name_ar: str = ""
    credits: int = Field(ge=1, le=6)
    level: int = Field(ge=1, le=4)
    department: str
    elective: bool = False
    prerequisites: list[str] = []
    active: bool = True


def _check_prereqs(db: Session, code: str, level: int, pre: list[str]) -> str:
    pre = list(dict.fromkeys(p.upper() for p in pre))
    if code in pre:
        raise HTTPException(422, "A course cannot be its own prerequisite")
    found = {c.code: c for c in db.scalars(select(Course).where(Course.code.in_(pre)))} if pre else {}
    for p in pre:
        if p not in found:
            raise HTTPException(422, f"Unknown prerequisite {p}")
    graph = {c.code: c.prereq_list() for c in db.scalars(select(Course))}
    graph[code] = pre
    seen, stack = set(), list(pre)
    while stack:  # cycle: can we reach `code` from its own prerequisites?
        n = stack.pop()
        if n == code:
            raise HTTPException(422, "Prerequisite cycle detected")
        if n not in seen:
            seen.add(n)
            stack.extend(graph.get(n, []))
    return ",".join(pre)


@router.get("/courses")
def courses(dept: str = "", level: int = 0, q: str = "", u: User = Depends(adm), db: Session = Depends(get_db)):
    query = select(Course).order_by(Course.department, Course.level, Course.code)
    if dept:
        query = query.where(Course.department == dept)
    if level:
        query = query.where(Course.level == level)
    rows = [svc.course_dict(c) for c in db.scalars(query) if not q or q.lower() in (c.code + c.name + c.name_ar).lower()]
    total = {d: db.scalar(select(func.coalesce(func.sum(Course.credits), 0)).where(Course.department == d, Course.active)) or 0 for d in DEPTS}
    return {"items": rows, "credit_totals": total, "required_total": rules.TOTAL_CREDITS}


@router.post("/courses")
def add_course(body: CourseIn, u: User = Depends(adm), db: Session = Depends(get_db)):
    if body.department not in DEPTS:
        raise HTTPException(422, "Invalid department")
    code = body.code.upper()
    if db.scalar(select(Course.id).where(Course.code == code)):
        raise HTTPException(409, "Course code already exists")
    c = Course(code=code, name=body.name, name_ar=body.name_ar, credits=body.credits, level=body.level, department=body.department, elective=body.elective,
               prerequisites=_check_prereqs(db, code, body.level, body.prerequisites), active=body.active)
    db.add(c)
    svc.audit(db, u, "course.create", code)
    db.commit()
    return svc.course_dict(c)


@router.patch("/courses/{cid}")
def edit_course(cid: int, body: CourseIn, u: User = Depends(adm), db: Session = Depends(get_db)):
    c = db.get(Course, cid)
    if not c or body.department not in DEPTS:
        raise HTTPException(404, "Course not found")
    c.name, c.name_ar, c.credits, c.level, c.department, c.elective, c.active = body.name, body.name_ar, body.credits, body.level, body.department, body.elective, body.active
    c.prerequisites = _check_prereqs(db, c.code, body.level, body.prerequisites)
    svc.audit(db, u, "course.update", c.code, f"prereq={c.prerequisites} active={c.active}")
    db.commit()
    return svc.course_dict(c)


# ---------------------------------------------------------------- fees + services
class Fees(BaseModel):
    credit_hour_rate: float = Field(gt=0, le=10000)
    admin_fee: float = Field(ge=0, le=10000)
    add_drop_open: bool


@router.get("/fees")
def fees(u: User = Depends(adm), db: Session = Depends(get_db)):
    r, a = svc.fee_rates(db)
    return {"credit_hour_rate": r, "admin_fee": a, "add_drop_open": svc.setting(db, "add_drop_open", "1") == "1"}


@router.put("/fees")
def set_fees(body: Fees, u: User = Depends(adm), db: Session = Depends(get_db)):
    svc.put_setting(db, "credit_hour_rate", str(body.credit_hour_rate))
    svc.put_setting(db, "admin_fee", str(body.admin_fee))
    svc.put_setting(db, "add_drop_open", "1" if body.add_drop_open else "0")
    svc.audit(db, u, "fees.update", "", f"rate={body.credit_hour_rate} admin={body.admin_fee} add_drop={body.add_drop_open}")
    db.commit()
    return {"ok": True}


class SvcIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    name_ar: str = ""
    fee: float = Field(ge=0, le=100000)
    sla_hours: int = Field(ge=1, le=720)
    active: bool = True


@router.get("/services")
def services(u: User = Depends(adm), db: Session = Depends(get_db)):
    return [{"id": s.id, "code": s.code, "category": s.category, "name": s.name, "name_ar": s.name_ar, "fee": s.fee, "requires_pickup": s.requires_pickup, "sla_hours": s.sla_hours, "active": s.active}
            for s in db.scalars(select(ServiceType).order_by(ServiceType.id))]


@router.patch("/services/{sid}")
def edit_service(sid: int, body: SvcIn, u: User = Depends(adm), db: Session = Depends(get_db)):
    s = db.get(ServiceType, sid)
    if not s:
        raise HTTPException(404, "Service not found")
    s.name, s.name_ar, s.fee, s.sla_hours, s.active = body.name, body.name_ar, body.fee, body.sla_hours, body.active
    svc.audit(db, u, "service.update", s.code, f"fee={s.fee} sla={s.sla_hours} active={s.active}")
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------- staff
class StaffIn(BaseModel):
    username: str = Field(pattern=r"^[a-z][a-z0-9._]{2,29}$")
    full_name: str = Field(min_length=2)
    full_name_ar: str = ""
    role: str
    employee_id: str = ""
    window_id: int | None = None
    password: str = Field(min_length=10)


def _pw_ok(pw: str) -> bool:
    return len(pw) >= 10 and pw.lower() != pw and pw.upper() != pw and any(c.isdigit() for c in pw) and not pw.isalnum()


def _staff_json(db: Session, s: User) -> dict:
    return {"id": s.id, "username": s.username, "full_name": s.full_name, "full_name_ar": s.full_name_ar, "role": s.role, "employee_id": s.employee_id,
            "window_id": s.window_id, "window": s.window.name if s.window else None, "active": s.active, "locked": bool(s.locked_until)}


@router.get("/staff")
def staff(u: User = Depends(adm), db: Session = Depends(get_db)):
    return {"items": [_staff_json(db, s) for s in db.scalars(select(User).where(User.role != Role.STUDENT).order_by(User.role, User.username))],
            "windows": [{"id": w.id, "name": w.name, "name_ar": w.name_ar} for w in db.scalars(select(Window))]}


@router.post("/staff")
def add_staff(body: StaffIn, u: User = Depends(adm), db: Session = Depends(get_db)):
    if body.role not in (Role.OFFICER, Role.MANAGER, Role.ADMIN):
        raise HTTPException(422, "Invalid role")
    if not _pw_ok(body.password):
        raise HTTPException(422, "Password needs 10+ characters, upper and lower case, a number and a symbol")
    if db.scalar(select(User.id).where(User.username == body.username)):
        raise HTTPException(409, "Username already exists")
    s = User(username=body.username, full_name=body.full_name, full_name_ar=body.full_name_ar, role=body.role, employee_id=body.employee_id,
             window_id=body.window_id if body.role == Role.OFFICER else None, password_hash=hash_password(body.password))
    db.add(s)
    svc.audit(db, u, "staff.create", body.username, body.role)
    db.commit()
    return _staff_json(db, s)


class StaffPatch(BaseModel):
    role: str | None = None
    window_id: int | None = None
    active: bool | None = None
    unlock: bool = False
    reason: str = Field(min_length=3)


@router.patch("/staff/{uid}")
def patch_staff(uid: int, body: StaffPatch, u: User = Depends(adm), db: Session = Depends(get_db)):
    s = db.get(User, uid)
    if not s or s.role == Role.STUDENT:
        raise HTTPException(404, "Staff member not found")
    if s.id == u.id and (body.active is False or (body.role and body.role != Role.ADMIN)):
        raise HTTPException(409, "You cannot deactivate or demote your own account")
    if body.role:
        if body.role not in (Role.OFFICER, Role.MANAGER, Role.ADMIN):
            raise HTTPException(422, "Invalid role")
        s.role = body.role
    if body.window_id is not None:
        s.window_id = body.window_id or None
    if body.active is not None:
        s.active = body.active
    if body.unlock:
        s.locked_until, s.failed_logins = None, 0
    svc.audit(db, u, "staff.update", s.username, body.reason)
    db.commit()
    return _staff_json(db, s)


# ---------------------------------------------------------------- students (records office)
@router.get("/students")
def students(dept: str = "", level: int = 0, search: str = "", page: int = 1, u: User = Depends(adm), db: Session = Depends(get_db)):
    q = select(User, StudentProfile).join(StudentProfile, StudentProfile.user_id == User.id).where(User.role == Role.STUDENT)
    if dept:
        q = q.where(StudentProfile.department == dept)
    if search:
        q = q.where((User.username.ilike(f"%{search}%")) | (User.full_name.ilike(f"%{search}%")) | (User.full_name_ar.ilike(f"%{search}%")))
    rows = [(a, b) for a, b in db.execute(q.order_by(User.username)) if not level or rules.level_for(b.completed_credits) == level]
    page = max(1, page)
    return {"items": [{"id": a.id, "student_id": a.username, "name": a.full_name, "name_ar": a.full_name_ar, "department": b.department, "level": rules.level_for(b.completed_credits),
                       "completed_credits": b.completed_credits, "gpa": b.gpa, "standing": rules.standing(b.gpa), "financial_clearance": b.financial_clearance}
                      for a, b in rows[(page - 1) * 12: page * 12]], "total": len(rows), "page": page, "page_size": 12}


class StudentPatch(BaseModel):
    department: str
    completed_credits: int = Field(ge=0, le=rules.TOTAL_CREDITS)
    gpa: float = Field(ge=0, le=4)
    financial_clearance: bool
    reason: str = Field(min_length=3)


@router.patch("/students/{uid}")
def patch_student(uid: int, body: StudentPatch, u: User = Depends(adm), db: Session = Depends(get_db)):
    p = db.get(StudentProfile, uid)
    if not p or body.department not in ("General", *rules.DEPARTMENTS):
        raise HTTPException(422, "Invalid student or department")
    if body.department == "General" and body.completed_credits >= 36:
        raise HTTPException(422, "Students must join CS, SE, IT or IS once they reach 36 credits (Level 2)")
    p.department, p.completed_credits, p.gpa, p.financial_clearance = body.department, body.completed_credits, round(body.gpa, 2), body.financial_clearance
    svc.audit(db, u, "student.update", db.get(User, uid).username, body.reason)
    db.commit()
    return {"ok": True}


@router.get("/audit")
def audit(actor: str = "", action: str = "", page: int = 1, u: User = Depends(adm), db: Session = Depends(get_db)):
    return audit_rows(db, actor, action, max(1, page))
