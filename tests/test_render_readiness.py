from __future__ import annotations

from pathlib import Path
import sys
import yaml

from fastapi.testclient import TestClient

_ROOT = Path(__file__).resolve().parents[1]
_BACKEND = _ROOT / "backend"
if str(_BACKEND) not in sys.path:
    sys.path.insert(0, str(_BACKEND))

from app.core.config import normalize_database_url  # noqa: E402
from app.main import app  # noqa: E402
from app.models.types import VectorCompat, is_pgvector_enabled, set_pgvector_enabled  # noqa: E402


def test_postgres_url_normalization():
    assert (
        normalize_database_url("postgres://user:pass@dpg-123.frankfurt-postgres.render.com/db")
        == "postgresql+psycopg://user:pass@dpg-123.frankfurt-postgres.render.com/db"
    )
    assert (
        normalize_database_url("postgresql://user:pass@localhost:5432/human_memory")
        == "postgresql+psycopg://user:pass@localhost:5432/human_memory"
    )
    assert (
        normalize_database_url("postgresql+psycopg://u:p@h:5432/d")
        == "postgresql+psycopg://u:p@h:5432/d"
    )
    assert normalize_database_url("sqlite:///./human_memory.db") == "sqlite:///./human_memory.db"


def test_vector_compat_pgvector_fallback():
    prev = is_pgvector_enabled()
    try:
        vc = VectorCompat(384)
        set_pgvector_enabled(False)
        assert not is_pgvector_enabled()
        assert vc.process_bind_param([0.1, 0.2], type("D", (), {"name": "postgresql"})()) == "[0.1, 0.2]"
    finally:
        set_pgvector_enabled(prev)


def test_render_yaml_blueprint_structure():
    render_path = _ROOT / "render.yaml"
    assert render_path.exists()
    data = yaml.safe_load(render_path.read_text(encoding="utf-8"))

    services = {s["name"]: s for s in data["services"]}
    assert "human-memory-ai-api-2026" in services
    assert "human-memory-ai-web-2026" in services
    assert services["human-memory-ai-api-2026"]["healthCheckPath"] == "/api/health"
    assert services["human-memory-ai-web-2026"]["runtime"] == "static"
    assert services["human-memory-ai-web-2026"]["routes"][0]["destination"] == "/index.html"

    api_envs = {e["key"]: e for e in services["human-memory-ai-api-2026"]["envVars"]}
    assert api_envs["JWT_SECRET_KEY"].get("generateValue") is True
    assert api_envs["AI_API_KEY"].get("sync") is False
    assert api_envs["DATABASE_URL"]["fromDatabase"]["name"] == "human-memory-db"

    web_envs = {e["key"]: e for e in services["human-memory-ai-web-2026"]["envVars"]}
    assert web_envs["VITE_API_BASE_URL"]["value"] == "https://human-memory-ai-api-2026.onrender.com"

    dbs = {d["name"]: d for d in data["databases"]}
    assert "human-memory-db" in dbs


def test_health_endpoint_reports_database_status():
    with TestClient(app) as client:
        res = client.get("/api/health")
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "ok"
        assert body["database"] == "ok"
        assert body["dialect"] in {"sqlite", "postgresql"}
