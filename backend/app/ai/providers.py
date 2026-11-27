from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any, Dict, List

import httpx

from app.ai.text_utils import compute_local_embedding
from app.core.config import Settings, get_settings


class BaseAIProvider(ABC):
    """Provider abstraction so external LLM/STT/Embedding backends can be swapped cleanly."""

    provider_name: str = "base"
    is_demo_mode: bool = True

    @abstractmethod
    def embed(self, text: str) -> List[float]:
        ...

    @abstractmethod
    def chat_json(self, system_prompt: str, user_prompt: str) -> Dict[str, Any]:
        ...

    @abstractmethod
    def chat_text(self, system_prompt: str, user_prompt: str) -> str:
        ...

    @abstractmethod
    def transcribe_audio(self, file_path: str, filename: str) -> str:
        ...

    def health_status(self) -> Dict[str, Any]:
        return {
            "provider": self.provider_name,
            "is_demo_mode": self.is_demo_mode,
            "connected": not self.is_demo_mode,
        }


class DemoAIProvider(BaseAIProvider):
    """Transparent local simulation & semantic retrieval provider used when no API key is set."""

    provider_name = "demo_local_engine"
    is_demo_mode = True

    def __init__(self, dim: int = 384):
        self.dim = dim

    def embed(self, text: str) -> List[float]:
        return compute_local_embedding(text, dim=self.dim)

    def chat_json(self, system_prompt: str, user_prompt: str) -> Dict[str, Any]:
        # Extraction service handles deterministic structured parsing in demo mode
        return {}

    def chat_text(self, system_prompt: str, user_prompt: str) -> str:
        # Answer service handles grounded synthesis from verified records in demo mode
        return ""

    def transcribe_audio(self, file_path: str, filename: str) -> str:
        # Handled with transparent demo metadata notice in SpeechService
        return ""


class OpenAICompatibleProvider(BaseAIProvider):
    """OpenAI / OpenAI-compatible HTTP provider without hardcoding any keys."""

    provider_name = "openai_compatible"
    is_demo_mode = False

    def __init__(self, settings: Settings):
        self.settings = settings
        self.base_url = settings.AI_BASE_URL.rstrip("/")
        self.api_key = settings.AI_API_KEY
        self.dim = settings.EMBEDDING_DIM

    def _headers(self) -> Dict[str, str]:
        return {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }

    def embed(self, text: str) -> List[float]:
        try:
            with httpx.Client(timeout=20.0) as client:
                resp = client.post(
                    f"{self.base_url}/embeddings",
                    headers=self._headers(),
                    json={
                        "model": self.settings.AI_EMBEDDING_MODEL,
                        "input": text,
                        "dimensions": self.dim,
                    },
                )
                resp.raise_for_status()
                data = resp.json()
                return data["data"][0]["embedding"]
        except Exception:
            # Graceful fallback to local deterministic embedding if remote API fails
            return compute_local_embedding(text, dim=self.dim)

    def chat_json(self, system_prompt: str, user_prompt: str) -> Dict[str, Any]:
        import json

        with httpx.Client(timeout=45.0) as client:
            resp = client.post(
                f"{self.base_url}/chat/completions",
                headers=self._headers(),
                json={
                    "model": self.settings.AI_CHAT_MODEL,
                    "temperature": 0.1,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                },
            )
            resp.raise_for_status()
            content = resp.json()["choices"][0]["message"]["content"]
            return json.loads(content)

    def chat_text(self, system_prompt: str, user_prompt: str) -> str:
        with httpx.Client(timeout=45.0) as client:
            resp = client.post(
                f"{self.base_url}/chat/completions",
                headers=self._headers(),
                json={
                    "model": self.settings.AI_CHAT_MODEL,
                    "temperature": 0.1,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                },
            )
            resp.raise_for_status()
            return resp.json()["choices"][0]["message"]["content"].strip()

    def transcribe_audio(self, file_path: str, filename: str) -> str:
        with open(file_path, "rb") as audio_file:
            with httpx.Client(timeout=60.0) as client:
                resp = client.post(
                    f"{self.base_url}/audio/transcriptions",
                    headers={"Authorization": f"Bearer {self.api_key}"},
                    data={"model": self.settings.AI_STT_MODEL},
                    files={"file": (filename, audio_file)},
                )
                resp.raise_for_status()
                return resp.json().get("text", "").strip()


def get_ai_provider() -> BaseAIProvider:
    settings = get_settings()
    if settings.is_live_ai_configured:
        return OpenAICompatibleProvider(settings)
    return DemoAIProvider(dim=settings.EMBEDDING_DIM)
