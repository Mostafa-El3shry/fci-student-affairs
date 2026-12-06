import pytest


def codes(r):
    return {e["rule"] for e in r["errors"]}


def test_login_roles_and_lockout(client, H):
    assert client.get("/api/student/summary", headers=H["omar.hassan"]).status_code == 403
    assert client.get("/api/officer/overview", headers=H["20260115"]).status_code == 403
    assert client.get("/api/admin/audit", headers=H["omar.hassan"]).status_code == 403
    for _ in range(5):
        client.post("/api/auth/login", json={"username": "20260201", "password": "wrong"})
    assert client.post("/api/auth/login", json={"username": "20260201", "password": "Affairs@2026Demo"}).status_code == 423


def test_summary_and_standing(client, H):
    s = client.get("/api/student/summary", headers=H["20260115"]).json()
    assert (s["department"], s["level"], s["completed_credits"], s["total_credits"]) == ("CS", 3, 84, 144)
    n = client.get("/api/student/summary", headers=H["20250410"]).json()
    assert n["standing"] == "ACADEMIC_WARNING" and n["limits"]["max"] == 12 and n["financial_clearance"] is False


def test_financial_hold_blocks_then_payment_unlocks(client, H):
    h = H["20250410"]
    r = client.post("/api/student/requests/document", headers=h, json={"service_code": "ENROLLMENT_PROOF", "target_entity": "Employer", "language": "AR"})
    assert r.status_code == 409
    inv = [i for i in client.get("/api/student/invoices", headers=h).json() if i["kind"] == "ARREARS"][0]
    assert client.post(f"/api/student/invoices/{inv['id']}/pay", headers=h, json={"method": "CARD", "card_number": "4000000000000002"}).status_code == 402
    assert client.post(f"/api/student/invoices/{inv['id']}/pay", headers=h, json={"method": "FAWRY"}).status_code == 200
    assert client.get("/api/student/summary", headers=h).json()["financial_clearance"] is True
    assert client.post("/api/student/requests/document", headers=h, json={"service_code": "ENROLLMENT_PROOF", "target_entity": "Employer", "language": "AR"}).status_code == 200


def test_registration_rules(client, H):
    h = H["20260201"]  # General, level 1, GPA 3.0 (max 21)
    r = client.put("/api/student/registration/draft", headers=h, json={"codes": ["CS201"]}).json()
    assert {"DEPARTMENT", "LEVEL", "PREREQUISITE", "MIN_LOAD"} <= codes(r)
    six = ["MTH102", "COM102", "PHY101", "STA101", "ENG102", "MTH103"]
    r = client.put("/api/student/registration/draft", headers=h, json={"codes": six}).json()
    assert r["credits"] == 18 and r["ok"], r
    r = client.put("/api/student/registration/draft", headers=h, json={"codes": six + ["MTH104"]}).json()
    assert r["ok"] and r["credits"] == 21                       # GPA >= 3.0 may take 21
    r = client.put("/api/student/registration/draft", headers=h, json={"codes": six + ["MTH104", "COM103"]}).json()
    assert "MAX_LOAD" in codes(r)
    a = client.put("/api/student/registration/draft", headers=H["20260115"], json={"codes": ["CS401"]}).json()  # CS L3 student
    assert {"LEVEL", "PREREQUISITE"} <= codes(a)


def test_full_registration_to_pickup(client, H):
    h, off = H["20260201"], H["omar.hassan"]
    six = ["MTH102", "COM102", "PHY101", "STA101", "ENG102", "MTH103"]
    client.put("/api/student/registration/draft", headers=h, json={"codes": six})
    req = client.post("/api/student/registration/submit", headers=h).json()
    assert req["status"] == "PENDING_PAYMENT" and req["invoice"]["total"] == 18 * 350 + 150
    # cannot be processed before payment
    assert client.post(f"/api/officer/requests/{req['id']}/start", headers=off).status_code == 409
    client.post(f"/api/student/invoices/{req['invoice']['id']}/pay", headers=h, json={"method": "EPAY"})
    assert client.get(f"/api/student/requests/{req['id']}", headers=h).json()["status"] == "SUBMITTED"
    d = client.get(f"/api/officer/requests/{req['id']}", headers=off).json()
    assert all(c["ok"] for c in d["checks"])
    r = client.post(f"/api/officer/requests/{req['id']}/ready", headers=off, json={"window_id": 3}).json()
    assert r["status"] == "READY" and r["window"] == "Window 03" and len(r["pickup_code"]) == 6
    n = client.get("/api/student/notifications?channel=ALL", headers=h).json()["items"]
    ready = [x for x in n if x["kind"] == "READY"]
    assert {x["channel"] for x in ready} == {"IN_APP", "SMS", "EMAIL"}
    assert "please visit Student Affairs" in ready[0]["title"] and "يرجى التوجه إلى شئون الطلاب" in ready[0]["title_ar"]
    assert ready[0]["meta"]["pickup_code"] == r["pickup_code"] and ready[0]["meta"]["required_id"]
    assert client.get("/api/student/summary", headers=h).json()["registered_credits"] == 18
    # live display: masked id, service, window
    feed = client.get("/api/display").json()
    row = next(x for x in feed["ready"] if x["number"] == r["number"])
    assert row["student"] == "20****01" and row["window"] == "Window 03" and "20260201" not in str(feed)
    assert feed["announce"]["number"] == r["number"]
    assert client.post(f"/api/officer/requests/{req['id']}/pickup", headers=off, json={"code": "WRONG1"}).status_code == 422
    done = client.post(f"/api/officer/requests/{req['id']}/pickup", headers=off, json={"code": r["pickup_code"].lower()}).json()
    assert done["status"] == "COMPLETED"
    assert all(x["number"] != r["number"] for x in client.get("/api/display").json()["ready"])


