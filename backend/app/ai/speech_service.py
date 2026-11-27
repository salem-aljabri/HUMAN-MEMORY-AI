from __future__ import annotations

import os
import re
from dataclasses import dataclass
from typing import Optional

from app.ai.providers import BaseAIProvider, get_ai_provider


@dataclass
class TranscriptionResult:
    transcript: str
    is_demo_mode: bool
    provider: str
    notice: str


class SpeechService:
    """Service A: Converts expert voice recordings into editable text transcripts."""

    def __init__(self, provider: Optional[BaseAIProvider] = None):
        self.provider = provider or get_ai_provider()

    def transcribe(
        self,
        file_path: str,
        filename: str,
        browser_transcript_hint: Optional[str] = None,
    ) -> TranscriptionResult:
        if not self.provider.is_demo_mode:
            try:
                text = self.provider.transcribe_audio(file_path, filename)
                if text:
                    return TranscriptionResult(
                        transcript=text,
                        is_demo_mode=False,
                        provider=self.provider.provider_name,
                        notice="تم تحويل الصوت إلى نص عبر مزود الذكاء الاصطناعي المتصل.",
                    )
            except Exception as exc:
                # Transparent fallback rather than silent failure
                return TranscriptionResult(
                    transcript=(browser_transcript_hint or "").strip()
                    or self._build_demo_transcript(filename, file_path),
                    is_demo_mode=True,
                    provider="demo_local_engine",
                    notice=f"تعذر الاتصال بخدمة التحويل الخارجية ({type(exc).__name__})، تم التحويل إلى وضع المحاكاة التجريبية.",
                )

        if browser_transcript_hint and browser_transcript_hint.strip():
            return TranscriptionResult(
                transcript=browser_transcript_hint.strip(),
                is_demo_mode=True,
                provider=self.provider.provider_name,
                notice="تم التقاط النص من المتصفح في وضع العرض التجريبي (Demo Mode) — يمكنك تعديله قبل التحليل.",
            )

        return TranscriptionResult(
            transcript=self._build_demo_transcript(filename, file_path),
            is_demo_mode=True,
            provider=self.provider.provider_name,
            notice=(
                "يعمل التحويل الصوتي حاليًا في وضع المحاكاة التجريبية (Demo Mode) لعدم تفعيل مفتاح STT خارجي. "
                "يمكنك تعديل النص المستخرج بحرية قبل استخلاص المعرفة."
            ),
        )

    @staticmethod
    def _build_demo_transcript(filename: str, file_path: str) -> str:
        size_kb = max(1, round(os.path.getsize(file_path) / 1024, 1)) if os.path.exists(file_path) else 0
        lower_name = re.sub(r"[_-]+", " ", filename.lower())
        if "pump" in lower_name or "مضخ" in lower_name:
            return (
                "أثناء الفحص الصباحي لاحظنا صوت طقطقة واهتزازًا قويًا في مضخة المياه الرئيسية مع انخفاض التدفق. "
                "بعد فحص خط السحب تبين وجود انسداد جزئي في المصفاة أدى إلى التكهف وتلف مانع التسرب الميكانيكي. "
                "قمنا بعزل المضخة وتنظيف المصفاة واستبدال مانع التسرب وتفريغ الهواء فعادت للعمل بكفاءة."
            )
        if "network" in lower_name or "switch" in lower_name or "شبك" in lower_name:
            return (
                "واجه القسم انقطاعًا مفاجئًا في الشبكة الداخلية مع ارتفاع استهلاك المعالج في الموزع الرئيسي. "
                "تبين وجود حلقة تكرار في أحد المنافذ الفرعية بسبب كابل موصول بشكل مزدوج. "
                "تم عزل المنفذ المتأثر وتفعيل BPDU Guard فعاد الاتصال خلال ثلاث دقائق."
            )
        return (
            f"[نص تجريبي محاكى للملف الصوتي: {filename} ({size_kb} KB)] "
            "لاحظنا ارتفاعًا غير معتاد في درجة حرارة الوحدة مع اهتزاز خفيف أثناء التشغيل المستمر. "
            "عند الفحص الميداني تبين تراكم أتربة على مروحة التبريد وضعف تزييت المحمل الخلفي. "
            "تم إيقاف التشغيل وتنظيف المروحة وإعادة التشحيم والتحقق من استقرار القراءات الحرارية."
        )
