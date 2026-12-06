from __future__ import annotations

import json
import uuid
from typing import Any, List, Optional

from sqlalchemy import CHAR, JSON, Text, TypeDecorator
from sqlalchemy.dialects.postgresql import JSONB as PG_JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID

try:
    from pgvector.sqlalchemy import Vector as PG_Vector
except Exception:  # pragma: no cover
    PG_Vector = None

_PGVECTOR_ENABLED = True


def set_pgvector_enabled(enabled: bool) -> None:
    """Toggle native pgvector usage depending on PostgreSQL extension availability."""
    global _PGVECTOR_ENABLED
    _PGVECTOR_ENABLED = enabled


def is_pgvector_enabled() -> bool:
    return _PGVECTOR_ENABLED and PG_Vector is not None


class GUID(TypeDecorator):
    """Platform-independent GUID type (PostgreSQL UUID / SQLite CHAR(36))."""

    impl = CHAR(36)
    cache_ok = True

    def load_dialect_impl(self, dialect):
        if dialect.name == "postgresql":
            return dialect.type_descriptor(PG_UUID(as_uuid=True))
        return dialect.type_descriptor(CHAR(36))

    def process_bind_param(self, value: Any, dialect):
        if value is None:
            return None
        if isinstance(value, uuid.UUID):
            return value if dialect.name == "postgresql" else str(value)
        parsed = uuid.UUID(str(value))
        return parsed if dialect.name == "postgresql" else str(parsed)

    def process_result_value(self, value: Any, dialect) -> Optional[uuid.UUID]:
        if value is None:
            return None
        if isinstance(value, uuid.UUID):
            return value
        return uuid.UUID(str(value))


class JSONBCompat(TypeDecorator):
    """Platform-independent JSONB (PostgreSQL JSONB / SQLite JSON)."""

    impl = JSON
    cache_ok = True

    def load_dialect_impl(self, dialect):
        if dialect.name == "postgresql":
            return dialect.type_descriptor(PG_JSONB())
        return dialect.type_descriptor(JSON())


class VectorCompat(TypeDecorator):
    """Platform-independent Vector (pgvector when enabled on PostgreSQL / JSON Text fallback)."""

    impl = Text
    cache_ok = True

    def __init__(self, dim: int = 384):
        super().__init__()
        self.dim = dim

    def load_dialect_impl(self, dialect):
        if dialect.name == "postgresql" and is_pgvector_enabled():
            return dialect.type_descriptor(PG_Vector(self.dim))
        return dialect.type_descriptor(Text())

    def process_bind_param(self, value: Optional[List[float]], dialect):
        if value is None:
            return None
        if dialect.name == "postgresql" and is_pgvector_enabled():
            return [float(x) for x in value]
        return json.dumps([float(x) for x in value])

    def process_result_value(self, value: Any, dialect) -> Optional[List[float]]:
        if value is None:
            return None
        if isinstance(value, str):
            return [float(x) for x in json.loads(value)]
        return [float(x) for x in value]
