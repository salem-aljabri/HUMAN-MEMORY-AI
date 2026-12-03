from __future__ import annotations

from dataclasses import dataclass, field
from typing import Dict, List, Optional

from sqlalchemy.orm import Session, joinedload

from app.ai.text_utils import extract_concepts, lexical_overlap_score, normalize_text, tokenize
from app.models.entities import Experience


@dataclass
class QueryAnalysis:
    core_problem: str
    domain: str
    system_or_device: str
    symptoms: List[str]
    context: str
    missing_info: List[str]
    is_ambiguous: bool
    ambiguity_reason: str
    clarifying_questions: List[str]

    def to_dict(self) -> Dict:
        return {
            "core_problem": self.core_problem,
            "domain": self.domain,
            "system_or_device": self.system_or_device,
            "symptoms": self.symptoms,
            "context": self.context,
            "missing_info": self.missing_info,
            "is_ambiguous": self.is_ambiguous,
            "ambiguity_reason": self.ambiguity_reason,
            "clarifying_questions": self.clarifying_questions,
        }


@dataclass
class SmartQuestionSuggestion:
    original_query: str
    is_underspecified: bool
    missing_details: List[str]
    suggested_rewrite: str
    related_prompts: List[str] = field(default_factory=list)
    detected_domain: str = "عام"


_DOMAIN_BY_CONCEPT = {
    "water_pump": ("الصيانة الميكانيكية", "مضخة المياه"),
    "water_pressure": ("الصيانة الميكانيكية", "خطوط وصمامات المياه"),
    "electric_motor": ("القوى الكهربائية", "المحرك الكهربائي"),
    "power_ups": ("القوى الكهربائية", "نظام الطاقة الاحتياطية UPS"),
    "network_lan": ("الشبكات والاتصالات", "الشبكة الداخلية والموزع"),
    "switch_port": ("الشبكات والاتصالات", "منافذ الألياف الضوئية SFP"),
    "sensor_plc": ("الشبكات والاتصالات", "أجهزة الاستشعار والمراقبة"),
    "cooling_chiller": ("التشغيل والبنية التحتية", "نظام التبريد المركزي"),
    "storage_nas": ("التشغيل والبنية التحتية", "وحدة التخزين NAS"),
    "network_printer": ("الدعم التقني", "الطابعة الشبكية"),
    "compressor_vibration": ("الصيانة الميكانيكية", "الضاغط الهوائي"),
}

_CLARIFYING_BY_CONCEPT: Dict[str, List[str]] = {
    "water_pump": [
        "هل المضخة لا تعمل نهائيًا أم تدور دون ضخ المياه؟",
        "هل تصدر صوت طقطقة أو اهتزازًا غير طبيعي؟",
        "هل يوجد تسرب مياه حول العمود أو انخفاض في ضغط السحب؟",
        "هل ترتفع درجة حرارتها أثناء التشغيل؟",
    ],
    "water_pressure": [
        "هل انخفاض الضغط في الأدوار العليا فقط أم في كامل المنشأة؟",
        "هل المضخات الرئيسية تعمل بالضغط الطبيعي أم لا؟",
        "هل يُسمع صوت صفير عند صمام تخفيض الضغط (PRV)؟",
    ],
    "electric_motor": [
        "هل ترتفع حرارة المحرك بشكل ملحوظ أم يفصل بقاطع الحماية الحرارية؟",
        "هل يصدر صوت احتكاك أو اهتزاز من المحامل (Bearing)؟",
        "هل لوحظ انسداد أو غبار على مروحة التبريد الخلفية؟",
    ],
    "network_lan": [
        "هل الانقطاع شامل لكل الشبكة أم في منفذ أو قسم محدد فقط؟",
        "هل ترتفع نسبة استهلاك المعالج في الموزع أو تومض المنافذ بشكل متزامن؟",
        "هل تقطع القراءات يحدث بالتزامن مع تشغيل أجهزة أو محركات قريبة؟",
    ],
    "cooling_chiller": [
        "هل ارتفعت حرارة غرفة الخوادم رغم عمل وحدة التبريد؟",
        "هل لوحظ تكون ثلج على أنابيب المبخر أو فصل الضاغط بالضغط المنخفض؟",
    ],
    "power_ups": [
        "هل يفصل نظام UPS فور انقطاع الكهرباء رغم ظهور نسبة شحن مرتفعة؟",
        "هل ظهرت تنبيهات خاصة بالبطاريات أو الجهد؟",
    ],
    "network_printer": [
        "هل تظهر الطابعة بحالة Offline لدى جميع الموظفين؟",
        "هل توجد مستندات عالقة في قائمة الطباعة (Print Spooler)؟",
    ],
    "storage_nas": [
        "هل ظهر تنبيه Degraded RAID أو فقدان أحد الأقراص؟",
        "هل المشكلة بطء حاد في القراءة أم توقف كامل عن الوصول للملفات؟",
    ],
}

