"""FCI Student Affairs API. Run: uvicorn app.main:app --reload  (from the backend folder)."""
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from . import routes_admin, routes_auth, routes_manager, routes_staff, routes_student
from .db import Base, SessionLocal, engine
from .models import Role
from .realtime import hub
from .security import decode_token
from .seed import seed
from .services import display_feed


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(engine)
    if os.getenv("SEED_DEMO", "1") == "1":
        with SessionLocal() as db:
            seed(db)
    yield


app = FastAPI(title="FCI Student Affairs", version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(","),
                   allow_methods=["*"], allow_headers=["*"])
for r in (routes_auth.router, routes_student.router, routes_staff.router, routes_manager.router, routes_admin.router):
    app.include_router(r)


@app.get("/api/health")
def health():
    return {"ok": True}


@app.get("/api/display")
def display():
    with SessionLocal() as db:
        return display_feed(db)


@app.websocket("/ws/{channel}")
async def socket(ws: WebSocket, channel: str, token: str = ""):
    """Signal-only realtime channel: clients refetch their data when a message arrives.
    display = public board; affairs = staff (token); student = the signed-in student's own room (token)."""
    room = None
    if channel == "display":
        room = "display"
    else:
        try:
            with SessionLocal() as db:
                u = decode_token(token, db)
                if channel == "affairs" and u.role in (Role.OFFICER, Role.MANAGER, Role.ADMIN):
                    room = "affairs"
                elif channel == "student" and u.role == Role.STUDENT:
                    room = f"student:{u.id}"
        except Exception:
            room = None
    if not room:
        await ws.close(code=4401)
        return
    await hub.join(room, ws)
    try:
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        hub.leave(room, ws)
