"""Demo data: 60-course sample catalog, windows, service catalog, staff, students and a spread of requests."""
import json
import random
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import rules, services as svc
from .models import (Course, Enrollment, Invoice, Request, RequestEvent, RS, ServiceType, StudentProfile, User, Window, utcnow)
from .security import hash_password

DEMO_PASSWORD = "Affairs@2026Demo"

GEN = [("MTH101", "Calculus I", "تفاضل وتكامل ١", ""), ("MTH102", "Calculus II", "تفاضل وتكامل ٢", "MTH101"),
       ("PHY101", "General Physics", "فيزياء عامة", ""), ("STA101", "Probability & Statistics", "الاحتمالات والإحصاء", ""),
       ("COM101", "Introduction to Computing", "مقدمة في الحاسبات", ""), ("COM102", "Programming Fundamentals", "أساسيات البرمجة", "COM101"),
       ("MTH103", "Discrete Mathematics", "الرياضيات المتقطعة", ""), ("ENG101", "English Language I", "اللغة الإنجليزية ١", ""),
       ("ENG102", "Technical Writing", "كتابة التقارير الفنية", "ENG101"), ("HUM101", "Human Rights & Ethics", "حقوق الإنسان وأخلاقيات المهنة", ""),
       ("MTH104", "Linear Algebra", "الجبر الخطي", ""), ("COM103", "Digital Logic Design", "تصميم المنطق الرقمي", "")]

