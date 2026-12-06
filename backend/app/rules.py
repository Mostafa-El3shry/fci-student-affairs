"""Pure academic rules for the FCI 144-credit-hour system. No DB access here (unit-testable)."""
TOTAL_CREDITS = 144
DEPARTMENTS = ("CS", "SE", "IT", "IS")
MIN_LOAD, STD_MAX, HIGH_MAX, WARN_MAX = 12, 18, 21, 12
WARNING_GPA, HIGH_GPA = 2.0, 3.0
LEVEL_BANDS = {1: (0, 35), 2: (36, 71), 3: (72, 107), 4: (108, 144)}


def level_for(credits: int) -> int:
    c = max(0, min(TOTAL_CREDITS, int(credits)))
    return 1 if c <= 35 else 2 if c <= 71 else 3 if c <= 107 else 4


def standing(gpa: float) -> str:
    return "ACADEMIC_WARNING" if gpa < WARNING_GPA else "GOOD_STANDING"


def load_limits(gpa: float, completed: int) -> dict:
    """Min / max credit hours for one semester."""
    remaining = max(0, TOTAL_CREDITS - completed)
    if gpa < WARNING_GPA:
        return {"min": min(MIN_LOAD, remaining) if remaining else 0, "max": WARN_MAX, "rule": "WARNING"}
    graduating = completed >= 108 and remaining <= HIGH_MAX
    if gpa >= HIGH_GPA or graduating:
        return {"min": min(MIN_LOAD, remaining) if remaining else 0, "max": HIGH_MAX, "rule": "GRADUATING" if graduating else "HIGH_GPA"}
    return {"min": MIN_LOAD, "max": STD_MAX, "rule": "STANDARD"}


def validate_selection(*, dept: str, level: int, gpa: float, completed: int, passed: set[str], courses: list[dict]) -> dict:
    """courses: [{code,name,credits,level,department,prerequisites:[codes]}] being selected.
    Pass every course the student will carry this semester (already-registered ones included) so the load is complete."""
    errors: list[dict] = []
    limits = load_limits(gpa, completed)
    chosen = {c["code"] for c in courses}
    total = sum(c["credits"] for c in courses)
    for c in courses:
        if c["code"] in passed:
            errors.append({"code": c["code"], "rule": "ALREADY_PASSED"})
        if c["department"] not in ("GEN", dept):
            errors.append({"code": c["code"], "rule": "DEPARTMENT", "dept": c["department"]})
        if c["level"] > level:
            errors.append({"code": c["code"], "rule": "LEVEL", "level": c["level"]})
        missing = [p for p in c["prerequisites"] if p not in passed]
        if missing:
            errors.append({"code": c["code"], "rule": "PREREQUISITE", "missing": missing})
    return {"credits": total, "limits": limits, "errors": errors, "chosen": sorted(chosen)}


def check_load(total: int, limits: dict) -> list[dict]:
    out = []
    if total > limits["max"]:
        out.append({"rule": "MAX_LOAD", "max": limits["max"], "credits": total})
    if total < limits["min"]:
        out.append({"rule": "MIN_LOAD", "min": limits["min"], "credits": total})
    return out


def mask_id(student_id: str) -> str:
    s = str(student_id)
    return s if len(s) <= 4 else s[:2] + "*" * (len(s) - 4) + s[-2:]
