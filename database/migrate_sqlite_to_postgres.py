from __future__ import annotations

"""
Non-destructive data migration helper: copies missing rows from local SQLite
(backend/human_memory.db) into a target PostgreSQL database (e.g. Render Postgres).

Usage:
    python database/migrate_sqlite_to_postgres.py --target-url "postgresql://..."
"""

import argparse
from pathlib import Path
import sys

from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

_ROOT = Path(__file__).resolve().parents[1]
_BACKEND = _ROOT / "backend"
if str(_BACKEND) not in sys.path:
    sys.path.insert(0, str(_BACKEND))

from app.core.config import normalize_database_url  # noqa: E402
from app.core.database import Base  # noqa: E402
from app.models.entities import (  # noqa: E402
    ActivityLog,
    Answer,
    AnswerSource,
    Department,
    EvaluationQuestion,
    EvaluationResult,
    Experience,
    ExperienceEmbedding,
    ExperienceRelationship,
    ExtractedKnowledge,
    KnowledgeRevision,
    Question,
    ResolutionComparison,
    Role,
    User,
    UserFeedback,
)
from app.models.types import set_pgvector_enabled  # noqa: E402

MODEL_ORDER = [
    Role,
    Department,
    User,
    Experience,
    ExtractedKnowledge,
    KnowledgeRevision,
    ExperienceEmbedding,
    ExperienceRelationship,
    Question,
    Answer,
    AnswerSource,
    EvaluationQuestion,
    EvaluationResult,
    ResolutionComparison,
    UserFeedback,
    ActivityLog,
]


def migrate_sqlite_to_postgres(source_sqlite_url: str, target_pg_url: str) -> dict[str, int]:
    norm_pg = normalize_database_url(target_pg_url)
    src_engine = create_engine(source_sqlite_url, connect_args={"check_same_thread": False})
    dst_engine = create_engine(norm_pg, pool_pre_ping=True)

    try:
        with dst_engine.begin() as conn:
            conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector;"))
        set_pgvector_enabled(True)
    except Exception:
        set_pgvector_enabled(False)

    Base.metadata.create_all(bind=dst_engine)

    SrcSession = sessionmaker(bind=src_engine)
    DstSession = sessionmaker(bind=dst_engine)

    copied_counts: dict[str, int] = {}
    with SrcSession() as src_db, DstSession() as dst_db:
        for model in MODEL_ORDER:
            rows = src_db.query(model).all()
            inserted = 0
            for row in rows:
                exists = dst_db.get(model, row.id)
                if exists is not None:
                    continue
                data = {
                    col.name: getattr(row, col.name)
                    for col in model.__table__.columns
                }
                dst_db.add(model(**data))
                inserted += 1
            dst_db.commit()
            copied_counts[model.__tablename__] = inserted

    return copied_counts


def main() -> None:
    parser = argparse.ArgumentParser(description="Migrate local SQLite data to PostgreSQL safely.")
    parser.add_argument(
        "--source-url",
        default=f"sqlite:///{(_BACKEND / 'human_memory.db').as_posix()}",
        help="Source SQLite URL",
    )
    parser.add_argument(
        "--target-url",
        required=True,
        help="Target PostgreSQL URL (postgres:// or postgresql://)",
    )
    args = parser.parse_args()

    counts = migrate_sqlite_to_postgres(args.source_url, args.target_url)
    print("Migration completed cleanly (non-destructive insert-missing):")
    for table, count in counts.items():
        print(f"  - {table}: +{count} rows")


if __name__ == "__main__":
    main()
