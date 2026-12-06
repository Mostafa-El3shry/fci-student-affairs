"""WebSocket fan-out. Messages are signals only (no personal data); clients refetch through REST.
Rooms: 'display' (public board), 'affairs' (staff), 'student:<user_id>' (one student)."""
import asyncio
import json
from collections import defaultdict

from fastapi import WebSocket


class Hub:
    def __init__(self) -> None:
        self.rooms: dict[str, set[WebSocket]] = defaultdict(set)
        self.loop: asyncio.AbstractEventLoop | None = None

    async def join(self, room: str, ws: WebSocket) -> None:
        await ws.accept()
        self.loop = asyncio.get_running_loop()
        self.rooms[room].add(ws)

    def leave(self, room: str, ws: WebSocket) -> None:
        self.rooms[room].discard(ws)

    async def _send(self, room: str, payload: dict) -> None:
        dead = []
        for ws in list(self.rooms[room]):
            try:
                await ws.send_text(json.dumps(payload))
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.leave(room, ws)

    def notify(self, room: str, kind: str = "update", request_id: int | None = None) -> None:
        """Thread-safe: callable from sync route handlers."""
        if not self.loop or not self.rooms.get(room):
            return
        asyncio.run_coroutine_threadsafe(self._send(room, {"type": kind, "request_id": request_id}), self.loop)

    def request_changed(self, user_id: int, request_id: int, kind: str = "request") -> None:
        self.notify("affairs", kind, request_id)
        self.notify("display", kind, request_id)
        self.notify(f"student:{user_id}", kind, request_id)


hub = Hub()
