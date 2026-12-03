from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import List, Optional

from app.ai.providers import BaseAIProvider, get_ai_provider
from app.models.entities import Experience


@dataclass
class ExtractedKnowledgePayload:
    problem: str
    context: str
    root_cause: str
    symptoms: List[str]
    tools: List[str]
    solution_steps: List[str]
    outcome: str
    lessons_learned: List[str]
    warnings: List[str]
    missing_information: List[str]
    keywords: List[str]
    ai_provider_used: str
    is_demo_mode: bool


@dataclass
class CompletenessReport:
    is_complete: bool
    missing_prompts: List[str] = field(default_factory=list)
    completeness_score: float = 1.0


def _split_items(text: str) -> List[str]:
    if not text or not text.strip():
        return []
    parts = re.split(r"[\n;؛•]+|\s+\d+[\.\)]\s+", text.strip())
    cleaned = [re.sub(r"^[\-\*\d\.\)\s]+", "", p).strip() for p in parts]
    return [c for c in cleaned if len(c) >= 2]


def check_experience_completeness(
    *,
    raw_description: str,
    symptoms_raw: str = "",
    incident_context: str = "",
    possible_causes: str = "",
    solution_steps_raw: str = "",
    final_outcome: str = "",
    warnings_raw: str = "",
    unknown_fields: Optional[List[str]] = None,
) -> CompletenessReport:
    """Phase 5.2: Evaluate completeness before extraction while respecting explicit unknown markers."""
    unknown = set(unknown_fields or [])
    prompts: List[str] = []

    if not final_outcome.strip() and "final_outcome" not in unknown:
        prompts.append("تم وصف المشكلة، لكن لم يتم توضيح النتيجة النهائية للحل. هل يمكنك إضافة هذه المعلومة أو تحديدها كغير معروفة؟")
    if not possible_causes.strip() and "possible_causes" not in unknown:
        prompts.append("لم يتم تحديد السبب الجذري المحتمل للمشكلة. يُفضل إضافته أو تحديده كغير معروف حاليًا.")
    if not incident_context.strip() and "incident_context" not in unknown:
        prompts.append("لم تُذكر الظروف التشغيلية التي ظهرت فيها المشكلة (الوقت، الحمل، البيئة).")
    if not symptoms_raw.strip() and "symptoms_raw" not in unknown:
        prompts.append("إضافة الأعراض المرصودة بوضوح تساعد على عدم خلط هذه التجربة مع مشكلات مشابهة.")
    if not solution_steps_raw.strip() and "solution_steps_raw" not in unknown:
        prompts.append("خطوات الحل غير مفصلة بعد؛ يرجى كتابة الخطوات المتبعة أو تحديدها كغير معروفة.")
    if not warnings_raw.strip() and "warnings_raw" not in unknown:
        prompts.append("هل توجد تحذيرات أو أخطاء يجب تجنبها أثناء تنفيذ الحل؟")

    total_checks = 6
    present = total_checks - len(prompts)
    score = round(present / total_checks, 2)
    return CompletenessReport(
        is_complete=len(prompts) == 0,
        missing_prompts=prompts,
        completeness_score=score,
    )