# (code, name, name_ar, prereqs, elective)
DEPT = {
    "CS": [
        [("CS201", "Data Structures", "هياكل البيانات", "COM102"), ("CS202", "Object-Oriented Programming", "البرمجة الشيئية", "COM102"),
         ("CS203", "Computer Organization", "تنظيم الحاسب", "COM103"), ("CS204", "Algorithms Analysis", "تحليل الخوارزميات", "MTH103"),
         ("CS205", "Database Systems", "نظم قواعد البيانات", "COM102")],
        [("CS301", "Operating Systems", "نظم التشغيل", "CS201,CS203"), ("CS302", "Theory of Computation", "نظرية الحوسبة", "CS204"),
         ("CS303", "Artificial Intelligence", "الذكاء الاصطناعي", "CS201,STA101"), ("CS304", "Computer Networks", "شبكات الحاسب", "CS203"),
         ("CS305", "Computer Graphics", "الرسومات بالحاسب", "CS201")],
        [("CS401", "Machine Learning", "تعلم الآلة", "CS303"), ("CS402", "Compilers", "المترجمات", "CS302"),
         ("CS403", "Graduation Project I", "مشروع التخرج ١", "CS301"), ("CS404", "Computer Vision", "رؤية الحاسب", "CS303", True),
         ("CS405", "Natural Language Processing", "معالجة اللغات الطبيعية", "CS303", True)]],
    "SE": [
        [("SE201", "Software Engineering Fundamentals", "أساسيات هندسة البرمجيات", "COM102"), ("SE202", "Data Structures & Algorithms", "هياكل البيانات والخوارزميات", "COM102"),
         ("SE203", "Object-Oriented Analysis & Design", "تحليل وتصميم الأنظمة الشيئي", "COM102"), ("SE204", "Requirements Engineering", "هندسة المتطلبات", "COM101"),
         ("SE205", "Database Systems", "نظم قواعد البيانات", "COM102")],
        [("SE301", "Software Architecture", "معمارية البرمجيات", "SE201,SE203"), ("SE302", "Software Testing & QA", "اختبار البرمجيات وضمان الجودة", "SE201"),
         ("SE303", "Software Project Management", "إدارة المشروعات البرمجية", "SE201"), ("SE304", "Web Engineering", "هندسة الويب", "SE203"),
         ("SE305", "Human-Computer Interaction", "تفاعل الإنسان والحاسب", "SE204")],
        [("SE401", "DevOps & CI/CD", "التطوير والعمليات", "SE302"), ("SE402", "Software Maintenance & Evolution", "صيانة وتطوير البرمجيات", "SE301"),
         ("SE403", "Graduation Project I", "مشروع التخرج ١", "SE301,SE302"), ("SE404", "Software Security", "أمن البرمجيات", "SE304", True),
         ("SE405", "Mobile Application Development", "تطوير تطبيقات الموبايل", "SE304", True)]],
    "IT": [
        [("IT201", "Networking Fundamentals", "أساسيات الشبكات", "COM103"), ("IT202", "Database Systems", "نظم قواعد البيانات", "COM102"),
         ("IT203", "Operating Systems Administration", "إدارة نظم التشغيل", "COM101"), ("IT204", "Web Technologies", "تقنيات الويب", "COM102"),
         ("IT205", "Application Programming", "برمجة التطبيقات", "COM102")],
        [("IT301", "Network Administration", "إدارة الشبكات", "IT201"), ("IT302", "Information Security", "أمن المعلومات", "IT201"),
         ("IT303", "Cloud Computing", "الحوسبة السحابية", "IT203"), ("IT304", "Server Administration", "إدارة الخوادم", "IT203"),
         ("IT305", "Database Administration", "إدارة قواعد البيانات", "IT202")],
        [("IT401", "Network Security", "أمن الشبكات", "IT302"), ("IT402", "Internet of Things", "إنترنت الأشياء", "IT301"),
         ("IT403", "Graduation Project I", "مشروع التخرج ١", "IT301,IT302"), ("IT404", "Digital Forensics", "التحقيق الجنائي الرقمي", "IT302", True),
         ("IT405", "Wireless & Mobile Networks", "الشبكات اللاسلكية والمحمولة", "IT301", True)]],
    "IS": [
        [("IS201", "Systems Analysis & Design", "تحليل وتصميم النظم", "COM101"), ("IS202", "Database Management Systems", "إدارة قواعد البيانات", "COM102"),
         ("IS203", "Business Information Systems", "نظم معلومات الأعمال", "COM101"), ("IS204", "Accounting for Information Systems", "المحاسبة لنظم المعلومات", ""),
         ("IS205", "Principles of Management", "مبادئ الإدارة", "")],
        [("IS301", "Data Warehousing & BI", "مخازن البيانات وذكاء الأعمال", "IS202"), ("IS302", "Enterprise Systems (ERP)", "نظم تخطيط موارد المؤسسات", "IS203"),
         ("IS303", "Decision Support Systems", "نظم دعم القرار", "IS201,STA101"), ("IS304", "Information Systems Management", "إدارة نظم المعلومات", "IS203"),
         ("IS305", "Systems Integration", "تكامل النظم", "IS201")],
        [("IS401", "Big Data Analytics", "تحليلات البيانات الضخمة", "IS301"), ("IS402", "E-Business", "الأعمال الإلكترونية", "IS302"),
         ("IS403", "Graduation Project I", "مشروع التخرج ١", "IS301,IS302"), ("IS404", "Data Mining", "تنقيب البيانات", "IS301", True),
         ("IS405", "Knowledge Management", "إدارة المعرفة", "IS304", True)]],
}

SERVICES = [  # code, category, prefix, name, name_ar, fee, pickup, sla_h
    ("REGISTRATION", "REGISTRATION", "REG", "Course Registration", "تسجيل المواد", 0, True, 48),
    ("ADD_DROP", "ADD_DROP", "ADD", "Add / Drop Request", "طلب حذف / إضافة", 0, True, 24),
    ("FILE_SUBMISSION", "FILE", "FIL", "Admission File Submission", "تقديم ملف القبول", 0, True, 72),
    ("FILE_WITHDRAWAL", "WITHDRAWAL", "WDR", "File Withdrawal / Transfer", "سحب ملف / تحويل", 100, True, 96),
    ("COMPLAINT", "COMPLAINT", "CMP", "Complaint", "شكوى", 0, False, 72),
    ("ENROLLMENT_PROOF", "DOCUMENT", "DOC", "Enrollment Proof", "إفادة قيد", 30, True, 24),
    ("TRANSCRIPT", "DOCUMENT", "DOC", "Credit-Hour & GPA Transcript", "بيان حالة / درجات", 60, True, 48),
    ("DEPT_AFFILIATION", "DOCUMENT", "DOC", "Department Affiliation Statement", "إفادة تخصص", 30, True, 24),
    ("GRAD_CLEARANCE", "DOCUMENT", "DOC", "Graduation Clearance", "إخلاء طرف تخرج", 80, True, 72),
]

