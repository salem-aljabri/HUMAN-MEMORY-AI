from __future__ import annotations

from contextlib import asynccontextmanager
import sys
import traceback
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api import (
    routes_admin,
    routes_ai,
    routes_assistant,
    routes_auth,
    routes_dashboard,
    routes_evaluation,
    routes_experiences,
    routes_knowledge,
)
from app.core.config import get_settings
from app.core.database import SessionLocal, engine, init_db
from app.models.entities import Experience, Role

# Locate repository root containing database/seed.py reliably whether run from backend/ or repo root
for _parent in Path(__file__).resolve().parents:
    if (_parent / "database" / "seed.py").exists():
        if str(_parent) not in sys.path:
            sys.path.insert(0, str(_parent))
        break


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    try:
        from database.seed import seed_database

        with SessionLocal() as db:
            seed_database(db)
    except Exception as exc:
        print(f"[startup] seed skipped or deferred: {exc}")
        traceback.print_exc()
    yield


settings = get_settings()

app = FastAPI(
    title="HUMAN MEMORY AI API",
    description=(
        "Institutional Knowledge Memory Platform — Capture, Transcribe, Extract, "
        "Review, Connect, and Retrieve Grounded Engineering & Operational Experiences."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_origin_regex=settings.CORS_ORIGIN_REGEX or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(routes_auth.router)
app.include_router(routes_experiences.router)
app.include_router(routes_ai.router)
app.include_router(routes_knowledge.router)
app.include_router(routes_assistant.router)
app.include_router(routes_evaluation.router)
app.include_router(routes_dashboard.router)
app.include_router(routes_admin.router)


@app.get("/api/health", tags=["Health"])
def health_check():
    db_status = "ok"
    seeded = False
    experiences_count = 0
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))
            seeded = db.query(Role).count() > 0
            experiences_count = db.query(Experience).count()
    except Exception:
        db_status = "error"

    return {
        "status": "ok" if db_status == "ok" else "degraded",
        "database": db_status,
        "dialect": engine.dialect.name,
        "seeded": seeded,
        "experiences_count": experiences_count,
        "app": settings.APP_NAME,
        "ai_mode": "live" if settings.is_live_ai_configured else "demo",
    }