class KnowledgeExtractionService:
    """Service B: Extracts structured institutional knowledge from raw expert narratives without fabrication."""

    def __init__(self, provider: Optional[BaseAIProvider] = None):
        self.provider = provider or get_ai_provider()

    def extract(self, experience: Experience) -> ExtractedKnowledgePayload:
        if not self.provider.is_demo_mode:
            try:
                return self._extract_with_llm(experience)
            except Exception:
                pass
        return self._extract_locally(experience)

    def _extract_with_llm(self, exp: Experience) -> ExtractedKnowledgePayload:
        system_prompt = (
            "You are an institutional knowledge extraction engineer. Extract ONLY facts explicitly "
            "present in the expert's record. Never invent tools, steps, or causes. Return JSON with keys: "
            "problem (str), context (str), root_cause (str), symptoms (list[str]), tools (list[str]), "
            "solution_steps (list[str]), outcome (str), lessons_learned (list[str]), "
            "warnings (list[str]), missing_information (list[str]), keywords (list[str]). "
            "Keep the same language (Arabic/English) as the input."
        )
        user_prompt = (
            f"Title: {exp.title}\n"
            f"Problem Type: {exp.problem_type}\n"
            f"Description: {exp.raw_description}\n"
            f"Symptoms: {exp.symptoms_raw}\n"
            f"Context: {exp.incident_context}\n"
            f"Audio Transcript: {exp.audio_transcript or ''}\n"
            f"Possible Causes: {exp.possible_causes}\n"
            f"Tools: {', '.join(exp.tools_used or [])}\n"
            f"Solution Steps: {exp.solution_steps_raw}\n"
            f"Outcome: {exp.final_outcome}\n"
            f"Lessons Learned: {exp.lessons_learned}\n"
            f"Warnings: {exp.warnings_raw}\n"
            f"Keywords: {', '.join(exp.keywords or [])}\n"
        )
        data = self.provider.chat_json(system_prompt, user_prompt)
        return ExtractedKnowledgePayload(
            problem=str(data.get("problem") or exp.raw_description[:300]),
            context=str(data.get("context") or exp.incident_context or ""),
            root_cause=str(data.get("root_cause") or exp.possible_causes or "غير محدد في الوصف الأصلي"),
            symptoms=[str(x) for x in (data.get("symptoms") or [])],
            tools=[str(x) for x in (data.get("tools") or exp.tools_used or [])],
            solution_steps=[str(x) for x in (data.get("solution_steps") or [])],
            outcome=str(data.get("outcome") or exp.final_outcome or ""),
            lessons_learned=[str(x) for x in (data.get("lessons_learned") or [])],
            warnings=[str(x) for x in (data.get("warnings") or [])],
            missing_information=[str(x) for x in (data.get("missing_information") or [])],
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

        sentences = [s.strip() for s in re.split(r"[\.!\؟\n]+", combined_text) if s.strip()]
        problem = sentences[0] if sentences else exp.title
        if len(sentences) > 1 and len(problem) < 80:
            problem = f"{problem}. {sentences[1]}"

        context = (exp.incident_context or "").strip()
        if not context:
            for s in sentences:
                if any(k in s for k in ("أثناء", "عند", "خلال", "ذروة", "موسم", "during", "while", "when")):
                    context = s
                    break

        missing_information: List[str] = []
        if not context:
            missing_information.append("الظروف التشغيلية التي ظهرت فيها المشكلة (Context)")

        root_cause = (exp.possible_causes or "").strip()
        if not root_cause:
            for s in sentences:
                if any(k in s for k in ("بسبب", "تبين", "نتيجة", "cause", "due to", "because")):
                    root_cause = s
                    break
        if not root_cause:
            root_cause = "غير محدد في السرد الأصلي — يتطلب تأكيد الخبير أثناء المراجعة."
            missing_information.append("السبب الجذري (Root Cause)")

        symptoms = _split_items(getattr(exp, "symptoms_raw", "") or "")
        if not symptoms:
            symptom_markers = (
                "ارتفاع", "انخفاض", "انقطاع", "اهتزاز", "صوت", "تسرب", "بطء", "توقف", "فشل",
                "تقطع", "تحذير", "overheat", "drop", "noise", "leak", "offline", "error", "fault",
            )
            symptoms = [s for s in sentences if any(m in s.lower() for m in symptom_markers)][:4]
        if not symptoms:
            symptoms = [exp.problem_type or exp.title]
            missing_information.append("الأعراض التفصيلية (Symptoms)")

        tools = list(dict.fromkeys([t.strip() for t in (exp.tools_used or []) if t.strip()]))
        if not tools:
            missing_information.append("الأدوات المستخدمة (Tools)")

        solution_steps = _split_items(exp.solution_steps_raw)
        if not solution_steps:
            action_markers = ("تم ", "قمنا", "فصل", "فحص", "تنظيف", "استبدال", "إعادة", "تفعيل", "ضبط", "step")
            solution_steps = [s for s in sentences if any(m in s.lower() for m in action_markers)]
        if not solution_steps:
            solution_steps = ["مراجعة خطوات التنفيذ التفصيلية مع الخبير قبل الاعتماد."]
            missing_information.append("خطوات الحل التفصيلية (Solution Steps)")

        outcome = (exp.final_outcome or "").strip()
        if not outcome:
            missing_information.append("النتيجة النهائية المؤكدة (Outcome)")
            outcome = "لم تُذكر النتيجة النهائية صراحةً — يرجى استكمالها أثناء المراجعة البشرية."

        lessons = _split_items(exp.lessons_learned)
        if not lessons and exp.lessons_learned.strip():
            lessons = [exp.lessons_learned.strip()]

        warnings = _split_items(getattr(exp, "warnings_raw", "") or "")
        warning_markers = (
            "تجنب", "تحذير", "لا تقم", "عدم", "خطر", "قبل فتح", "فصل الكهرباء",
            "عزل", "بدون", "avoid", "warning", "never", "do not", "disconnect",
        )
        for candidate in sentences + lessons + solution_steps:
            if any(w in candidate.lower() for w in warning_markers):
                if candidate not in warnings:
                    warnings.append(candidate)
        if not warnings:
            warnings = [
                "التأكد من إجراءات العزل والسلامة المهنية قبل تنفيذ خطوات الصيانة أو التعديل."
            ]

        keywords = list(dict.fromkeys([k.strip() for k in (exp.keywords or []) if k.strip()]))
        if not keywords:
            keywords = [w for w in re.split(r"\s+", exp.title) if len(w) >= 3][:5]

        return ExtractedKnowledgePayload(
            problem=problem,
            context=context or "غير محدد بشكل صريح",
            root_cause=root_cause,
            symptoms=symptoms,
            tools=tools,
            solution_steps=solution_steps,
            outcome=outcome,
            lessons_learned=lessons,
            warnings=warnings,
            missing_information=missing_information,
            keywords=keywords,
            ai_provider_used=self.provider.provider_name,
            is_demo_mode=True,
        )