_SYMPTOM_SIGNALS = (
    "ارتفاع", "انخفاض", "حرار", "توقف", "انقطاع", "فصل", "اهتزاز", "صوت",
    "طقطق", "تسرب", "بطء", "تقطع", "فشل", "تلف", "ضغط", "امبير", "offline",
    "crc", "degraded", "sfp", "ups", "raid", "prv", "rs-485", "100%", "stp",
    "خطوات", "اسباب", "كيف", "لماذا", "تجنب", "اخطاء", "لا يعمل", "لا تعمل",
    "ما يشتغل", "يسخن", "بطي",
)


class QueryAnalyzerService:
    """Phase 3: Structured Query Analysis, Ambiguity Detection & Smart Question Assistant."""

    def analyze(self, question: str, clarification_context: str = "") -> QueryAnalysis:
        combined = f"{question} {clarification_context}".strip()
        norm = normalize_text(combined)
        concepts = extract_concepts(combined)
        top_concept = next(iter(concepts.keys()), "")
        domain, device = _DOMAIN_BY_CONCEPT.get(
            top_concept, ("عام / غير محدد", "غير محدد")
        )

        # Detect symptoms present in the query
        symptoms: List[str] = []
        symptom_words = {
            "حرارة": "ارتفاع الحرارة",
            "يسخن": "ارتفاع الحرارة",
            "اهتزاز": "اهتزاز غير طبيعي",
            "صوت": "صدور صوت غير طبيعي",
            "طقطق": "صوت طقطقة",
            "تسرب": "تسرب سوائل أو غاز",
            "ضغط": "خلل في الضغط",
            "انقطاع": "انقطاع الاتصال أو التغذية",
            "فصل": "فصل متكرر",
            "تقطع": "تقطع في القراءات أو الإشارة",
            "بطء": "بطء في الأداء",
            "offline": "حالة غير متصل (Offline)",
            "degraded": "تدهور مصفوفة التخزين",
            "crc": "أخطاء CRC في المنفذ",
        }
        for key, label in symptom_words.items():
            if normalize_text(key) in norm and label not in symptoms:
                symptoms.append(label)

        context_str = "موضح في السؤال أو عبر التوضيح الإضافي" if clarification_context else "استفسار مباشر"
        missing_info: List[str] = []
        if not concepts:
            missing_info.append("تحديد النظام أو المعدة المعنية")
        if not symptoms:
            missing_info.append("وصف الأعراض المرصودة (صوت، حرارة، توقف، رسالة خطأ)")

        # Ambiguity detection:
        # Trigger ONLY when clarification has NOT yet been provided, AND
        # the query names a generic domain/device ("مشكلة في المضخة", "الشبكة لا تعمل", "عطل في المحرك")
        # WITHOUT describing concrete symptoms, causes, or analytical intent ("كيف/لماذا/ما أسباب/خطوات").
        tokens = set(tokenize(question, expand_synonyms=False))
        has_specific_signal = any(normalize_text(sig) in norm for sig in _SYMPTOM_SIGNALS)
        has_analytical_intent = any(
            normalize_text(w) in norm
            for w in ("كيف", "لماذا", "ما اسباب", "ما خطوات", "ما الاجراء", "هل واجهنا", "تجنب")
        )
        generic_problem_markers = any(
            normalize_text(g) in norm
            for g in ("عندي مشكله", "مشكله في", "عطل في", "لا تعمل", "لا يعمل", "خربان", "متعطل")
        )

        is_ambiguous = False
        ambiguity_reason = ""
        clarifying_questions: List[str] = []

        if not clarification_context.strip():
            # Case A: Known system/device mentioned with generic phrase and NO symptom/analytical specificity
            if concepts and generic_problem_markers and not has_analytical_intent and len(symptoms) == 0:
                is_ambiguous = True
                ambiguity_reason = (
                    f"السؤال يشير إلى ({device}) بشكل عام دون تحديد الأعراض أو طبيعة العطل."
                )
            # Case B: Very short underspecified query (<= 4 unique content tokens) with a concept but no symptoms/question
            elif concepts and len(tokens) <= 4 and not has_specific_signal:
                is_ambiguous = True
                ambiguity_reason = (
                    f"وصف المشكلة حول ({device}) مختصر جدًا ويحتاج تحديد الأعراض للوصول للتجربة الدقيقة."
                )

        if is_ambiguous:
            clarifying_questions = _CLARIFYING_BY_CONCEPT.get(
                top_concept,
                [
                    "ما الأعراض الظاهرة حاليًا (توقف تام، بطء، إنذار، صوت، حرارة)؟",
                    "متى بدأت المشكلة وما الظروف المصاحبة لظهورها؟",
                    "ما الرسالة أو القراءة الظاهرة في النظام؟",
                ],
            )

        return QueryAnalysis(
            core_problem=question.strip(),
            domain=domain,
            system_or_device=device,
            symptoms=symptoms,
            context=context_str,
            missing_info=missing_info,
            is_ambiguous=is_ambiguous,
            ambiguity_reason=ambiguity_reason,
            clarifying_questions=clarifying_questions,
        )

    def suggest_questions(
        self, db: Session, draft_query: str
    ) -> SmartQuestionSuggestion:
        """
        Smart Question Assistant (Phase 3.3):
        Generates rewrites and related prompts strictly grounded in approved DB experiences.
        """
        approved = (
            db.query(Experience)
            .options(joinedload(Experience.extracted_knowledge), joinedload(Experience.department))
            .filter(Experience.status == "approved")
            .all()
        )
        analysis = self.analyze(draft_query)
        missing_details = list(analysis.missing_info)

        # Rank approved experiences against draft query
        scored = []
        for exp in approved:
            ek = exp.extracted_knowledge
            doc_text = " ".join(
                [
                    exp.title,
                    exp.problem_type,
                    ek.problem if ek else exp.raw_description,
                    " ".join(ek.symptoms if ek else []),
                    " ".join(exp.keywords or []),
                ]
            )
            score, _ = lexical_overlap_score(draft_query, doc_text)
            scored.append((exp, score))
        scored.sort(key=lambda x: x[1], reverse=True)

        top_matches = [e for e, s in scored if s > 0.05][:4]
        if not top_matches:
            top_matches = [e for e, _ in scored[:4]]

        related_prompts: List[str] = []
        for exp in top_matches:
            ek = exp.extracted_knowledge
            symptom_hint = (ek.symptoms[0] if ek and ek.symptoms else exp.problem_type)
            related_prompts.append(
                f"ما الأسباب المسجلة لمشكلة ({exp.title}) وكيف عولجت؟"
            )
            if len(related_prompts) < 4 and symptom_hint:
                related_prompts.append(
                    f"ما خطوات التعامل عند ظهور ({symptom_hint}) في {exp.department.name_ar if exp.department else 'النظام'}؟"
                )
            if len(related_prompts) >= 4:
                break

        if top_matches and scored[0][1] > 0.05:
            best = top_matches[0]
            ek = best.extracted_knowledge
            kw_hint = "، ".join((best.keywords or [])[:3])
            suggested_rewrite = (
                f"ما الأسباب الجذرية وخطوات المعالجة المعتمدة لحالة ({best.title}) "
                f"عند ظهور أعراض مثل ({ek.symptoms[0] if ek and ek.symptoms else kw_hint})؟"
            )
        else:
            suggested_rewrite = (
                f"ما الخبرات المعتمدة المتعلقة بـ ({draft_query.strip()}) مع توضيح الأعراض والسبب الجذري وخطوات الحل؟"
                if draft_query.strip()
                else "صف المشكلة بذكر الجهاز المتأثر، الأعراض المرصودة، والظروف المصاحبة."
            )

        return SmartQuestionSuggestion(
            original_query=draft_query,
            is_underspecified=analysis.is_ambiguous or len(missing_details) > 0,
            missing_details=missing_details,
            suggested_rewrite=suggested_rewrite,
            related_prompts=related_prompts[:4],
            detected_domain=analysis.domain,
        )