STAFF = [("omar.hassan", "Omar Hassan", "عمر حسن", "OFFICER", "FA-1001", 1), ("sara.nabil", "Sara Nabil", "سارة نبيل", "OFFICER", "FA-1002", 2),
         ("yasser.fahmy", "Yasser Fahmy", "ياسر فهمي", "OFFICER", "FA-1003", 3), ("mona.adel", "Mona Adel", "منى عادل", "MANAGER", "FA-2001", None),
         ("karim.salah", "Karim Salah", "كريم صلاح", "ADMIN", "FA-9001", None)]

# username, name, name_ar, dept, credits, gpa
STUDENTS = [("20260115", "Ahmed Samir", "أحمد سمير", "CS", 84, 3.45), ("20260122", "Mariam Adel", "مريم عادل", "SE", 48, 2.6),
            ("20250307", "Youssef Khaled", "يوسف خالد", "IT", 118, 3.1), ("20250410", "Nour Hassan", "نور حسن", "IS", 90, 1.7),
            ("20260201", "Omar Tarek", "عمر طارق", "General", 12, 3.0), ("20240512", "Salma Ibrahim", "سلمى إبراهيم", "CS", 138, 3.7)]
FIRST = [("Hana", "هنا"), ("Karim", "كريم"), ("Layla", "ليلى"), ("Mostafa", "مصطفى"), ("Dina", "دينا"), ("Adham", "أدهم"), ("Rana", "رنا"), ("Tamer", "تامر"),
         ("Farida", "فريدة"), ("Zeyad", "زياد"), ("Jana", "جنى"), ("Hossam", "حسام")]
LAST = [("Mansour", "منصور"), ("Gamal", "جمال"), ("Fathy", "فتحي"), ("Saeed", "سعيد"), ("Awad", "عوض"), ("Nasser", "ناصر")]


