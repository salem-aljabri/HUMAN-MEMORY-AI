from __future__ import annotations

import re
from dataclasses import dataclass
from typing import List, Optional

from app.ai.providers import BaseAIProvider, get_ai_provider
from app.models.entities import Experience


@dataclass
class ExtractedKnowledgePayload:
    problem: str
    root_cause: str
    symptoms: List[str]
    tools: List[str]
    solution_steps: List[str]
    outcome: str
    lessons_learned: List[str]
    warnings: List[str]
    keywords: List[str]
    ai_provider_used: str
    is_demo_mode: bool


def _split_items(text: str) -> List[str]:
    if not text or not text.strip():
        return []
    parts = re.split(r"[\n;؛•]+|\s+\d+[\.\)]\s+", text.strip())
    cleaned = [re.sub(r"^[\-\*\d\.\)\s]+", "", p).strip() for p in parts]
    return [c for c in cleaned if len(c) >= 2]


class KnowledgeExtractionService:
    """Service B: Extracts structured institutional knowledge from raw expert narratives."""

    def __init__(self, provider: Optional[BaseAIProvider] = None):
        self.provider = provider or get_ai_provider()

    def extract(self, experience: Experience) -> ExtractedKnowledgePayload:
        if not self.provider.is_demo_mode:
            try:
                return self._extract_with_llm(experience)
            except Exception:
                # Fall back cleanly to deterministic extraction and mark demo/local mode
                pass
        return self._extract_locally(experience)

    def _extract_with_llm(self, exp: Experience) -> ExtractedKnowledgePayload:
        system_prompt = (
            "You are an institutional knowledge extraction engineer. Extract ONLY facts explicitly "
            "present in the expert's record. Never invent tools, steps, or causes. Return JSON with keys: "
            "problem (str), root_cause (str), symptoms (list[str]), tools (list[str]), "
            "solution_steps (list[str]), outcome (str), lessons_learned (list[str]), "
            "warnings (list[str]), keywords (list[str]). Keep the same language (Arabic/English) as the input."
        )
        user_prompt = (
            f"Title: {exp.title}\n"
            f"Problem Type: {exp.problem_type}\n"
            f"Description: {exp.raw_description}\n"
            f"Audio Transcript: {exp.audio_transcript or ''}\n"
            f"Possible Causes: {exp.possible_causes}\n"
            f"Tools: {', '.join(exp.tools_used or [])}\n"
            f"Solution Steps: {exp.solution_steps_raw}\n"
            f"Outcome: {exp.final_outcome}\n"
            f"Lessons Learned: {exp.lessons_learned}\n"
            f"Keywords: {', '.join(exp.keywords or [])}\n"
        )
        data = self.provider.chat_json(system_prompt, user_prompt)
        return ExtractedKnowledgePayload(
            problem=str(data.get("problem") or exp.raw_description[:300]),
            root_cause=str(data.get("root_cause") or exp.possible_causes or "غير محدد في الوصف الأصلي"),
            symptoms=[str(x) for x in (data.get("symptoms") or [])],
            tools=[str(x) for x in (data.get("tools") or exp.tools_used or [])],
            solution_steps=[str(x) for x in (data.get("solution_steps") or [])],
            outcome=str(data.get("outcome") or exp.final_outcome or ""),
            lessons_learned=[str(x) for x in (data.get("lessons_learned") or [])],
            warnings=[str(x) for x in (data.get("warnings") or [])],
            keywords=[str(x) for x in (data.get("keywords") or exp.keywords or [])],
            ai_provider_used=self.provider.provider_name,
            is_demo_mode=False,
        )

    def _extract_locally(self, exp: Experience) -> ExtractedKnowledgePayload:
        combined_text = " ".join(
            p
            for p in [exp.raw_description, exp.audio_transcript or ""]
            if p and p.strip()
        ).strip()

        # Problem statement: concise first 1-2 sentences
        sentences = [s.strip() for s in re.split(r"[\.!\؟\n]+", combined_text) if s.strip()]
        problem = sentences[0] if sentences else exp.title
        if len(sentences) > 1 and len(problem) < 80:
            problem = f"{problem}. {sentences[1]}"

        # Root cause
        root_cause = (exp.possible_causes or "").strip()
        if not root_cause:
            for s in sentences:
                if any(k in s for k in ("بسبب", "تبين", "نتيجة", "cause", "due to", "because")):
                    root_cause = s
                    break
        if not root_cause:
            root_cause = "يتطلب تأكيد السبب الجذري أثناء المراجعة البشرية."

        # Symptoms inferred strictly from descriptive phrases
        symptom_markers = (
            "ارتفاع", "انخفاض", "انقطاع", "اهتزاز", "صوت", "تسرب", "بطء", "توقف", "فشل",
            "تقطع", "تحذير", "overheat", "drop", "noise", "leak", "offline", "error", "fault",
        )
        symptoms = [
            s for s in sentences if any(m in s.lower() for m in symptom_markers)
        ][:4]
        if not symptoms:
            symptoms = [exp.problem_type or exp.title]

        # Tools
        tools = list(dict.fromkeys([t.strip() for t in (exp.tools_used or []) if t.strip()]))

        # Solution steps
        solution_steps = _split_items(exp.solution_steps_raw)
        if not solution_steps:
            action_markers = ("تم ", "قمنا", "فصل", "فحص", "تنظيف", "استبدال", "إعادة", "تفعيل", "ضبط", "step")
            solution_steps = [
                s for s in sentences if any(m in s.lower() for m in action_markers)
            ]
        if not solution_steps:
            solution_steps = ["مراجعة خطوات التنفيذ التفصيلية مع الخبير قبل الاعتماد."]

        # Outcome
        outcome = (exp.final_outcome or "").strip() or (
            sentences[-1] if sentences else "تمت معالجة الحالة وتوثيقها بانتظار المراجعة."
        )

        # Lessons learned
        lessons = _split_items(exp.lessons_learned)
        if not lessons and exp.lessons_learned.strip():
            lessons = [exp.lessons_learned.strip()]

        # Warnings extracted from negative imperatives / safety phrases
        warning_markers = (
            "تجنب", "تحذير", "لا تقم", "عدم", "خطر", "قبل فتح", "فصل الكهرباء",
            "عزل", "بدون", "avoid", "warning", "never", "do not", "disconnect",
        )
        warnings: List[str] = []
        for candidate in sentences + lessons + solution_steps:
            if any(w in candidate.lower() for w in warning_markers):
                if candidate not in warnings:
                    warnings.append(candidate)
        if not warnings:
            warnings = [
                "التأكد من إجراءات العزل والسلامة المهنية قبل تنفيذ خطوات الصيانة أو التعديل."
            ]

        # Keywords
        keywords = list(dict.fromkeys([k.strip() for k in (exp.keywords or []) if k.strip()]))
        if not keywords:
            keywords = [w for w in re.split(r"\s+", exp.title) if len(w) >= 3][:5]

        return ExtractedKnowledgePayload(
            problem=problem,
            root_cause=root_cause,
            symptoms=symptoms,
            tools=tools,
            solution_steps=solution_steps,
            outcome=outcome,
            lessons_learned=lessons,
            warnings=warnings,
            keywords=keywords,
            ai_provider_used=self.provider.provider_name,
            is_demo_mode=True,
        )
