import { useNavigate } from "react-router-dom";
import { Compass, X, ArrowLeft, ArrowRight, CheckCircle2 } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

interface Props {
  open: boolean;
  onClose: () => void;
}

export function DemoWalkthroughDrawer({ open, onClose }: Props) {
  const navigate = useNavigate();
  const { lang } = useLanguage();
  const ar = lang === "ar";
  if (!open) return null;

  const steps = [
    {
      num: 1,
      title: ar ? "افتح تجربة مسجلة لخبير" : "Open a recorded expert experience",
      desc: ar
        ? "استعرض تجربة 'الضاغط الهوائي المساعد' التي تنتظر المراجعة البشرية."
        : "Inspect the pending 'Air Compressor Vibration' experience.",
      to: "/extraction",
    },
    {
      num: 2,
      title: ar ? "شاهد استخلاص المشكلة والسبب والحل" : "Inspect AI-extracted structure",
      desc: ar
        ? "راجع كيف حوّل النظام السرد النصي إلى مشكلة وسبب جذري وخطوات وتحذيرات."
        : "See how narrative text becomes Problem, Root Cause, Steps & Warnings.",
      to: "/extraction",
    },
    {
      num: 3,
      title: ar ? "اعتمد بطاقة المعرفة" : "Approve the knowledge card",
      desc: ar
        ? "اضغط 'اعتماد الخبرة' لتنتقل المعرفة إلى الذاكرة المعتمدة."
        : "Click Approve so it enters the verified Knowledge Memory.",
      to: "/knowledge",
    },
    {
      num: 4,
      title: ar ? "اسأل المساعد المعرفي بصياغة مختلفة" : "Ask the Assistant with rephrased query",
      desc: ar
        ? "اسأل: 'كيف تعامل الفريق سابقًا مع تعطل مضخة المياه؟' أو جرب صياغة أخرى."
        : "Ask about water pump cavitation or motor overheating in natural language.",
      to: "/assistant",
    },
    {
      num: 5,
      title: ar ? "تحقق من الإجابة والمصادر المرفقة" : "Inspect cited Knowledge Sources",
      desc: ar
        ? "شاهد نسبة التشابه واسم الخبير وافتح المصدر الأصلي بنقرة واحدة."
        : "Review similarity score, expert name, and click through to source.",
      to: "/assistant",
    },
    {
      num: 6,
      title: ar ? "اطرح سؤالًا خارج قاعدة المعرفة" : "Ask an out-of-scope question",
      desc: ar
        ? "مثال: 'ما هي خطة التسويق للربع القادم؟' لاختبار قاعدة منع الهلوسة."
        : "E.g., 'What is next quarter marketing budget?' to test grounding.",
      to: "/assistant",
    },
    {
      num: 7,
      title: ar ? "شاهد امتناع النظام واختبر التقييم" : "Verify refusal & run Evaluation Center",
      desc: ar
        ? "تأكد من امتناع النظام عن الاختلاق، ثم شغّل الاختبار المرجعي في مركز التقييم."
        : "Confirm strict refusal, then run the 10-question benchmark in Evaluation Center.",
      to: "/evaluation",
    },
  ];

  const Arrow = ar ? ArrowLeft : ArrowRight;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-md flex-col border-s border-slate-800 bg-[#0B1120] p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2563EB]/20 text-[#38BDF8]">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                {ar ? "سيناريو تجربة المحكّمين (7 خطوات)" : "7-Step Judge Demo Scenario"}
              </h3>
              <p className="text-xs text-slate-400">
                {ar ? "مسار سريع للتحقق من دورة المعرفة الكاملة" : "Guided tour through the full RAG cycle"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 flex-1 space-y-3 overflow-y-auto pe-1">
          {steps.map((step) => (
            <button
              key={step.num}
              type="button"
              onClick={() => {
                navigate(step.to);
                onClose();
              }}
              className="group w-full rounded-xl border border-slate-800 bg-[#111C32] p-3.5 text-start transition hover:border-[#38BDF8]/50 hover:bg-[#182745]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-xs font-bold text-white">
                    {step.num}
                  </span>
                  <span className="text-sm font-semibold text-white group-hover:text-[#38BDF8]">
                    {step.title}
                  </span>
                </div>
                <Arrow className="mt-0.5 h-4 w-4 shrink-0 text-slate-500 group-hover:text-[#38BDF8]" />
              </div>
              <p className="mt-1.5 ps-8 text-xs leading-relaxed text-slate-400">{step.desc}</p>
            </button>
          ))}
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-950/20 p-3 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>
            {ar
              ? "ملاحظة: يمكنك تبديل الدور بين خبير وموظف ومدير من الشريط العلوي لتجربة الصلاحيات."
              : "Tip: Switch between Expert, Employee, and Admin roles from the top bar."}
          </span>
        </div>
      </div>
    </div>
  );
}
