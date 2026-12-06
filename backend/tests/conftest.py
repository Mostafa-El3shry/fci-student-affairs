import os
import tempfile

_dir = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite:///{_dir}/test.db"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app.seed import DEMO_PASSWORD  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="session")
def H(client):
    out = {}
    for u in ("20260115", "20260122", "20250410", "20260201", "20250307", "20240512", "omar.hassan", "sara.nabil", "mona.adel", "karim.salah"):
        r = client.post("/api/auth/login", json={"username": u, "password": DEMO_PASSWORD})
        assert r.status_code == 200, r.text
        out[u] = {"Authorization": "Bearer " + r.json()["token"]}
    return out
