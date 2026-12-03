import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  FlaskConical,
  HelpCircle,
  ListChecks,
  Loader2,
  MessageSquareText,
  Scale,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  User,
  Wand2,
} from "lucide-react";
import { api } from "@/services/api";
import { useLanguage } from "@/contexts/LanguageContext";
import { useToast } from "@/contexts/ToastContext";
import type { AskResponse, SmartSuggestion } from "@/types";
import { SyntheticBadge } from "@/components/StatusBadge";

const EXAMPLE_QUESTIONS = [
  "كيف تعامل الفريق سابقًا مع تعطل مضخة المياه؟",
  "ما الأسباب التي أدت إلى ارتفاع حرارة المحرك؟",
  "ما خطوات معالجة انقطاع الاتصال بالشبكة؟",
  "عندي مشكلة في المضخة.", // Ambiguous question demo
  "ما أسباب ارتفاع الحرارة في الأنظمة الكهربائية والتبريد؟", // Disambiguation demo
  "ما هي خطة التسويق للربع القادم؟", // Anti-hallucination refusal demo
];

const PIPELINE_STEPS = [
  { key: "understanding", ar: "فهم وتحليل السؤال", en: "Understanding Question" },
  { key: "searching", ar: "البحث في الذاكرة المعتمدة", en: "Searching Memory" },
  { key: "matching", ar: "مطابقة الخبرات وترتيبها", en: "Matching Experiences" },
  { key: "verifying", ar: "التحقق من المصادر والإسناد", en: "Verifying Sources" },
  { key: "preparing", ar: "إعداد الإجابة الموثقة", en: "Preparing Answer" },
];

