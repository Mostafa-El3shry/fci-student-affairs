"""FCI Student Affairs data model (144-credit-hour system, 4 levels, departments CS/SE/IT/IS)."""
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Role:
    STUDENT = "STUDENT"
    OFFICER = "TELLER"      # Student Affairs Officer
    MANAGER = "MANAGER"     # Student Affairs Manager
    ADMIN = "ADMIN"


class RS:
    """Request statuses."""
    PENDING_PAYMENT = "PENDING_PAYMENT"
    SUBMITTED = "SUBMITTED"
    PROCESSING = "PROCESSING"
    READY = "READY"
    COMPLETED = "COMPLETED"
    NEEDS_ACTION = "NEEDS_ACTION"
    REJECTED = "REJECTED"
    CANCELLED = "CANCELLED"
    OPEN = (PENDING_PAYMENT, SUBMITTED, PROCESSING, READY, NEEDS_ACTION)


class Window(Base):
    """Student Affairs pickup window (شباك الشئون)."""
    __tablename__ = "windows"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(40), unique=True)
    name_ar: Mapped[str] = mapped_column(String(40), default="")
    status: Mapped[str] = mapped_column(String(12), default="ONLINE")  # ONLINE / BUSY / BREAK / OFFLINE


class User(Base):
    """Students (username = student ID) and staff share one table; role decides the portal."""
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(120))
    full_name_ar: Mapped[str] = mapped_column(String(120), default="")
    role: Mapped[str] = mapped_column(String(12))
    password_hash: Mapped[str] = mapped_column(String(200))
    employee_id: Mapped[str] = mapped_column(String(20), default="")
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    window_id: Mapped[int | None] = mapped_column(ForeignKey("windows.id"), nullable=True)
    failed_logins: Mapped[int] = mapped_column(Integer, default=0)
    locked_until: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    last_activity: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    window = relationship("Window")
    profile = relationship("StudentProfile", uselist=False, back_populates="user")


class StudentProfile(Base):
    __tablename__ = "student_profiles"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    department: Mapped[str] = mapped_column(String(8), default="General")  # General / CS / SE / IT / IS
    completed_credits: Mapped[int] = mapped_column(Integer, default=0)      # 0..144
    gpa: Mapped[float] = mapped_column(Float, default=0.0)                  # 0.00..4.00
    financial_clearance: Mapped[bool] = mapped_column(Boolean, default=True)
    email: Mapped[str] = mapped_column(String(120), default="")
    phone: Mapped[str] = mapped_column(String(30), default="")
    user = relationship("User", back_populates="profile")


class Course(Base):
    __tablename__ = "courses"
    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(12), unique=True)
    name: Mapped[str] = mapped_column(String(120))
    name_ar: Mapped[str] = mapped_column(String(120), default="")
    credits: Mapped[int] = mapped_column(Integer, default=3)
    level: Mapped[int] = mapped_column(Integer)                  # 1..4
    department: Mapped[str] = mapped_column(String(8))           # GEN / CS / SE / IT / IS
    elective: Mapped[bool] = mapped_column(Boolean, default=False)
    prerequisites: Mapped[str] = mapped_column(String(200), default="")  # comma-separated course codes
    active: Mapped[bool] = mapped_column(Boolean, default=True)

    def prereq_list(self) -> list[str]:
        return [c.strip() for c in self.prerequisites.split(",") if c.strip()]


class Enrollment(Base):
    """DRAFT (cart) -> PENDING (submitted) -> REGISTERED (approved) ; PASSED / DROPPED are history."""
    __tablename__ = "enrollments"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"))
    status: Mapped[str] = mapped_column(String(12))
    request_id: Mapped[int | None] = mapped_column(ForeignKey("requests.id"), nullable=True)
    course = relationship("Course")
    __table_args__ = (UniqueConstraint("user_id", "course_id"),)


