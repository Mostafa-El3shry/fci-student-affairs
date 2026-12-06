from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import get_db
from .models import Role, User, utcnow
from .security import LOCK_MINUTES, MAX_FAILS, current_user, make_token, verify_password
from .services import audit

router = APIRouter(prefix="/api/auth")
HOME = {Role.STUDENT: "/student", Role.OFFICER: "/officer", Role.MANAGER: "/manager", Role.ADMIN: "/admin"}


def user_json(u: User) -> dict:
    p = u.profile
    return {"id": u.id, "username": u.username, "full_name": u.full_name, "full_name_ar": u.full_name_ar, "employee_id": u.employee_id,
            "role": u.role, "home": HOME[u.role], "window": u.window.name if u.window else None, "window_id": u.window_id,
            "department": p.department if p else None}


class Login(BaseModel):
    username: str
    password: str


@router.post("/login")
def login(body: Login, db: Session = Depends(get_db)):
    u = db.scalar(select(User).where(User.username == body.username.strip()))
    if u and u.locked_until and u.locked_until > utcnow():
        raise HTTPException(423, "Account locked")
    if not u or not u.active or not verify_password(body.password, u.password_hash):
        if u:
            u.failed_logins += 1
            if u.failed_logins >= MAX_FAILS:
                u.locked_until, u.failed_logins = utcnow() + timedelta(minutes=LOCK_MINUTES), 0
                audit(db, u, "auth.locked")
            db.commit()
        raise HTTPException(401, "Invalid credentials")
    u.failed_logins, u.locked_until = 0, None
    audit(db, u, "auth.login")
    db.commit()
    return {"token": make_token(u), "user": user_json(u)}


@router.get("/me")
def me(u: User = Depends(current_user)):
    return user_json(u)