def test_registered_student_uses_add_drop_and_min_load(client, H):
    h, off = H["20260201"], H["omar.hassan"]
    assert client.put("/api/student/registration/draft", headers=h, json={"codes": ["MTH104"]}).status_code == 409
    r = client.post("/api/student/requests/add-drop", headers=h, json={"action": "DROP", "code": "MTH103"})
    assert r.status_code == 200, r.text
    r = r.json()
    assert r["status"] == "SUBMITTED"
    client.post(f"/api/officer/requests/{r['id']}/ready", headers=off, json={})
    regs = client.get("/api/student/registration", headers=h).json()["registered"]
    assert "MTH103" not in {c["code"] for c in regs}


def test_complaint_resolution_no_pickup(client, H):
    c = client.post("/api/student/requests/complaint", headers=H["20260115"], json={"category": "GRADES", "subject": "Mark", "description": "My midterm mark is missing."}).json()
    assert c["status"] == "SUBMITTED" and c["requires_pickup"] is False
    assert client.post(f"/api/officer/requests/{c['id']}/ready", headers=H["sara.nabil"], json={}).status_code == 409
    d = client.post(f"/api/officer/requests/{c['id']}/respond", headers=H["sara.nabil"], json={"note": "Mark corrected."}).json()
    assert d["status"] == "COMPLETED" and d["response"] == "Mark corrected."


def test_file_checklist_and_graduation_rules(client, H):
    o = H["20260201"]
    assert client.post("/api/student/requests/document", headers=o, json={"service_code": "GRAD_CLEARANCE", "target_entity": "Faculty", "language": "AR"}).status_code == 422
    assert client.post("/api/student/requests/document", headers=o, json={"service_code": "DEPT_AFFILIATION", "target_entity": "X Corp", "language": "EN"}).status_code == 422
    f = client.get("/api/officer/requests?category=FILE&status=SUBMITTED", headers=H["sara.nabil"]).json()["items"][0]
    assert client.post(f"/api/officer/requests/{f['id']}/ready", headers=H["sara.nabil"], json={}).status_code == 409  # items only SUBMITTED, not RECEIVED
    for k in ("national_id", "hs_certificate", "birth_certificate", "nomination_card", "military_status"):
        assert client.patch(f"/api/officer/requests/{f['id']}/checklist", headers=H["sara.nabil"], json={"key": k, "value": "RECEIVED"}).status_code == 200
    assert client.post(f"/api/officer/requests/{f['id']}/ready", headers=H["sara.nabil"], json={}).json()["status"] == "READY"


def test_manager_admin_surfaces(client, H):
    m = client.get("/api/manager/overview", headers=H["mona.adel"]).json()
    assert {d["dept"] for d in m["per_dept"]} == {"CS", "SE", "IT", "IS", "General"} and m["kpis"]["total"] > 20
    assert client.get("/api/manager/overview", headers=H["omar.hassan"]).status_code == 403
    a = H["karim.salah"]
    cs = client.get("/api/admin/courses?dept=CS", headers=a).json()["items"]
    c401 = next(c for c in cs if c["code"] == "CS401")
    bad = {**c401, "prerequisites": ["CS401"]}
    assert client.patch(f"/api/admin/courses/{c401['id']}", headers=a, json=bad).status_code == 422
    cyc = next(c for c in cs if c["code"] == "CS303")
    assert client.patch(f"/api/admin/courses/{cyc['id']}", headers=a, json={**cyc, "prerequisites": ["CS401"]}).status_code == 422  # CS401 -> CS303 -> CS401
    assert client.put("/api/admin/fees", headers=a, json={"credit_hour_rate": 400, "admin_fee": 150, "add_drop_open": False}).status_code == 200
    assert client.post("/api/student/requests/add-drop", headers=H["20260122"], json={"action": "DROP", "code": "SE205"}).status_code == 409  # window closed
    client.put("/api/admin/fees", headers=a, json={"credit_hour_rate": 350, "admin_fee": 150, "add_drop_open": True})
    assert client.get("/api/admin/audit", headers=a).json()["total"] > 5
