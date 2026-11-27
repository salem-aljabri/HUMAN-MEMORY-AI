from __future__ import annotations

from dataclasses import dataclass
from typing import List, Optional

from app.ai.retrieval_service import RetrievedExperience

REFUSAL_MESSAGE_AR = (
    "لم نعثر على معرفة موثقة كافية للإجابة عن هذا السؤال. "
    "يمكنك إعادة صياغة السؤال أو تسجيل تجربة جديدة لتصبح جزءًا من الذاكرة المعرفية."
)

PARTIAL_LIMITATION_AR = (
    "تنبيه الموثوقية: المعرفة المسترجعة تغطي جزءًا فقط من سؤالك أو بدرجة تطابق متوسطة، "
    "لذا يُرجى التحقق الميداني وعدم اعتبارها إجابة شاملة لكل جوانب الحالة."
)


@dataclass
class GroundingDecision:
    status: str  # "grounded" | "partial" | "insufficient"
    confidence_score: float
    accepted_sources: List[RetrievedExperience]
    refusal_message: Optional[str] = None
    limitation_note: Optional[str] = None


class ConfidenceGroundingService:
    """
    Service F: Enforces the strict Anti-Hallucination Policy.
    Never allows ungrounded general-knowledge answers or fabricated sources.
    """

    STRONG_THRESHOLD = 0.36
    MIN_GROUNDING_THRESHOLD = 0.24

    def evaluate(
        self,
        query: str,
        retrieved: List[RetrievedExperience],
    ) -> GroundingDecision:
        if not retrieved:
            return GroundingDecision(
                status="insufficient",
                confidence_score=0.0,
                accepted_sources=[],
                refusal_message=REFUSAL_MESSAGE_AR,
            )

        top = retrieved[0]
        # Require at least minimal semantic + lexical evidence
        if top.similarity_score < self.MIN_GROUNDING_THRESHOLD or (
            top.vector_score < 0.24 and top.lexical_score < 0.15
        ):
            return GroundingDecision(
                status="insufficient",
                confidence_score=round(top.similarity_score, 3),
                accepted_sources=[],
                refusal_message=REFUSAL_MESSAGE_AR,
            )

        accepted = [
            item
            for item in retrieved
            if item.similarity_score >= self.MIN_GROUNDING_THRESHOLD
        ]

        if top.similarity_score < self.STRONG_THRESHOLD:
            return GroundingDecision(
                status="partial",
                confidence_score=round(top.similarity_score, 3),
                accepted_sources=accepted,
                limitation_note=PARTIAL_LIMITATION_AR,
            )

        return GroundingDecision(
            status="grounded",
            confidence_score=round(top.similarity_score, 3),
            accepted_sources=accepted,
        )
