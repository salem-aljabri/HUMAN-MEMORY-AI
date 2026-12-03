from __future__ import annotations

from dataclasses import dataclass, field
from typing import Dict, List, Optional

from app.ai.grounding_service import ConfidenceGroundingService, GroundingDecision
from app.ai.providers import BaseAIProvider, get_ai_provider
from app.ai.retrieval_service import RetrievedExperience


@dataclass
class GeneratedAnswer:
    status: str  # "grounded" | "partial" | "insufficient" | "clarification_needed"
    summary: str
    proposed_solution: str
    execution_steps: List[str]
    warnings: List[str]
    confidence_score: float
    source_reliability_score: float
    is_demo_mode: bool
    ai_provider_used: str
    sources: List[RetrievedExperience]
    refusal_message: Optional[str] = None
    limitation_note: Optional[str] = None
    disambiguation_note: Optional[str] = None
    cause_comparison: List[Dict] = field(default_factory=list)
    clarifying_questions: List[str] = field(default_factory=list)


class AnswerGenerationService:
    """Service E: Generates strictly grounded, disambiguated answers citing approved institutional sources."""

    def __init__(self, provider: Optional[BaseAIProvider] = None):
        self.provider = provider or get_ai_provider()

    def generate(
        self,
        question: str,
        grounding: GroundingDecision,
    ) -> GeneratedAnswer:
        if grounding.status == "insufficient" or not grounding.accepted_sources:
            return GeneratedAnswer(
                status="insufficient",
                summary="",
                proposed_solution="",
                execution_steps=[],
                warnings=[],
                confidence_score=grounding.confidence_score,
                source_reliability_score=0.0,
                is_demo_mode=self.provider.is_demo_mode,
                ai_provider_used=self.provider.provider_name,
                sources=[],
                refusal_message=grounding.refusal_message,
            )

        primary = grounding.accepted_sources[0]
        exp = primary.experience
        ek = exp.extracted_knowledge

        if not self.provider.is_demo_mode:
            try:
                return self._generate_with_llm(question, grounding)
            except Exception:
                pass

        # Deterministic synthesis strictly from approved DB records
        summary = ek.problem if ek else exp.raw_description[:280]
        if grounding.disambiguation_note and len(grounding.cause_comparison) >= 2:
            causes_list = " | ".join(
                f"{c['title']}: {c['root_cause']}" for c in grounding.cause_comparison[:2]
            )
            summary = (
                f"{summary} — تنبيه: وُجد أكثر من سبب محتمل في التجارب المتقاربة ({causes_list})."
            )
        elif ek and ek.root_cause:
            summary = f"{summary} — السبب الجذري الموثق: {ek.root_cause}"

        proposed_solution = (
            ek.outcome
            if ek and ek.outcome
            else (exp.final_outcome or "تطبيق خطوات المعالجة الموثقة من تجربة الخبير المعتمدة.")
        )

        execution_steps: List[str] = []
        if ek and ek.solution_steps:
            execution_steps = list(ek.solution_steps)
        elif exp.solution_steps_raw:
            execution_steps = [
                line.strip()
                for line in exp.solution_steps_raw.splitlines()
                if line.strip()
            ]

        warnings: List[str] = []
        for src in grounding.accepted_sources:
            if src.experience.extracted_knowledge:
                for w in src.experience.extracted_knowledge.warnings or []:
                    if w not in warnings:
                        warnings.append(w)

        reliability = ConfidenceGroundingService.verify_answer_attribution(
            summary=summary,
            proposed_solution=proposed_solution,
            execution_steps=execution_steps,
            sources=grounding.accepted_sources,
        )

        return GeneratedAnswer(
            status=grounding.status,
            summary=summary,
            proposed_solution=proposed_solution,
            execution_steps=execution_steps,
            warnings=warnings[:5],
            confidence_score=grounding.confidence_score,
            source_reliability_score=reliability,
            is_demo_mode=True,
            ai_provider_used=self.provider.provider_name,
            sources=grounding.accepted_sources,
            limitation_note=grounding.limitation_note,
            disambiguation_note=grounding.disambiguation_note,
            cause_comparison=grounding.cause_comparison,
        )

    def _generate_with_llm(
        self,
        question: str,
        grounding: GroundingDecision,
    ) -> GeneratedAnswer:
        context_blocks = []
        for idx, item in enumerate(grounding.accepted_sources, start=1):
            e = item.experience
            ek = e.extracted_knowledge
            context_blocks.append(
                f"[Source {idx} | Title: {e.title} | Expert: {e.expert_name} | Similarity: {item.similarity_score}]\n"
                f"Problem: {ek.problem if ek else e.raw_description}\n"
                f"Root Cause: {ek.root_cause if ek else e.possible_causes}\n"
                f"Steps: {ek.solution_steps if ek else e.solution_steps_raw}\n"
                f"Outcome: {ek.outcome if ek else e.final_outcome}\n"
                f"Warnings: {ek.warnings if ek else []}\n"
            )

        system_prompt = (
            "You are HUMAN MEMORY AI. Answer ONLY using the provided approved sources. "
            "Do NOT use outside knowledge or invent experts/steps. If sources describe different root causes "
            "for similar symptoms, explicitly distinguish between them. Return JSON with keys: "
            "summary (str), proposed_solution (str), execution_steps (list[str]), warnings (list[str])."
        )
        user_prompt = f"Question: {question}\n\nVerified Sources:\n" + "\n".join(context_blocks)
        data = self.provider.chat_json(system_prompt, user_prompt)
        summary = str(data.get("summary") or "")
        proposed = str(data.get("proposed_solution") or "")
        steps = [str(s) for s in (data.get("execution_steps") or [])]
        warnings = [str(w) for w in (data.get("warnings") or [])]

        reliability = ConfidenceGroundingService.verify_answer_attribution(
            summary=summary,
            proposed_solution=proposed,
            execution_steps=steps,
            sources=grounding.accepted_sources,
        )

        return GeneratedAnswer(
            status=grounding.status,
            summary=summary,
            proposed_solution=proposed,
            execution_steps=steps,
            warnings=warnings,
            confidence_score=grounding.confidence_score,
            source_reliability_score=reliability,
            is_demo_mode=False,
            ai_provider_used=self.provider.provider_name,
            sources=grounding.accepted_sources,
            limitation_note=grounding.limitation_note,
            disambiguation_note=grounding.disambiguation_note,
            cause_comparison=grounding.cause_comparison,
        )
