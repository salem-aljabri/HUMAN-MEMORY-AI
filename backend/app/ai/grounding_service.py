from __future__ import annotations

from dataclasses import dataclass, field
from typing import Dict, List, Optional

from app.ai.retrieval_service import RetrievedExperience
from app.ai.text_utils import lexical_overlap_score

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
    source_reliability_score: float = 0.0
    refusal_message: Optional[str] = None
    limitation_note: Optional[str] = None
    disambiguation_note: Optional[str] = None
    cause_comparison: List[Dict] = field(default_factory=list)


class ConfidenceGroundingService:
    """
    Service F: Enforces strict Anti-Hallucination Policy, Similar-Problem
    Disambiguation (Phase 2.2), and Claim-to-Source Attribution Verification (Phase 4.3).
    """

    STRONG_THRESHOLD = 0.34
    MIN_GROUNDING_THRESHOLD = 0.22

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
                source_reliability_score=0.0,
                refusal_message=REFUSAL_MESSAGE_AR,
            )

        # Ensure strictly approved records only
        approved_only = [
            item for item in retrieved if item.experience.status == "approved"
        ]
        if not approved_only:
            return GroundingDecision(
                status="insufficient",
                confidence_score=0.0,
                accepted_sources=[],
                source_reliability_score=0.0,
                refusal_message=REFUSAL_MESSAGE_AR,
            )

        top = approved_only[0]
        if top.similarity_score < self.MIN_GROUNDING_THRESHOLD or (
            top.vector_score < 0.22 and top.lexical_score < 0.14
        ):
            return GroundingDecision(
                status="insufficient",
                confidence_score=round(top.similarity_score, 3),
                accepted_sources=[],
                source_reliability_score=0.0,
                refusal_message=REFUSAL_MESSAGE_AR,
            )

        accepted = [
            item
            for item in approved_only
            if item.similarity_score >= self.MIN_GROUNDING_THRESHOLD
        ]

        # Phase 2.2: Detect similar-problem ambiguity when multiple approved experiences
        # match closely with different root causes
        disambiguation_note = None
        cause_comparison: List[Dict] = []
        if len(accepted) >= 2:
            top_score = accepted[0].similarity_score
            close_competing = [
                src
                for src in accepted[:3]
                if (top_score - src.similarity_score) <= 0.12
            ]
            if len(close_competing) >= 2:
                distinct_causes = {
                    (src.experience.extracted_knowledge.root_cause if src.experience.extracted_knowledge else src.experience.possible_causes).strip()
                    for src in close_competing
                }
                if len(distinct_causes) >= 2:
                    disambiguation_note = (
                        "تنبيه تعدد الأسباب (Disambiguation): تم العثور على أكثر من تجربة معتمدة ذات أعراض متقاربة "
                        "ولكن بأسباب جذرية مختلفة. يعتمد السبب والحل الدقيق على الفحص الميداني للحالة الفعلية:"
                    )
                    for idx, src in enumerate(close_competing):
                        exp = src.experience
                        ek = exp.extracted_knowledge
                        cause_comparison.append(
                            {
                                "experience_id": str(exp.id),
                                "title": exp.title,
                                "root_cause": ek.root_cause if ek else exp.possible_causes,
                                "context": (getattr(ek, "context", "") or exp.incident_context) if ek else exp.incident_context,
                                "solution_summary": ek.outcome if ek else exp.final_outcome,
                                "difference_note": (
                                    f"درجة الصلة: {round(src.similarity_score * 100)}% — القسم: "
                                    f"{exp.department.name_ar if exp.department else ''}"
                                ),
                            }
                        )

        status = (
            "partial"
            if top.similarity_score < self.STRONG_THRESHOLD
            else "grounded"
        )
        limitation_note = PARTIAL_LIMITATION_AR if status == "partial" else None

        return GroundingDecision(
            status=status,
            confidence_score=round(top.similarity_score, 3),
            accepted_sources=accepted,
            source_reliability_score=1.0,
            limitation_note=limitation_note,
            disambiguation_note=disambiguation_note,
            cause_comparison=cause_comparison,
        )

    @staticmethod
    def verify_answer_attribution(
        summary: str,
        proposed_solution: str,
        execution_steps: List[str],
        sources: List[RetrievedExperience],
    ) -> float:
        """
        Phase 4.3: Verify that every generated claim/step is grounded in cited approved sources
        with valid expert names and IDs. Returns reliability score [0.0..1.0].
        """
        if not sources:
            return 0.0

        corpus_parts = []
        valid_meta = 0
        for src in sources:
            exp = src.experience
            if exp.status == "approved" and exp.id and exp.expert_name:
                valid_meta += 1
            ek = exp.extracted_knowledge
            corpus_parts.extend(
                [
                    exp.raw_description,
                    exp.possible_causes,
                    exp.final_outcome,
                    exp.solution_steps_raw,
                    ek.problem if ek else "",
                    ek.root_cause if ek else "",
                    ek.outcome if ek else "",
                    " ".join(ek.solution_steps or []) if ek else "",
                    " ".join(ek.warnings or []) if ek else "",
                ]
            )
        corpus = " ".join(p for p in corpus_parts if p)

        claims = [c for c in [summary, proposed_solution, *execution_steps] if c and c.strip()]
        if not claims:
            return 0.0

        supported = 0
        for claim in claims:
            overlap, _ = lexical_overlap_score(claim, corpus)
            if overlap >= 0.25:
                supported += 1

        meta_ratio = valid_meta / len(sources)
        claim_ratio = supported / len(claims)
        return round(0.5 * meta_ratio + 0.5 * claim_ratio, 3)