def seed(db: Session) -> None:
    if db.scalar(select(User.id).limit(1)):
        return
    rnd = random.Random(2026)
    for i in range(1, 5):
        db.add(Window(name=f"Window {i:02d}", name_ar=f"شباك {i}", status="ONLINE"))
    db.flush()
    for code, name, ar, pre in GEN:
        db.add(Course(code=code, name=name, name_ar=ar, credits=3, level=1, department="GEN", prerequisites=pre))
    for dept, levels in DEPT.items():
        for lv, items in enumerate(levels, start=2):
            for it in items:
                db.add(Course(code=it[0], name=it[1], name_ar=it[2], credits=3, level=lv, department=dept, prerequisites=it[3], elective=len(it) > 4))
    for s in SERVICES:
        db.add(ServiceType(code=s[0], category=s[1], prefix=s[2], name=s[3], name_ar=s[4], fee=s[5], requires_pickup=s[6], sla_hours=s[7]))
    svc.put_setting(db, "credit_hour_rate", "350")
    svc.put_setting(db, "admin_fee", "150")
    svc.put_setting(db, "add_drop_open", "1")
    pw = hash_password(DEMO_PASSWORD)
    staff = {}
    for u, n, ar, role, emp, win in STAFF:
        staff[u] = User(username=u, full_name=n, full_name_ar=ar, role=role, password_hash=pw, employee_id=emp, window_id=win)
        db.add(staff[u])
    people = list(STUDENTS)
    for k in range(18):
        f, l = rnd.choice(FIRST), rnd.choice(LAST)
        dept = rnd.choice(["CS", "SE", "IT", "IS", "CS", "SE"])
        cr = rnd.choice([40, 52, 60, 76, 88, 95, 110, 120, 130])
        people.append((f"2025{k + 1:04d}", f"{f[0]} {l[0]}", f"{f[1]} {l[1]}", dept, cr, round(rnd.uniform(1.9, 3.8), 2)))
    people.append(("20260301", "Mai Anwar", "مي أنور", "General", 24, 2.8))
    users = []
    db.flush()
    allc = list(db.scalars(select(Course)))
    for sid, n, ar, dept, cr, gpa in people:
        u = User(username=sid, full_name=n, full_name_ar=ar, role="STUDENT", password_hash=pw)
        u.profile = StudentProfile(department=dept, completed_credits=cr, gpa=gpa, email=f"{sid}@fci.edu.eg", phone="+2010" + sid[-8:].rjust(8, "0"))
        db.add(u)
        db.flush()
        lv = rules.level_for(cr)
        for c in allc:
            done = (c.department == "GEN" and (cr >= 36 or c.code in ("COM101", "MTH101", "ENG101", "HUM101"))) or (c.department == dept and c.level < lv)
            if done:
                db.add(Enrollment(user_id=u.id, course_id=c.id, status="PASSED"))
        users.append(u)
    db.flush()
    by = {u.username: u for u in users}
    nour = by["20250410"]
    nour.profile.financial_clearance = False
    db.add(Invoice(number="INV-ARR-0001", user_id=nour.id, kind="ARREARS", total=1200, status="UNPAID",
                   lines=json.dumps([{"label": "Outstanding tuition balance (previous semester)", "label_ar": "رصيد مصروفات متأخر (الفصل السابق)", "amount": 1200}], ensure_ascii=False)))
    omar, sara, mgr = staff["omar.hassan"], staff["sara.nabil"], staff["mona.adel"]

    def backdate(r: Request, days: float) -> None:
        created = utcnow() - timedelta(days=days)
        r.created_at = created
        svc_ = db.scalar(select(ServiceType).where(ServiceType.code == r.service_code))
        r.sla_due = created + timedelta(hours=svc_.sla_hours)
        t = created
        for e in db.scalars(select(RequestEvent).where(RequestEvent.request_id == r.id).order_by(RequestEvent.id)):
            t += timedelta(hours=rnd.uniform(0.5, 14))
            e.at = min(t, utcnow() - timedelta(minutes=5))
            if e.to_status == RS.READY:
                r.ready_at = e.at
            if e.to_status in (RS.COMPLETED, RS.REJECTED, RS.CANCELLED):
                r.done_at = e.at
            r.updated_at = e.at
        from .models import Notification
        for nt in db.scalars(select(Notification).where(Notification.request_id == r.id)):
            nt.created_at = r.updated_at if r.updated_at else created

    def make(u: User, code: str, payload: dict, to: str, days: float, staffer: User = omar, win: int | None = None) -> Request:
        r = svc.create_request(db, u, code, payload)
        db.flush()
        if r.status == RS.PENDING_PAYMENT and to != RS.PENDING_PAYMENT:
            inv = db.scalar(select(Invoice).where(Invoice.request_id == r.id))
            svc.pay_invoice(db, u, inv, "CARD", f"CARD-{rnd.randint(100000, 999999)}")
        if to in (RS.PROCESSING, RS.READY, RS.COMPLETED, RS.NEEDS_ACTION, RS.REJECTED):
            if to == RS.NEEDS_ACTION:
                svc.needs_action(db, r, staffer, "Please re-upload a clearer copy of your national ID.")
            elif to == RS.REJECTED:
                svc.needs_action(db, r, staffer, "Request does not meet the faculty regulations.", reject=True)
            elif to == RS.PROCESSING:
                svc.start(db, r, staffer)
            else:
                if r.category == "COMPLAINT":
                    svc.respond(db, r, staffer, "We reviewed your case and corrected the record. Thank you for your patience.")
                else:
                    svc.start(db, r, staffer)
                    svc.mark_ready(db, r, staffer, win)
                    if to == RS.COMPLETED:
                        svc.confirm_pickup(db, r, staffer, r.pickup_code)
        db.flush()
        backdate(r, days)
        return r

    ahmed, mariam, youssef, omar_s, salma = by["20260115"], by["20260122"], by["20250307"], by["20260201"], by["20240512"]
    make(ahmed, "TRANSCRIPT", {"target_entity": "Scholarship Office", "language": "EN"}, RS.READY, 0.3, sara, 2)
    make(ahmed, "COMPLAINT", {"category": "GRADES", "subject": "Missing midterm mark", "description": "My CS204 midterm mark does not appear on the portal."}, RS.SUBMITTED, 1.2)
    make(ahmed, "ENROLLMENT_PROOF", {"target_entity": "Military Recruitment Office", "language": "AR"}, RS.COMPLETED, 6, omar, 1)
    make(youssef, "DEPT_AFFILIATION", {"target_entity": "Training company", "language": "EN"}, RS.PROCESSING, 0.8)
    make(youssef, "ENROLLMENT_PROOF", {"target_entity": "Embassy", "language": "EN"}, RS.PENDING_PAYMENT, 0.1)
    make(salma, "GRAD_CLEARANCE", {"target_entity": "Faculty", "language": "AR"}, RS.SUBMITTED, 0.5)
    make(omar_s, "FILE_SUBMISSION", {"checklist": {k: "SUBMITTED" for k in ("national_id", "hs_certificate", "birth_certificate", "nomination_card", "military_status")}, "notes": ""}, RS.SUBMITTED, 0.6)
    # a pending registration for Mariam (SE, level 2): 5 courses = 15 credits
    codes = ["SE201", "SE202", "SE203", "SE204", "SE205"]
    cs = {c.code: c for c in allc}
    for c in codes:
        db.add(Enrollment(user_id=mariam.id, course_id=cs[c].id, status="DRAFT"))
    db.flush()
    r = svc.create_request(db, mariam, "REGISTRATION", {"courses": codes, "credits": 15}, lines=svc.registration_invoice_lines(db, 15))
    db.flush()
    for e in db.scalars(select(Enrollment).where(Enrollment.user_id == mariam.id, Enrollment.status == "DRAFT")):
        e.status, e.request_id = "PENDING", r.id
    svc.pay_invoice(db, mariam, db.scalar(select(Invoice).where(Invoice.request_id == r.id)), "FAWRY", "FWR-5521903")
    db.flush()
    backdate(r, 0.4)
    # background volume for analytics
    pool = [("ENROLLMENT_PROOF", {"target_entity": "Employer", "language": "AR"}), ("TRANSCRIPT", {"target_entity": "University abroad", "language": "EN"}),
            ("COMPLAINT", {"category": "TUITION", "subject": "Fee calculation", "description": "Fees do not match my registered hours."}),
            ("COMPLAINT", {"category": "EXAM_SCHEDULE", "subject": "Exam clash", "description": "Two exams are scheduled at the same time."}),
            ("DEPT_AFFILIATION", {"target_entity": "Internship", "language": "EN"})]
    others = [u for u in users if u.profile.department != "General" and u.username not in ("20250410",)]
    for i in range(34):
        u = rnd.choice(others)
        code, pl = rnd.choice(pool)
        to = rnd.choices([RS.SUBMITTED, RS.PROCESSING, RS.READY, RS.COMPLETED, RS.NEEDS_ACTION, RS.REJECTED], [3, 3, 3, 12, 1, 1])[0]
        make(u, code, pl, to, rnd.uniform(0.2, 13), rnd.choice([omar, sara]), rnd.choice([1, 2, 3, 4]))
    svc.audit(db, mgr, "seed", "", "demo data loaded")
    db.commit()
