import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Cpu,
  HelpCircle,
  Lightbulb,
  ListChecks,
  Search,
  Tag,
  Wrench,
} from "lucide-react";
import type { ExtractedKnowledge } from "@/types";
import { StatusBadge } from "@/components/StatusBadge";
import { useLanguage } from "@/contexts/LanguageContext";

export function KnowledgeCardView({ knowledge }: { knowledge: ExtractedKnowledge }) {
  const { lang } = useLanguage();
  const ar = lang === "ar";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-[#38BDF8]" />
          <span className="text-sm font-semibold text-white">
            {ar ? "بطاقة المعرفة المستخلصة" : "Extracted Knowledge Card"}
          </span>
          <span className="rounded-md bg-slate-800 px-2 py-0.5 text-xs text-slate-300">
            v{knowledge.version}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={knowledge.review_badge} />
          {knowledge.is_demo_mode && (
            <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] text-amber-300">
              {ar ? "استخلاص محلي تجريبي" : "Demo Local Extraction"}
            </span>
          )}
        </div>
      </div>

      {knowledge.missing_information && knowledge.missing_information.length > 0 && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-950/25 p-3.5">
          <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-amber-300">
            <HelpCircle className="h-4 w-4" />
            {ar ? "معلومات ناقصة يُنصح باستكمالها أثناء المراجعة:" : "Missing Information Detected:"}
          </h4>
          <ul className="space-y-1 text-xs text-amber-100">
            {knowledge.missing_information.map((m, i) => (
              <li key={i}>• {m}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-[#0B1120]/70 p-4">
          <h4 className="mb-1.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#38BDF8]">
            <Search className="h-3.5 w-3.5" />
            {ar ? "وصف المشكلة (Problem)" : "Problem"}
          </h4>
          <p className="text-sm leading-relaxed text-slate-100">{knowledge.problem}</p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0B1120]/70 p-4">
          <h4 className="mb-1.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-amber-400">
            <AlertTriangle className="h-3.5 w-3.5" />
            {ar ? "السبب الجذري (Root Cause)" : "Root Cause"}
          </h4>
          <p className="text-sm leading-relaxed text-slate-100">{knowledge.root_cause}</p>
        </div>
      </div>

      {knowledge.context && (
        <div className="rounded-xl border border-slate-800 bg-[#0B1120]/70 p-4">
          <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-indigo-300">
            <Compass className="h-3.5 w-3.5" />
            {ar ? "الظروف التشغيلية والسياق (Context)" : "Context & Conditions"}
          </h4>
          <p className="text-sm leading-relaxed text-slate-200">{knowledge.context}</p>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-[#0B1120]/70 p-4">
          <h4 className="mb-2 text-xs font-semibold text-slate-300">
            {ar ? "الأعراض المرصودة (Symptoms)" : "Symptoms"}
          </h4>
          <ul className="space-y-1.5 text-sm text-slate-200">
            {(knowledge.symptoms || []).map((s, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#38BDF8]" />
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0B1120]/70 p-4">
          <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-300">
            <Wrench className="h-3.5 w-3.5 text-[#38BDF8]" />
            {ar ? "الأدوات المستخدمة (Tools)" : "Tools Used"}
          </h4>
          <div className="flex flex-wrap gap-1.5">
            {(knowledge.tools || []).map((t, i) => (
              <span
                key={i}
                className="rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs text-slate-200"
              >
                {t}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-[#0B1120]/70 p-4">
        <h4 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
          <ListChecks className="h-4 w-4" />
          {ar ? "خطوات الحل بالترتيب (Solution Steps)" : "Solution Steps"}
        </h4>
        <ol className="space-y-2 text-sm text-slate-100">
          {(knowledge.solution_steps || []).map((step, i) => (
            <li key={i} className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2563EB]/20 text-xs font-bold text-[#38BDF8]">
                {i + 1}
              </span>
              <span className="pt-0.5 leading-relaxed">{step}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-950/20 p-4">
          <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {ar ? "النتيجة النهائية (Outcome)" : "Outcome"}
          </h4>
          <p className="text-sm leading-relaxed text-slate-100">{knowledge.outcome}</p>
        </div>

        <div className="rounded-xl border border-amber-500/25 bg-amber-950/20 p-4">
          <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-amber-400">
            <AlertTriangle className="h-3.5 w-3.5" />
            {ar ? "التحذيرات والأخطاء المحتملة (Warnings)" : "Warnings"}
          </h4>
          <ul className="space-y-1 text-sm text-amber-100/90">
            {(knowledge.warnings || []).map((w, i) => (
              <li key={i}>• {w}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-[#0B1120]/70 p-4">
          <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#38BDF8]">
            <Lightbulb className="h-3.5 w-3.5" />
            {ar ? "الدروس المستفادة (Lessons Learned)" : "Lessons Learned"}
          </h4>
          <ul className="space-y-1 text-sm text-slate-200">
            {(knowledge.lessons_learned || []).map((l, i) => (
              <li key={i}>• {l}</li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0B1120]/70 p-4">
          <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-300">
            <Tag className="h-3.5 w-3.5 text-[#38BDF8]" />
            {ar ? "الكلمات المفتاحية (Keywords)" : "Keywords"}
          </h4>
          <div className="flex flex-wrap gap-1.5">
            {(knowledge.keywords || []).map((k, i) => (
              <span
                key={i}
                className="rounded-full border border-[#2563EB]/30 bg-[#2563EB]/10 px-2.5 py-0.5 text-xs text-[#38BDF8]"
              >
                #{k}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
