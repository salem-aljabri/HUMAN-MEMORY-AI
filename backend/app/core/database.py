from __future__ import annotations

from typing import Generator

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings


class Base(DeclarativeBase):
    """Base SQLAlchemy declarative class."""


settings = get_settings()

_db_url = settings.sqlalchemy_database_url
_is_sqlite = _db_url.startswith("sqlite")
_connect_args = {"check_same_thread": False} if _is_sqlite else {}

engine = create_engine(
    _db_url,
    connect_args=_connect_args,
    pool_pre_ping=True,
)

if _is_sqlite:

    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, connection_record) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON;")
        cursor.close()


SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency providing a database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _sync_missing_columns() -> None:
    """Safely add new columns to pre-existing tables without dropping data."""
    insp = inspect(engine)
    is_pg = engine.dialect.name == "postgresql"
    json_type = "JSONB" if is_pg else "TEXT"
    ts_type = "TIMESTAMPTZ" if is_pg else "DATETIME"
    bool_true = "TRUE" if is_pg else "1"

    alter_specs = {
        "experiences": [
            ("symptoms_raw", "TEXT NOT NULL DEFAULT ''"),
            ("incident_context", "TEXT NOT NULL DEFAULT ''"),
            ("warnings_raw", "TEXT NOT NULL DEFAULT ''"),
            ("unknown_fields", f"{json_type} NOT NULL DEFAULT '[]'"),
        ],
        "extracted_knowledge": [
            ("context", "TEXT NOT NULL DEFAULT ''"),
            ("missing_information", f"{json_type} NOT NULL DEFAULT '[]'"),
        ],
        "questions": [
            ("parent_question_id", "CHAR(36)" if not is_pg else "UUID"),
            ("clarification_context", "TEXT NOT NULL DEFAULT ''"),
            ("parsed_intent", f"{json_type} NOT NULL DEFAULT '{{}}'"),
        ],
        "answers": [
            ("clarifying_questions", f"{json_type} NOT NULL DEFAULT '[]'"),
            ("disambiguation_note", "TEXT"),
            ("cause_comparison", f"{json_type} NOT NULL DEFAULT '[]'"),
            ("processing_stages", f"{json_type} NOT NULL DEFAULT '[]'"),
            ("source_reliability_score", "FLOAT NOT NULL DEFAULT 0.0"),
            ("response_time_ms", "INTEGER"),
            ("search_started_at", ts_type),
            ("answer_ready_at", ts_type),
        ],
        "answer_sources": [
            ("match_reason", "TEXT NOT NULL DEFAULT ''"),
            ("knowledge_version", "INTEGER NOT NULL DEFAULT 1"),
            ("experience_created_at", ts_type),
            ("claim_verified", f"BOOLEAN NOT NULL DEFAULT {bool_true}"),
        ],
        "evaluation_results": [
            ("source_verified", f"BOOLEAN NOT NULL DEFAULT {bool_true}"),
            ("problem_understood", f"BOOLEAN NOT NULL DEFAULT {bool_true}"),
            ("response_time_ms", "INTEGER NOT NULL DEFAULT 0"),
        ],
    }

    with engine.begin() as conn:
        existing_tables = set(insp.get_table_names())
        for table, columns in alter_specs.items():
            if table not in existing_tables:
                continue
            existing_cols = {c["name"] for c in insp.get_columns(table)}
            for col_name, col_ddl in columns:
                if col_name not in existing_cols:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col_name} {col_ddl};"))


def init_db() -> None:
    """Create database tables, enable pgvector on PostgreSQL when supported, and sync columns."""
    import app.models.entities  # noqa: F401
    from app.models.types import set_pgvector_enabled

    if not _is_sqlite:
        try:
            with engine.begin() as conn:
                conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector;"))
            set_pgvector_enabled(True)
        except Exception as exc:
            print(f"[startup] pgvector extension unavailable ({exc}); falling back to JSON text vectors.")
            set_pgvector_enabled(False)
    Base.metadata.create_all(bind=engine)
    _sync_missing_columns()
