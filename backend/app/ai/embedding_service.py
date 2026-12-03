from __future__ import annotations

from typing import List, Optional

from sqlalchemy.orm import Session

from app.ai.providers import BaseAIProvider, get_ai_provider
from app.models.entities import Experience, ExperienceEmbedding, ExtractedKnowledge


class EmbeddingService:
    """Service C: Generates and stores semantic vector embeddings across problems, causes, symptoms, and solutions."""

    def __init__(self, provider: Optional[BaseAIProvider] = None):
        self.provider = provider or get_ai_provider()

    def build_searchable_text(
        self,
        experience: Experience,
        extracted: Optional[ExtractedKnowledge] = None,
    ) -> str:
        parts = [
            experience.title,
            experience.problem_type,
            experience.expert_name,
            experience.raw_description,
            getattr(experience, "symptoms_raw", "") or "",
            getattr(experience, "incident_context", "") or "",
            experience.audio_transcript or "",
            experience.possible_causes,
            experience.solution_steps_raw,
            experience.final_outcome,
            experience.lessons_learned,
            getattr(experience, "warnings_raw", "") or "",
            " ".join(experience.tools_used or []),
            " ".join(experience.keywords or []),
        ]
        if extracted:
            parts.extend(
                [
                    extracted.problem,
                    getattr(extracted, "context", "") or "",
                    extracted.root_cause,
                    " ".join(extracted.symptoms or []),
                    " ".join(extracted.tools or []),
                    " ".join(extracted.solution_steps or []),
                    extracted.outcome,
                    " ".join(extracted.lessons_learned or []),
                    " ".join(extracted.warnings or []),
                    " ".join(extracted.keywords or []),
                ]
            )
        return "\n".join(p.strip() for p in parts if p and p.strip())

    def embed_text(self, text: str) -> List[float]:
        return self.provider.embed(text)

    def upsert_experience_embedding(
        self,
        db: Session,
        experience: Experience,
        extracted: Optional[ExtractedKnowledge] = None,
    ) -> ExperienceEmbedding:
        content_text = self.build_searchable_text(experience, extracted)
        vector = self.embed_text(content_text)
        model_name = (
            self.provider.provider_name
            if self.provider.is_demo_mode
            else "openai-embedding"
        )

        record = (
            db.query(ExperienceEmbedding)
            .filter(ExperienceEmbedding.experience_id == experience.id)
            .first()
        )
        if record:
            record.content_text = content_text
            record.embedding = vector
            record.model_name = model_name
        else:
            record = ExperienceEmbedding(
                experience_id=experience.id,
                content_text=content_text,
                embedding=vector,
                model_name=model_name,
            )
            db.add(record)
        db.flush()
        return record
