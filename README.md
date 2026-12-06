# FCI Student Affairs — Online Services & Pickup Alerts

Faculty of Computers and Information (**شئون طلاب كلية الحاسبات والمعلومات**) · 144-credit-hour system · 4 levels · departments **CS / SE / IT / IS**.
Sky-glass design system (`theme.css`, `Shell.tsx`, `ui.tsx`, Tailwind), EN/AR + RTL toggle (`i18n`), signal-only WebSocket realtime with polling fallback, and the student / officer / manager / admin / public-display role split.

**Stack:** FastAPI + SQLAlchemy (SQLite dev, PostgreSQL via `DATABASE_URL`) · React + TypeScript + Vite + Tailwind · JWT for everyone (students sign in with their university ID).

## Run
```bash
# backend
cd backend && python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
SEED_DEMO=1 uvicorn app.main:app --port 8000
# frontend (new terminal)
cd frontend && npm install && npm run dev      # http://localhost:5173
```
(PostgreSQL: also `pip install "psycopg[binary]"` and set `DATABASE_URL`.)

## Demo accounts (password `Affairs@2026Demo`)
| Portal | Username | Notes |
|---|---|---|
| Student `/student` | `20260115` | CS · L3 · 84 cr · has a transcript **Ready for Pickup** |
| | `20260122` | SE · L2 · 48 cr · registration under review, one request needs action |
| | `20250410` | IS · L3 · GPA 1.7 (academic warning, max 12 cr) · **financial hold** — pay the arrears invoice to unlock |
| | `20260201` | General · L1 · new student (file submission, registration) |
| | `20240512` | CS · L4 · 138 cr · graduating (21-credit load, graduation clearance eligible) |
| Affairs officer `/officer` | `omar.hassan` (Window 01), `sara.nabil`, `yasser.fahmy` | |
| Affairs manager `/manager` | `mona.adel` | |
| Admin `/admin` | `karim.salah` | |
| Live board | `/display` (`?lang=ar`) | public, masked IDs |

## Academic rules (`backend/app/rules.py`, unit-tested)
- Levels from completed credits: L1 0–35 · L2 36–71 · L3 72–107 · L4 108–144. Graduation = 144.
- Semester load 12–18; up to 21 with GPA ≥ 3.0 or a graduating senior (≥108 credits and ≤21 remaining); max 12 under academic warning (GPA < 2.0).
- Registration validates: prerequisites passed, department (GEN or own department), level (not above yours), already passed, load, financial clearance. Approval re-validates.
- Changes to an approved registration go through Add/Drop requests (window toggled by the admin); a drop cannot take you below the minimum load.
- Graduation clearance needs 144 credits; department affiliation needs CS/SE/IT/IS.

## Request lifecycle
`PENDING_PAYMENT → SUBMITTED → PROCESSING → READY (جاهز للاستلام) → COMPLETED`, plus `NEEDS_ACTION` (student resubmits), `REJECTED`, `CANCELLED`.
Complaints are resolved with a written response (no pickup). File submissions need every checklist item marked RECEIVED; withdrawals need library + lab + financial clearance.

**Mark Ready for Pickup** (officer or manager) assigns a window, generates a 6-character pickup code, then:
1. writes an in-app notification (bell, dashboard banner, toast, vibration) + SMS + email log rows — *"Your request is ready — please visit Student Affairs to collect it" / "طلبك جاهز الآن — يرجى التوجه إلى شئون الطلاب للاستلام"* — with window, pickup code and required ID/receipt;
2. pushes a realtime signal to the student, staff and the public board, which flashes/chimes with request number, **masked** student ID, service and window.

Confirming pickup requires the student's code. Every transition and configuration change is audited.

## Notes / limits
- SMS and email are **logged, not sent** (no gateway). Payments are a **simulation** (a card ending `0002` is declined; Fawry/e-Payment confirm instantly).
- Complaint attachments store the file name only.
- The seeded catalogue is a representative **60-course sample** (36 general credits + 15 courses per department). The admin Course Catalogue (with prerequisite-cycle checks) is where the faculty completes the full 144-credit plan. Completed credits on a student record are authoritative and are not derived from the sample catalogue.
- Forgot/reset password is not included (out of scope); admins create staff accounts with a policy-checked password.

## Tests
`cd backend && pytest` — level bands, load limits, financial hold/unlock, registration rules, full registration → payment → ready → pickup flow (notifications, display masking), add/drop, complaints, file checklist, eligibility rules, permissions, lockout, prerequisite cycles, settings.
`cd frontend && npm run build` — typecheck + production build.
Fathey Mohamed Salem
Mahmoud Eid Alghobary 