export function AssistantPage() {
  const { lang } = useLanguage();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const ar = lang === "ar";

  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<AskResponse[]>([]);
  const [suggestion, setSuggestion] = useState<SmartSuggestion | null>(null);
  const [clarifyInputs, setClarifyInputs] = useState<Record<string, string>>({});
  const [selectedClarifyOptions, setSelectedClarifyOptions] = useState<Record<string, string[]>>({});

  const { data: history = [] } = useQuery({
    queryKey: ["assistant-history"],
    queryFn: api.getAssistantHistory,
  });

  const suggestMut = useMutation({
    mutationFn: (q: string) => api.suggestQuestion(q),
    onSuccess: (res) => setSuggestion(res),
    onError: (e) => notify((e as Error).message, "error"),
  });

  const askMut = useMutation({
    mutationFn: (vars: {
      q: string;
      clarificationContext?: string;
      parentQuestionId?: string;
    }) =>
      api.askAssistant(vars.q, {
        clarificationContext: vars.clarificationContext,
        parentQuestionId: vars.parentQuestionId,
      }),
    onSuccess: (res) => {
      setMessages((prev) => [res, ...prev]);
      setQuestion("");
      setSuggestion(null);
      queryClient.invalidateQueries({ queryKey: ["assistant-history"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
    },
    onError: (e) => notify((e as Error).message, "error"),
  });

  const handleAsk = (qText?: string) => {
    const target = (qText ?? question).trim();
    if (target.length < 3) return;
    askMut.mutate({ q: target });
  };

  const handleClarifySubmit = (ans: AskResponse) => {
    const picked = selectedClarifyOptions[ans.question_id] || [];
    const freeText = (clarifyInputs[ans.question_id] || "").trim();
    const combinedClarification = [...picked, freeText].filter(Boolean).join(" — ");
    if (!combinedClarification) {
      notify(ar ? "اختر أو اكتب توضيحًا واحدًا على الأقل." : "Select or enter at least one clarification.", "info");
      return;
    }
    askMut.mutate({
      q: ans.question_text,
      clarificationContext: combinedClarification,
      parentQuestionId: ans.question_id,
    });
  };

  const toggleClarifyOption = (qId: string, option: string) => {
    setSelectedClarifyOptions((prev) => {
      const current = prev[qId] || [];
      const exists = current.includes(option);
      return {
        ...prev,
        [qId]: exists ? current.filter((o) => o !== option) : [...current, option],
      };
    });
  };

  const displayed = messages.length > 0 ? messages : history.slice(0, 3);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header & Search Box */}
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
                ? "اسأل عن مشكلة واجهتك، وسنحلل سؤالك ونبحث في التجارب المعتمدة فقط مع توثيق كامل للمصادر."
                : "Ask about an operational issue to receive source-cited answers from approved institutional memory."}
            </p>
          </div>
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            <div className="flex items-center gap-1.5 font-semibold">
              <FlaskConical className="h-3.5 w-3.5 text-amber-400" />
              {ar ? "منع الهلوسة وتوضيح الغموض" : "Anti-Hallucination & Clarification"}
            </div>
            <div className="mt-0.5 text-[11px] text-amber-300/80">
              {ar ? "لا إجابة بدون مصدر أو عند غموض السؤال" : "No answer without verified sources"}
            </div>
          </div>
        </div>

        {/* Input Form + Smart Question Assistant trigger */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk();
          }}
          className="mt-5 flex flex-col gap-2.5 sm:flex-row"
        >
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="input-dark flex-1 py-3 text-base"
            placeholder={
              ar
                ? "اكتب سؤالك هنا (مثال: كيف تعامل الفريق سابقًا مع تعطل مضخة المياه؟)..."
                : "Ask a natural-language question..."
            }
          />
          <button
            type="button"
            disabled={suggestMut.isPending}
            onClick={() => suggestMut.mutate(question)}
            className="btn-secondary px-4 py-3 text-xs"
            title={ar ? "تحسين صياغة السؤال واكتشاف التفاصيل الناقصة" : "Smart Question Assistant"}
          >
            <Wand2 className="h-4 w-4 text-[#38BDF8]" />
            {ar ? "مساعد صياغة السؤال" : "Smart Question Assistant"}
          </button>
          <button
            type="submit"
            disabled={askMut.isPending || question.trim().length < 3}
            className="btn-primary px-6 py-3"
          >
            <Send className="h-4 w-4" />
            {askMut.isPending ? (ar ? "جاري المعالجة..." : "Processing...") : ar ? "اسأل الذاكرة" : "Ask Memory"}
          </button>
        </form>

        {/* Smart Question Assistant Panel (Phase 3.3) */}
        {suggestion && (
          <div className="mt-4 space-y-3 rounded-2xl border border-[#38BDF8]/40 bg-[#0B1120]/90 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#38BDF8]">
                <Wand2 className="h-4 w-4" />
                Smart Question Assistant — {ar ? `المجال المكتشف: ${suggestion.detected_domain}` : `Domain: ${suggestion.detected_domain}`}
              </div>
              <button
                type="button"
                onClick={() => setSuggestion(null)}
                className="text-xs text-slate-400 hover:text-white"
              >
                {ar ? "إغلاق" : "Close"}
              </button>
            </div>

            {suggestion.missing_details.length > 0 && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-200">
                <span className="font-semibold">{ar ? "تفاصيل يُنصح بتوضيحها: " : "Missing details: "}</span>
                {suggestion.missing_details.join(" • ")}
              </div>
            )}

            <div className="rounded-xl border border-slate-700 bg-[#111C32] p-3">
              <div className="text-[11px] font-semibold text-slate-400">
                {ar ? "الصياغة المقترحة الأوضح:" : "Suggested clearer query:"}
              </div>
              <p className="mt-1 text-sm text-white">{suggestion.suggested_rewrite}</p>
              <button
                type="button"
                onClick={() => setQuestion(suggestion.suggested_rewrite)}
                className="btn-primary mt-2.5 py-1.5 text-xs"
              >
                {ar ? "استخدام هذه الصياغة" : "Use Suggested Query"}
              </button>
            </div>

            {suggestion.related_prompts.length > 0 && (
              <div>
                <div className="mb-1.5 text-[11px] font-semibold text-slate-400">
                  {ar ? "أسئلة مرتبطة بالخبرات المخزنة فعليًا:" : "Memory-grounded prompt ideas:"}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {suggestion.related_prompts.map((rp, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setQuestion(rp)}
                      className="rounded-lg border border-slate-700 bg-[#111C32] px-2.5 py-1 text-xs text-slate-200 hover:border-[#38BDF8]"
                    >
                      {rp}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Honest In-Flight Search Stages Indicator (Phase 7) */}
        {askMut.isPending && (
          <div className="mt-4 rounded-2xl border border-[#2563EB]/40 bg-[#0B1120]/90 p-4">
            <div className="mb-2.5 flex items-center gap-2 text-xs font-bold text-[#38BDF8]">
              <Loader2 className="h-4 w-4 animate-spin" />
              {ar ? "جاري تنفيذ مراحل البحث والتحقق من المصادر..." : "Executing retrieval & source verification stages..."}
            </div>
            <div className="grid gap-2 sm:grid-cols-5">
              {PIPELINE_STEPS.map((st, idx) => (
                <div
                  key={st.key}
                  className="flex items-center gap-2 rounded-xl border border-slate-800 bg-[#111C32] px-3 py-2 text-xs text-slate-300"
                >
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[#38BDF8]" />
                  <span>{idx + 1}. {ar ? st.ar : st.en}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Example Questions Chips */}
        <div className="mt-4">
          <div className="mb-2 text-xs font-medium text-slate-400">
            {ar
              ? "أمثلة تفاعلية (تتضمن: استرجاع موثق، سؤال غامض، تعدد الأسباب، ومنع الهلوسة):"
              : "Interactive test prompts:"}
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
          {ar ? "اطرح سؤالًا أو استخدم مساعد صياغة السؤال أعلاه." : "Ask a question or use Smart Question Assistant above."}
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
                          : ans.status === "clarification_needed"
                            ? "border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#38BDF8]"
                            : "border-rose-500/40 bg-rose-500/15 text-rose-300"
                    }`}
                  >
                    {ans.status === "grounded"
                      ? ar ? "إجابة موثقة بالمصادر" : "Grounded Answer"
                      : ans.status === "partial"
                        ? ar ? "معرفة جزئية" : "Partial Match"
                        : ans.status === "clarification_needed"
                          ? ar ? "يتطلب توضيح السؤال" : "Clarification Needed"
                          : ar ? "امتناع — لا توجد معرفة كافية" : "Refused — Insufficient Knowledge"}
                  </span>
                  {ans.response_time_ms !== undefined && ans.response_time_ms !== null && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-300">
                      <Clock className="h-3 w-3 text-[#38BDF8]" />
                      {ans.response_time_ms} ms
                    </span>
                  )}
                  {ans.status !== "clarification_needed" && (
                    <span className="rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-300">
                      {ar ? "الصلة:" : "Confidence:"} {Math.round(ans.confidence_score * 100)}%
                    </span>
                  )}
                  {ans.source_reliability_score > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs text-emerald-300">
                      <ShieldCheck className="h-3 w-3" />
                      {ar ? "موثوقية المصدر:" : "Source Verified:"} {Math.round(ans.source_reliability_score * 100)}%
                    </span>
                  )}
                </div>
              </div>

              {/* Completed Execution Stages Bar (Real Backend Timings) */}
              {ans.processing_stages && ans.processing_stages.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {ans.processing_stages.map((st) => (
                    <div
                      key={st.stage}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0B1120]/70 px-2.5 py-1 text-[11px] text-slate-300"
                    >
                      <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                      <span>{ar ? st.label_ar : st.label_en}</span>
                      <span className="font-mono text-slate-500">({st.duration_ms}ms)</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Ambiguous Question Clarification UI (Phase 3.2) */}
              {ans.status === "clarification_needed" ? (
                <div className="space-y-4 rounded-2xl border border-[#38BDF8]/40 bg-[#0B1120]/80 p-5">
                  <div className="flex items-start gap-3">
                    <HelpCircle className="mt-0.5 h-6 w-6 shrink-0 text-[#38BDF8]" />
                    <div className="space-y-1">
                      <h3 className="text-sm font-bold text-white">{ans.summary}</h3>
                      <p className="text-xs text-slate-400">
                        {ar
                          ? "اختر التوضيحات المناسبة لحالتك أو أضف تفاصيل إضافية لإعادة البحث بدقة:"
                          : "Select matching symptoms or add context to refine the search:"}
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    {ans.clarifying_questions.map((cq, i) => {
                      const active = (selectedClarifyOptions[ans.question_id] || []).includes(cq);
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => toggleClarifyOption(ans.question_id, cq)}
                          className={`rounded-xl border p-3 text-start text-xs transition ${
                            active
                              ? "border-[#38BDF8] bg-[#2563EB]/20 text-white"
                              : "border-slate-800 bg-[#111C32] text-slate-300 hover:border-slate-600"
                          }`}
                        >
                          {cq}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      value={clarifyInputs[ans.question_id] || ""}
                      onChange={(e) =>
                        setClarifyInputs((prev) => ({
                          ...prev,
                          [ans.question_id]: e.target.value,
                        }))
                      }
                      className="input-dark flex-1 text-xs"
                      placeholder={ar ? "أو اكتب تفاصيل الأعراض هنا..." : "Or enter additional symptom details..."}
                    />
                    <button
                      type="button"
                      disabled={askMut.isPending}
                      onClick={() => handleClarifySubmit(ans)}
                      className="btn-primary text-xs"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {ar ? "إعادة البحث مع التوضيح" : "Search with Clarification"}
                    </button>
                  </div>
                </div>
              ) : ans.status === "insufficient" ? (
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

                  {/* Similar-Problem Disambiguation Comparison (Phase 2.2) */}
                  {ans.disambiguation_note && ans.cause_comparison && ans.cause_comparison.length >= 2 && (
                    <div className="space-y-3 rounded-2xl border border-indigo-500/40 bg-indigo-950/20 p-4">
                      <div className="flex items-start gap-2 text-xs font-semibold text-indigo-200">
                        <Scale className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" />
                        <span>{ans.disambiguation_note}</span>
                      </div>
                      <div className="grid gap-3 md:grid-cols-2">
                        {ans.cause_comparison.map((cc) => (
                          <div
                            key={cc.experience_id}
                            className="rounded-xl border border-slate-800 bg-[#0B1120]/80 p-3.5 text-xs"
                          >
                            <Link
                              to={`/knowledge/${cc.experience_id}`}
                              className="font-bold text-white hover:text-[#38BDF8]"
                            >
                              {cc.title}
                            </Link>
                            <div className="mt-1.5 text-amber-300">
                              <span className="font-semibold">{ar ? "السبب الجذري: " : "Root Cause: "}</span>
                              {cc.root_cause}
                            </div>
                            {cc.context && (
                              <div className="mt-1 text-slate-400">
                                <span className="font-semibold">{ar ? "السياق: " : "Context: "}</span>
                                {cc.context}
                              </div>
                            )}
                            <div className="mt-1 text-emerald-300">
                              <span className="font-semibold">{ar ? "الحل: " : "Solution: "}</span>
                              {cc.solution_summary}
                            </div>
                            <div className="mt-1.5 text-[11px] text-[#38BDF8]">{cc.difference_note}</div>
                          </div>
                        ))}
                      </div>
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

                  {/* Rich Knowledge Sources Section (Phase 4.2) */}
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

                          {src.match_reason && (
                            <div className="mt-1.5 text-[11px] font-medium text-[#38BDF8]">
                              {src.match_reason}
                            </div>
                          )}

                          <p className="mt-1.5 line-clamp-2 text-xs text-slate-300">
                            <span className="font-semibold text-slate-400">
                              {ar ? "المقطع الداعم: " : "Supporting Excerpt: "}
                            </span>
                            {src.matched_excerpt}
                          </p>

                          {src.recorded_solution && (
                            <p className="mt-1 line-clamp-1 text-xs text-emerald-300/90">
                              <span className="font-semibold">{ar ? "الحل المسجل: " : "Recorded Solution: "}</span>
                              {src.recorded_solution}
                            </p>
                          )}

                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5 text-xs text-slate-400">
                            <span className="flex items-center gap-1 text-slate-300">
                              <User className="h-3 w-3 text-[#38BDF8]" />
                              {src.expert_name} • v{src.knowledge_version}
                            </span>
                            <div className="flex items-center gap-2">
                              {src.claim_verified && (
                                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                                  <ShieldCheck className="h-3 w-3" />
                                  {ar ? "موثق" : "Verified"}
                                </span>
                              )}
                              {src.is_demo_synthetic && <SyntheticBadge />}
                              <span className="inline-flex items-center gap-1 text-[#38BDF8]">
                                {ar ? "فتح الأصل" : "Open Source"}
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
