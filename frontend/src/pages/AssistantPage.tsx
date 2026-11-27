import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FlaskConical,
  ListChecks,
  MessageSquareText,
  Send,
  ShieldAlert,
  Sparkles,
  User,
} from "lucide-react";
import { api } from "@/services/api";
import { useLanguage } from "@/contexts/LanguageContext";
import { useToast } from "@/contexts/ToastContext";
import type { AskResponse } from "@/types";
import { SyntheticBadge } from "@/components/StatusBadge";

const EXAMPLE_QUESTIONS = [
  "كيف تعامل الفريق سابقًا مع تعطل مضخة المياه؟",
  "ما الأسباب التي أدت إلى ارتفاع حرارة المحرك؟",
  "ما خطوات معالجة انقطاع الاتصال بالشبكة؟",
  "هل واجهنا هذه المشكلة من قبل؟ انخفاض ضغط المياه في خط الإمداد",
  "ما الأخطاء التي يجب تجنبها أثناء الصيانة لوحدة التخزين NAS؟",
  "ما هي خطة التسويق للربع القادم؟", // Demonstrates strict anti-hallucination refusal
];

export function AssistantPage() {
  const { lang } = useLanguage();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const ar = lang === "ar";

  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<AskResponse[]>([]);

  const { data: history = [] } = useQuery({
    queryKey: ["assistant-history"],
    queryFn: api.getAssistantHistory,
  });

  const askMut = useMutation({
    mutationFn: (q: string) => api.askAssistant(q),
    onSuccess: (res) => {
      setMessages((prev) => [res, ...prev]);
      setQuestion("");
      queryClient.invalidateQueries({ queryKey: ["assistant-history"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
    },
    onError: (e) => notify((e as Error).message, "error"),
  });

  const handleAsk = (qText?: string) => {
    const target = (qText ?? question).trim();
    if (target.length < 3) return;
    askMut.mutate(target);
  };

  const displayed = messages.length > 0 ? messages : history.slice(0, 3);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header */}
      <div className="card-surface border-[#2563EB]/40 bg-gradient-to-br from-[#111C32] to-[#0B1120] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-3 py-1 text-xs font-semibold text-[#38BDF8]">
              <Sparkles className="h-3.5 w-3.5" />
              AI Knowledge Assistant — Grounded RAG
            </div>
            <h1 className="mt-2 text-2xl font-extrabold text-white">
              Ask Your Organization&apos;s Memory
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              {ar
                ? "اسأل عن مشكلة واجهتك، وسنبحث في التجارب والخبرات المعتمدة فقط لنقدم لك معرفة موثقة بالمصادر."
                : "Ask about an operational issue and receive strictly source-cited answers from approved institutional memory."}
            </p>
          </div>
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            <div className="flex items-center gap-1.5 font-semibold">
              <FlaskConical className="h-3.5 w-3.5 text-amber-400" />
              {ar ? "قاعدة منع الهلوسة مفعّلة" : "Anti-Hallucination Active"}
            </div>
            <div className="mt-0.5 text-[11px] text-amber-300/80">
              {ar ? "لا إجابة بدون مصدر موثق" : "Refuses when no verified source exists"}
            </div>
          </div>
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk();
          }}
          className="mt-5 flex flex-col gap-3 sm:flex-row"
        >
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="input-dark flex-1 py-3 text-base"
            placeholder={
              ar
                ? "اكتب سؤالك هنا باللغة الطبيعية (مثال: كيف تعامل الفريق سابقًا مع تعطل مضخة المياه؟)..."
                : "Ask a natural-language question..."
            }
          />
          <button
            type="submit"
            disabled={askMut.isPending || question.trim().length < 3}
            className="btn-primary px-6 py-3"
          >
            <Send className="h-4 w-4" />
            {askMut.isPending ? (ar ? "جاري البحث..." : "Searching...") : ar ? "اسأل الذاكرة" : "Ask Memory"}
          </button>
        </form>

        {/* Example Questions Chips */}
        <div className="mt-4">
          <div className="mb-2 text-xs font-medium text-slate-400">
            {ar ? "أمثلة سريعة للتجربة (تشمل سؤالًا خارج النطاق لاختبار منع الهلوسة):" : "Quick sample prompts:"}
          </div>
          <div className="flex flex-wrap gap-2">
            {EXAMPLE_QUESTIONS.map((ex, idx) => (
              <button
                key={idx}
                type="button"
                disabled={askMut.isPending}
                onClick={() => handleAsk(ex)}
                className={`rounded-xl border px-3 py-1.5 text-xs transition ${
                  idx === EXAMPLE_QUESTIONS.length - 1
                    ? "border-amber-500/30 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20"
                    : "border-slate-700 bg-[#0B1120]/80 text-slate-200 hover:border-[#38BDF8]"
                }`}
              >
                {ex}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Answers Stream */}
      {displayed.length === 0 ? (
        <div className="card-surface p-10 text-center text-sm text-slate-400">
          <MessageSquareText className="mx-auto mb-2 h-8 w-8 text-[#38BDF8]" />
          {ar ? "اطرح سؤالًا أو اختر أحد الأمثلة أعلاه لمشاهدة الاسترجاع الموثق." : "Ask a question above to test source-grounded retrieval."}
        </div>
      ) : (
        <div className="space-y-6">
          {displayed.map((ans) => (
            <article key={ans.question_id} className="card-surface space-y-5 p-6">
              {/* Question Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <span className="text-xs font-semibold text-[#38BDF8]">
                    {ar ? "السؤال المطروح" : "Question"}
                  </span>
                  <h2 className="mt-1 text-lg font-bold text-white">{ans.question_text}</h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                      ans.status === "grounded"
                        ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                        : ans.status === "partial"
                          ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                          : "border-rose-500/40 bg-rose-500/15 text-rose-300"
                    }`}
                  >
                    {ans.status === "grounded"
                      ? ar ? "إجابة موثقة بالمصادر" : "Grounded Answer"
                      : ans.status === "partial"
                        ? ar ? "معرفة جزئية" : "Partial Match"
                        : ar ? "امتناع — لا توجد معرفة كافية" : "Refused — Insufficient Knowledge"}
                  </span>
                  <span className="rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-300">
                    {ar ? "درجة الصلة:" : "Confidence:"} {Math.round(ans.confidence_score * 100)}%
                  </span>
                  {ans.is_demo_mode && (
                    <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-300">
                      Demo Local RAG
                    </span>
                  )}
                </div>
              </div>

              {/* Insufficient / Refusal Case */}
              {ans.status === "insufficient" ? (
                <div className="rounded-2xl border border-rose-500/35 bg-rose-950/25 p-5">
                  <div className="flex items-start gap-3">
                    <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-rose-400" />
                    <div className="space-y-2">
                      <h3 className="text-sm font-bold text-rose-200">
                        {ar ? "تم تفعيل قاعدة منع الهلوسة" : "Anti-Hallucination Guard Triggered"}
                      </h3>
                      <p className="text-sm leading-relaxed text-slate-100">{ans.refusal_message}</p>
                      <Link to="/capture" className="btn-secondary mt-2 inline-flex py-1.5 text-xs">
                        {ar ? "تسجيل هذه الخبرة الآن" : "Capture New Experience"}
                      </Link>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {ans.limitation_note && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                      <span>{ans.limitation_note}</span>
                    </div>
                  )}

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-xl border border-slate-800 bg-[#0B1120]/70 p-4">
                      <h3 className="mb-1.5 text-xs font-bold text-[#38BDF8]">
                        {ar ? "ملخص المشكلة" : "Problem Summary"}
                      </h3>
                      <p className="text-sm leading-relaxed text-slate-200">{ans.summary}</p>
                    </div>

                    <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/20 p-4">
                      <h3 className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {ar ? "الحل المقترح الموثق" : "Proposed Verified Solution"}
                      </h3>
                      <p className="text-sm leading-relaxed text-slate-100">{ans.proposed_solution}</p>
                    </div>
                  </div>

                  {ans.execution_steps.length > 0 && (
                    <div className="rounded-xl border border-slate-800 bg-[#0B1120]/70 p-4">
                      <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold text-[#38BDF8]">
                        <ListChecks className="h-4 w-4" />
                        {ar ? "خطوات التنفيذ" : "Execution Steps"}
                      </h3>
                      <ol className="space-y-2 text-sm text-slate-200">
                        {ans.execution_steps.map((st, idx) => (
                          <li key={idx} className="flex items-start gap-2.5">
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2563EB]/25 text-xs font-bold text-[#38BDF8]">
                              {idx + 1}
                            </span>
                            <span>{st}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {ans.warnings.length > 0 && (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-4">
                      <h3 className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-amber-400">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {ar ? "التحذيرات" : "Warnings"}
                      </h3>
                      <ul className="space-y-1 text-sm text-amber-100">
                        {ans.warnings.map((w, idx) => (
                          <li key={idx}>• {w}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Knowledge Sources Section */}
                  <div className="space-y-3 border-t border-slate-800 pt-4">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                      <BookOpen className="h-4 w-4 text-[#38BDF8]" />
                      Knowledge Sources ({ans.sources.length})
                    </h3>
                    <div className="grid gap-3 md:grid-cols-2">
                      {ans.sources.map((src) => (
                        <Link
                          key={src.experience_id}
                          to={`/knowledge/${src.experience_id}`}
                          className="group rounded-xl border border-slate-800 bg-[#0B1120]/80 p-4 transition hover:border-[#38BDF8]"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-sm font-bold text-white group-hover:text-[#38BDF8]">
                              {src.title}
                            </span>
                            <span className="shrink-0 rounded-full bg-[#2563EB]/20 px-2 py-0.5 text-xs font-bold text-[#38BDF8]">
                              {Math.round(src.similarity_score * 100)}%
                            </span>
                          </div>
                          <p className="mt-1.5 line-clamp-2 text-xs text-slate-400">{src.matched_excerpt}</p>
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                            <span className="flex items-center gap-1 text-slate-300">
                              <User className="h-3 w-3 text-[#38BDF8]" />
                              {src.expert_name}
                            </span>
                            <div className="flex items-center gap-2">
                              {src.is_demo_synthetic && <SyntheticBadge />}
                              <span className="inline-flex items-center gap-1 text-[#38BDF8]">
                                {ar ? "فتح المصدر" : "Open Source"}
                                <ExternalLink className="h-3 w-3" />
                              </span>
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