class ServiceType(Base):
    __tablename__ = "service_types"
    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(24), unique=True)
    category: Mapped[str] = mapped_column(String(16))  # REGISTRATION / ADD_DROP / FILE / WITHDRAWAL / COMPLAINT / DOCUMENT
    prefix: Mapped[str] = mapped_column(String(3))
    name: Mapped[str] = mapped_column(String(80))
    name_ar: Mapped[str] = mapped_column(String(80), default="")
    fee: Mapped[float] = mapped_column(Float, default=0.0)
    requires_pickup: Mapped[bool] = mapped_column(Boolean, default=True)
    sla_hours: Mapped[int] = mapped_column(Integer, default=48)
    active: Mapped[bool] = mapped_column(Boolean, default=True)


class Setting(Base):
    __tablename__ = "settings"
    key: Mapped[str] = mapped_column(String(40), primary_key=True)
    value: Mapped[str] = mapped_column(String(200))


class Request(Base):
    __tablename__ = "requests"
    id: Mapped[int] = mapped_column(primary_key=True)
    number: Mapped[str] = mapped_column(String(24), unique=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    service_code: Mapped[str] = mapped_column(String(24))
    category: Mapped[str] = mapped_column(String(16))
    status: Mapped[str] = mapped_column(String(16), index=True)
    department: Mapped[str] = mapped_column(String(8), default="General")
    level: Mapped[int] = mapped_column(Integer, default=1)
    payload: Mapped[str] = mapped_column(Text, default="{}")      # JSON
    response: Mapped[str] = mapped_column(Text, default="")       # Affairs response / reason
    fee: Mapped[float] = mapped_column(Float, default=0.0)
    window_id: Mapped[int | None] = mapped_column(ForeignKey("windows.id"), nullable=True)
    pickup_code: Mapped[str] = mapped_column(String(8), default="")
    required_id: Mapped[str] = mapped_column(String(200), default="")
    assigned_to: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    ready_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    done_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    sla_due: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    window = relationship("Window")
    student = relationship("User", foreign_keys=[user_id])


class RequestEvent(Base):
    __tablename__ = "request_events"
    id: Mapped[int] = mapped_column(primary_key=True)
    request_id: Mapped[int] = mapped_column(ForeignKey("requests.id"), index=True)
    at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    to_status: Mapped[str] = mapped_column(String(16))
    actor: Mapped[str] = mapped_column(String(80), default="")
    note: Mapped[str] = mapped_column(Text, default="")


class Invoice(Base):
    __tablename__ = "invoices"
    id: Mapped[int] = mapped_column(primary_key=True)
    number: Mapped[str] = mapped_column(String(24), unique=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    request_id: Mapped[int | None] = mapped_column(ForeignKey("requests.id"), nullable=True)
    kind: Mapped[str] = mapped_column(String(12))            # REGISTRATION / SERVICE / ARREARS
    lines: Mapped[str] = mapped_column(Text, default="[]")   # JSON [{label,label_ar,amount}]
    total: Mapped[float] = mapped_column(Float, default=0.0)
    status: Mapped[str] = mapped_column(String(8), default="UNPAID")  # UNPAID / PAID / VOID
    method: Mapped[str] = mapped_column(String(10), default="")
    reference: Mapped[str] = mapped_column(String(40), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class Notification(Base):
    """channel IN_APP feeds the bell/banner; SMS and EMAIL rows are the delivery log (no outbound gateway in the demo)."""
    __tablename__ = "notifications"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    request_id: Mapped[int | None] = mapped_column(ForeignKey("requests.id"), nullable=True)
    channel: Mapped[str] = mapped_column(String(8), default="IN_APP")
    kind: Mapped[str] = mapped_column(String(16), default="INFO")  # READY / STATUS / PAYMENT / INFO
    title: Mapped[str] = mapped_column(String(160))
    title_ar: Mapped[str] = mapped_column(String(160), default="")
    body: Mapped[str] = mapped_column(Text, default="")
    body_ar: Mapped[str] = mapped_column(Text, default="")
    meta: Mapped[str] = mapped_column(Text, default="{}")
    read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)


class AuditLog(Base):
    __tablename__ = "audit_log"
    id: Mapped[int] = mapped_column(primary_key=True)
    at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)
    actor: Mapped[str] = mapped_column(String(60))
    role: Mapped[str] = mapped_column(String(12), default="")
    action: Mapped[str] = mapped_column(String(60))
    target: Mapped[str] = mapped_column(String(80), default="")
    detail: Mapped[str] = mapped_column(Text, default="")
