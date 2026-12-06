from __future__ import annotations

import secrets
from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


def normalize_database_url(url: str) -> str:
    """Normalize Render/Heroku postgres:// or postgresql:// URLs to SQLAlchemy psycopg3 dialect."""
    cleaned = (url or "").strip()
    if cleaned.startswith("postgres://"):
        return "postgresql+psycopg://" + cleaned[len("postgres://") :]
    if cleaned.startswith("postgresql://"):
        return "postgresql+psycopg://" + cleaned[len("postgresql://") :]
    return cleaned


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "HUMAN MEMORY AI"
    APP_ENV: str = "development"
    DEBUG: bool = False
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    CORS_ORIGIN_REGEX: str = ""

    # Database (SQLite default for local dev; PostgreSQL+pgvector on Render/Docker)
    DATABASE_URL: str = "sqlite:///./human_memory.db"

    # Security & JWT
    JWT_SECRET_KEY: str = secrets.token_urlsafe(32)
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480

    # AI Provider Abstraction
    AI_PROVIDER: str = "demo"  # "demo" | "openai" | "openai_compatible"
    AI_API_KEY: str = ""
    AI_BASE_URL: str = "https://api.openai.com/v1"
    AI_CHAT_MODEL: str = "gpt-4o-mini"
    AI_EMBEDDING_MODEL: str = "text-embedding-3-small"
    AI_STT_MODEL: str = "whisper-1"
    EMBEDDING_DIM: int = 384

    # Protected Audio Storage
    AUDIO_UPLOAD_DIR: str = "./uploads/audio"
    MAX_AUDIO_SIZE_MB: int = 25

    @property
    def sqlalchemy_database_url(self) -> str:
        return normalize_database_url(self.DATABASE_URL)

    @property
    def cors_origins_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def is_live_ai_configured(self) -> bool:
        return self.AI_PROVIDER in {"openai", "openai_compatible"} and bool(
            self.AI_API_KEY.strip()
        )

    @property
    def audio_upload_path(self) -> Path:
        path = Path(self.AUDIO_UPLOAD_DIR)
        path.mkdir(parents=True, exist_ok=True)
        return path


@lru_cache
def get_settings() -> Settings:
    return Settings()
