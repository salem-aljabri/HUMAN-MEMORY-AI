import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  CheckCircle2,
  ClipboardList,
  Download,
  FlaskConical,
  Gauge,
  Play,
  ShieldCheck,
  Target,
  Users,
  XCircle,
} from "lucide-react";
import { api } from "@/services/api";
import { useLanguage } from "@/contexts/LanguageContext";
import { useToast } from "@/contexts/ToastContext";
import type { ExtendedEvaluationSummary } from "@/types";

function ScorecardBadge({
  measured,
  targetMet,
  ar,
}: {
  measured: boolean;
  targetMet: boolean;
  ar: boolean;
}) {
  if (!measured) {
    return (
      <span className="rounded-full border border-slate-600 bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
        {ar ? "Not Measured" : "Not Measured"}
      </span>
    );
  }
  return targetMet ? (
    <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
      Measured ✓
    </span>
  ) : (
    <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
      Needs Improvement
    </span>
  );
}

export function EvaluationCenterPage() {
  const { lang } = useLanguage();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const ar = lang === "ar";

  const [tab, setTab] = useState<"baseline" | "extended" | "speed" | "feedback">("baseline");
  const [extendedData, setExtendedData] = useState<ExtendedEvaluationSummary | null>(null);

  // Speed Comparison state
  const [speedForm, setSpeedForm] = useState({
    case_title: "البحث عن حل تكهف مضخة المياه",
    question_text: "كيف تعامل الفريق سابقًا مع تعطل مضخة المياه؟",
    traditional_seconds: 180,
    notes: "مقارنة مع البحث اليدوي في مجلدات التقارير وسجلات الصيانة",
  });

  // User Feedback state
  const [fbForm, setFbForm] = useState({
    tester_name: "",
    task_completed: true,
    found_solution: true,
    question_formulation_easy: true,
    time_to_solution_seconds: 25,
    difficulty_faced: "",
    suggested_improvement: "",
  });

  const { data: questions = [] } = useQuery({
    queryKey: ["eval-questions"],
    queryFn: api.getEvaluationQuestions,
  });

  const { data: summary, isLoading } = useQuery({
    queryKey: ["eval-results"],
    queryFn: api.getEvaluationResults,
  });

  const { data: speedSummary } = useQuery({
    queryKey: ["speed-comparisons"],
    queryFn: api.getSpeedComparisons,
  });

  const { data: feedbackSummary } = useQuery({
    queryKey: ["user-feedback"],
    queryFn: api.getUserFeedback,
  });

  const runMut = useMutation({
    mutationFn: api.runEvaluation,
    onSuccess: (data) => {
      queryClient.setQueryData(["eval-results"], data);
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      notify(
        ar
          ? `اكتمل الاختبار: ${data.correct_count}/${data.total_questions} (${data.accuracy_percent}%)`
          : `Benchmark complete: ${data.correct_count}/${data.total_questions} (${data.accuracy_percent}%)`,
        "success"
      );
    },
    onError: (e) => notify((e as Error).message, "error"),
  });

  const extendedMut = useMutation({
    mutationFn: api.runExtendedEvaluation,
    onSuccess: (data) => {
      setExtendedData(data);
      notify(
        ar
          ? `اكتمل التشخيص الموسع: ${data.passed_cases}/${data.total_cases}`
          : `Extended diagnostics: ${data.passed_cases}/${data.total_cases}`,
        "success"
      );
    },
    onError: (e) => notify((e as Error).message, "error"),
  });

  const speedMut = useMutation({
    mutationFn: () => api.recordSpeedComparison(speedForm),
    onSuccess: (row) => {
      queryClient.invalidateQueries({ queryKey: ["speed-comparisons"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      notify(
        ar
          ? `تم قياس المقارنة: تقليل الزمن بنسبة ${row.time_reduction_percent}%`
          : `Measured time reduction: ${row.time_reduction_percent}%`,
        "success"
      );
    },
    onError: (e) => notify((e as Error).message, "error"),
  });

  const fbMut = useMutation({
    mutationFn: () => api.submitUserFeedback(fbForm),
    onSuccess: () => {
      setFbForm({
        tester_name: "",
        task_completed: true,
        found_solution: true,
        question_formulation_easy: true,
        time_to_solution_seconds: 25,
        difficulty_faced: "",
        suggested_improvement: "",
      });
      queryClient.invalidateQueries({ queryKey: ["user-feedback"] });
      notify(ar ? "تم حفظ تقييم المستخدم بنجاح" : "User feedback recorded", "success");
    },
    onError: (e) => notify((e as Error).message, "error"),
  });

  const exportFeedbackJson = () => {
    const payload = {
      exported_at: new Date().toISOString(),
      evaluation: summary,
      extended_diagnostics: extendedData,
      speed_comparison: speedSummary,
      user_feedback: feedbackSummary,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "human-memory-ai-evaluation-report.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const hasEval = Boolean(summary?.has_run);
  const hasSpeed = Boolean(speedSummary?.has_measurements);
  const hasFb = Boolean(feedbackSummary && feedbackSummary.total_responses > 0);

  return (
    <div className="space-y-6">
      <div className="card-surface flex flex-wrap items-center justify-between gap-4 border-[#2563EB]/40 p-6">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold text-white">
            <Activity className="h-6 w-6 text-[#38BDF8]" />
            {ar ? "مركز الاختبارات والتقييم الشامل" : "Evaluation & Verification Center"}
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            {ar
              ? "قياس حقيقي لدقة الاسترجاع، موثوقية المصادر، فهم المشكلة، سرعة الوصول للحل، وتجربة المستخدمين — دون أي أرقام مسبقة."
              : "Live measurement of Retrieval Accuracy, Source Reliability, Problem Understanding, Resolution Speed, and User Feedback."}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={exportFeedbackJson} className="btn-secondary text-xs">
            <Download className="h-4 w-4 text-[#38BDF8]" />
            {ar ? "تصدير التقرير (JSON)" : "Export Report"}
          </button>
          <button
            type="button"
            disabled={runMut.isPending}
            onClick={() => runMut.mutate()}
            className="btn-primary px-5 py-2.5"
          >
            <Play className="h-4 w-4" />
            {runMut.isPending ? (ar ? "جاري التشغيل..." : "Running...") : ar ? "تشغيل الاختبار الأساسي (10)" : "Run Baseline (10)"}
          </button>
        </div>
      </div>

      {/* 6-Metric Evaluation Scorecard (Phase 9.5) */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Retrieval Accuracy (Target ≥ 80%)</span>
            <ScorecardBadge
              measured={hasEval}
              targetMet={(summary?.accuracy_percent ?? 0) >= 80}
              ar={ar}
            />
          </div>
          <div className="mt-2 flex items-center gap-2 text-2xl font-extrabold text-[#38BDF8]">
            <Target className="h-5 w-5" />
            {hasEval ? `${summary?.accuracy_percent}%` : ar ? "لم يُقَس بعد" : "Not Measured"}
          </div>
        </div>

        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Source Reliability (Target 100%)</span>
            <ScorecardBadge
              measured={hasEval}
              targetMet={(summary?.source_reliability_percent ?? 0) === 100}
              ar={ar}
            />
          </div>
          <div className="mt-2 flex items-center gap-2 text-2xl font-extrabold text-emerald-400">
            <ShieldCheck className="h-5 w-5" />
            {hasEval ? `${summary?.source_reliability_percent}%` : ar ? "لم يُقَس بعد" : "Not Measured"}
          </div>
        </div>

        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Question Understanding</span>
            <ScorecardBadge
              measured={hasEval}
              targetMet={(summary?.problem_understanding_percent ?? 0) >= 80}
              ar={ar}
            />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-white">
            {hasEval ? `${summary?.problem_understanding_percent}%` : ar ? "لم يُقَس بعد" : "Not Measured"}
          </div>
        </div>

        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Avg Resolution Time Reduction (Target ≥ 30%)</span>
            <ScorecardBadge
              measured={hasSpeed}
              targetMet={(speedSummary?.avg_time_reduction_percent ?? 0) >= 30}
              ar={ar}
            />
          </div>
          <div className="mt-2 flex items-center gap-2 text-2xl font-extrabold text-[#38BDF8]">
            <Gauge className="h-5 w-5" />
            {hasSpeed ? `${speedSummary?.avg_time_reduction_percent}%` : ar ? "لم يُقَس بعد" : "Not Measured"}
          </div>
        </div>

        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>User Task Completion</span>
            <ScorecardBadge
              measured={hasFb}
              targetMet={(feedbackSummary?.task_completion_rate ?? 0) >= 80}
              ar={ar}
            />
          </div>
          <div className="mt-2 flex items-center gap-2 text-2xl font-extrabold text-white">
            <Users className="h-5 w-5 text-[#38BDF8]" />
            {hasFb ? `${feedbackSummary?.task_completion_rate}%` : ar ? "لم يُقَس بعد" : "Not Measured"}
          </div>
        </div>

        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>User Feedback Responses</span>
            <ScorecardBadge measured={hasFb} targetMet={hasFb} ar={ar} />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-white">
            {hasFb ? `${feedbackSummary?.total_responses} (${feedbackSummary?.avg_time_seconds}s avg)` : "0"}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "baseline", label: ar ? "1. الاختبار الأساسي (10)" : "1. Baseline (10)", icon: Target },
          { id: "extended", label: ar ? "2. الغموض والمرادفات" : "2. Extended Diagnostics", icon: FlaskConical },
          { id: "speed", label: ar ? "3. قياس سرعة الحل" : "3. Speed Benchmark", icon: Gauge },
          { id: "feedback", label: ar ? "4. اختبار المستخدمين" : "4. User Testing Form", icon: ClipboardList },
        ].map((tItem) => {
          const Icon = tItem.icon;
          return (
            <button
              key={tItem.id}
              type="button"
              onClick={() => setTab(tItem.id as typeof tab)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                tab === tItem.id
                  ? "bg-[#2563EB] text-white"
                  : "border border-slate-800 bg-[#111C32] text-slate-300 hover:border-[#38BDF8]/50"
              }`}
            >
              <Icon className="h-4 w-4" />
              {tItem.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Baseline 10 */}
      {tab === "baseline" && (
        isLoading ? (
          <div className="card-surface h-64 animate-pulse p-6" />
        ) : summary?.has_run && summary.results.length > 0 ? (
          <div className="space-y-4">
            {summary.results.map((r, idx) => (
              <div key={r.id} className="card-surface space-y-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#2563EB]/20 text-xs font-bold text-[#38BDF8]">
                      {idx + 1}
                    </span>
                    <div>
                      <h3 className="text-sm font-bold text-white">{r.question_text}</h3>
                      <p className="mt-1 text-xs text-slate-400">
                        {r.match_details} • {r.response_time_ms} ms
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-300">
                      {Math.round(r.top_similarity_score * 100)}%
                    </span>
                    {r.is_correct ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {ar ? "نجاح" : "Pass"}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/15 px-3 py-1 text-xs font-semibold text-rose-300">
                        <XCircle className="h-3.5 w-3.5" />
                        {ar ? "إخفاق" : "Fail"}
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-xl border border-slate-800 bg-[#0B1120]/70 p-3">
                    <div className="mb-1 text-[11px] font-semibold text-slate-400">
                      {ar ? "الإجابة المرجعية:" : "Reference Answer:"}
                    </div>
                    <p className="text-xs leading-relaxed text-slate-200">{r.reference_answer}</p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0B1120]/70 p-3">
                    <div className="mb-1 text-[11px] font-semibold text-[#38BDF8]">
                      {ar ? "الإجابة المسترجعة من النظام:" : "System Retrieved Answer:"}
                    </div>
                    <p className="text-xs leading-relaxed text-slate-200">{r.system_answer}</p>
                    {r.retrieved_titles.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {r.retrieved_titles.map((t, i) => (
                          <span key={i} className="rounded-md bg-[#2563EB]/15 px-2 py-0.5 text-[11px] text-[#38BDF8]">
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="card-surface overflow-hidden">
            <div className="border-b border-slate-800 px-5 py-3.5 text-sm font-bold text-white">
              {ar ? "الأسئلة المرجعية الأساسية (10 حالات) — اضغط تشغيل الاختبار الأساسي أعلاه" : "10 Baseline Benchmark Questions"}
            </div>
            <div className="divide-y divide-slate-800/80">
              {questions.map((q, i) => (
                <div key={q.id} className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-white">
                      {i + 1}. {q.question_text}
                    </span>
                    <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                      {q.category}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {ar ? "الإجابة المرجعية: " : "Reference: "}
                    {q.reference_answer}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )
      )}

      {/* TAB 2: Extended Diagnostics */}
      {tab === "extended" && (
        <div className="card-surface space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-white">
                {ar
                  ? "اختبار المرادفات العامية، الأسئلة الغامضة، تشابه المشكلات، ومنع الهلوسة"
                  : "Colloquial Synonyms, Ambiguity Detection, Disambiguation & Refusal Suite"}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                {ar
                  ? "يتحقق من جودة الفهم عند اختلاف الصياغة وعدم الخلط بين المشكلات المتقاربة."
                  : "Tests robustness across rephrased, non-technical, ambiguous, and out-of-scope inputs."}
              </p>
            </div>
            <button
              type="button"
              disabled={extendedMut.isPending}
              onClick={() => extendedMut.mutate()}
              className="btn-primary text-xs"
            >
              <Play className="h-4 w-4" />
              {extendedMut.isPending ? (ar ? "جاري الاختبار..." : "Running...") : ar ? "تشغيل الاختبار الموسع" : "Run Extended Suite"}
            </button>
          </div>

          {extendedData && (
            <div className="space-y-3">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 px-4 py-2.5 text-sm font-bold text-emerald-300">
                {ar
                  ? `النتيجة: ${extendedData.passed_cases} / ${extendedData.total_cases} (${extendedData.pass_rate_percent}%)`
                  : `Result: ${extendedData.passed_cases} / ${extendedData.total_cases} (${extendedData.pass_rate_percent}%)`}
              </div>
              {extendedData.cases.map((c, idx) => (
                <div key={idx} className="rounded-xl border border-slate-800 bg-[#0B1120]/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white">{c.case_name}</span>
                    {c.passed ? (
                      <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                        Pass
                      </span>
                    ) : (
                      <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-300">
                        Fail
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-300">{c.query}</p>
                  <p className="mt-1 text-xs text-[#38BDF8]">{c.details}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Resolution Speed Comparison */}
      {tab === "speed" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              speedMut.mutate();
            }}
            className="card-surface space-y-3 p-5 lg:col-span-5"
          >
            <h2 className="text-sm font-bold text-white">
              {ar ? "تسجيل مقارنة سرعة الوصول للحل" : "Run Speed Benchmark Comparison"}
            </h2>
            <p className="text-xs text-slate-400">
              {ar
                ? "أدخل زمن البحث اليدوي التقليدي بالثواني وسيقوم النظام بقياس زمن HUMAN MEMORY AI فعليًا وحساب نسبة تقليل الوقت."
                : "Enter manual search duration in seconds; the backend times live AI retrieval and computes % time reduction."}
            </p>
            <div>
              <label className="mb-1 block text-xs text-slate-300">{ar ? "عنوان الحالة" : "Case Title"}</label>
              <input
                required
                value={speedForm.case_title}
                onChange={(e) => setSpeedForm({ ...speedForm, case_title: e.target.value })}
                className="input-dark"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">{ar ? "السؤال الاختباري" : "Test Query"}</label>
              <input
                required
                value={speedForm.question_text}
                onChange={(e) => setSpeedForm({ ...speedForm, question_text: e.target.value })}
                className="input-dark"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">
                {ar ? "متوسط الزمن بالبحث التقليدي (ثانية)" : "Traditional Manual Time (seconds)"}
              </label>
              <input
                type="number"
                min={5}
                required
                value={speedForm.traditional_seconds}
                onChange={(e) => setSpeedForm({ ...speedForm, traditional_seconds: Number(e.target.value) })}
                className="input-dark"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">{ar ? "ملاحظات المقارنة" : "Notes"}</label>
              <input
                value={speedForm.notes}
                onChange={(e) => setSpeedForm({ ...speedForm, notes: e.target.value })}
                className="input-dark"
              />
            </div>
            <button type="submit" disabled={speedMut.isPending} className="btn-primary w-full text-xs">
              <Gauge className="h-4 w-4" />
              {speedMut.isPending ? (ar ? "جاري القياس..." : "Measuring...") : ar ? "قياس زمن النظام وحفظ المقارنة" : "Measure & Record"}
            </button>
          </form>

          <div className="card-surface space-y-3 p-5 lg:col-span-7">
            <h2 className="text-sm font-bold text-white">
              {ar ? "سجل المقارنات المقاسة فعليًا" : "Recorded Speed Benchmarks"}
            </h2>
            {!speedSummary?.has_measurements ? (
              <p className="text-xs text-slate-400">
                {ar ? "لم تُسجل مقارنات بعد — شغّل القياس من النموذج المجاور." : "No measurements recorded yet."}
              </p>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-800 bg-[#0B1120] p-3 text-center text-xs">
                  <div>
                    <div className="text-slate-400">{ar ? "التقليدي" : "Traditional Avg"}</div>
                    <div className="mt-1 font-bold text-amber-300">{speedSummary.avg_traditional_seconds}s</div>
                  </div>
                  <div>
                    <div className="text-slate-400">HUMAN MEMORY AI</div>
                    <div className="mt-1 font-bold text-emerald-300">{speedSummary.avg_ai_seconds}s</div>
                  </div>
                  <div>
                    <div className="text-slate-400">{ar ? "نسبة تقليل الوقت" : "Time Saved"}</div>
                    <div className="mt-1 font-bold text-[#38BDF8]">{speedSummary.avg_time_reduction_percent}%</div>
                  </div>
                </div>

                {speedSummary.items.map((item) => (
                  <div key={item.id} className="rounded-xl border border-slate-800 bg-[#0B1120]/70 p-3 text-xs">
                    <div className="flex items-center justify-between font-bold text-white">
                      <span>{item.case_title}</span>
                      <span className="text-emerald-400">-{item.time_reduction_percent}%</span>
                    </div>
                    <div className="mt-1 text-slate-400">
                      {ar ? `تقليدي: ${item.traditional_seconds}ث مقابل النظام: ${item.ai_seconds}ث` : `${item.traditional_seconds}s vs ${item.ai_seconds}s`}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: User Testing Survey */}
      {tab === "feedback" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              fbMut.mutate();
            }}
            className="card-surface space-y-3 p-5 lg:col-span-5"
          >
            <h2 className="text-sm font-bold text-white">
              {ar ? "نموذج اختبار المستخدمين (User Testing)" : "User Testing Evaluation Form"}
            </h2>
            <div>
              <label className="mb-1 block text-xs text-slate-300">{ar ? "اسم المختبِر" : "Tester Name"}</label>
              <input
                required
                value={fbForm.tester_name}
                onChange={(e) => setFbForm({ ...fbForm, tester_name: e.target.value })}
                className="input-dark"
                placeholder={ar ? "مثال: صالح بن وهلان" : "Tester name"}
              />
            </div>

            <div className="space-y-2 rounded-xl border border-slate-800 bg-[#0B1120]/70 p-3 text-xs text-slate-200">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={fbForm.task_completed}
                  onChange={(e) => setFbForm({ ...fbForm, task_completed: e.target.checked })}
                />
                {ar ? "هل استطعت إكمال المهمة؟" : "Were you able to complete the task?"}
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={fbForm.found_solution}
                  onChange={(e) => setFbForm({ ...fbForm, found_solution: e.target.checked })}
                />
                {ar ? "هل وجدت الحل المناسب؟" : "Did you find the right solution?"}
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={fbForm.question_formulation_easy}
                  onChange={(e) => setFbForm({ ...fbForm, question_formulation_easy: e.target.checked })}
                />
                {ar ? "هل كانت صياغة السؤال سهلة؟" : "Was formulating the question easy?"}
              </label>
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-300">
                {ar ? "كم استغرق الوصول إلى الحل (ثانية)؟" : "Time to solution (seconds)"}
              </label>
              <input
                type="number"
                min={1}
                value={fbForm.time_to_solution_seconds}
                onChange={(e) => setFbForm({ ...fbForm, time_to_solution_seconds: Number(e.target.value) })}
                className="input-dark"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-300">{ar ? "ما الصعوبة التي واجهتها؟" : "Difficulties faced"}</label>
              <textarea
                rows={2}
                value={fbForm.difficulty_faced}
                onChange={(e) => setFbForm({ ...fbForm, difficulty_faced: e.target.value })}
                className="input-dark"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-300">{ar ? "ما التحسين الذي تقترحه؟" : "Suggested improvement"}</label>
              <textarea
                rows={2}
                value={fbForm.suggested_improvement}
                onChange={(e) => setFbForm({ ...fbForm, suggested_improvement: e.target.value })}
                className="input-dark"
              />
            </div>

            <button type="submit" disabled={fbMut.isPending} className="btn-primary w-full text-xs">
              {ar ? "حفظ نتائج اختبار المستخدم" : "Save User Feedback"}
            </button>
          </form>

          <div className="card-surface space-y-3 p-5 lg:col-span-7">
            <h2 className="text-sm font-bold text-white">
              {ar ? "ملاحظات ونتائج اختبارات المستخدمين" : "Recorded User Testing Results"}
            </h2>
            {!hasFb ? (
              <p className="text-xs text-slate-400">
                {ar ? "لم تُسجل استجابات مستخدمين بعد." : "No user testing feedback submitted yet."}
              </p>
            ) : (
              <div className="space-y-2.5">
                {feedbackSummary!.items.map((item) => (
                  <div key={item.id} className="rounded-xl border border-slate-800 bg-[#0B1120]/70 p-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-white">{item.tester_name}</span>
                      <span className="text-[#38BDF8]">{item.time_to_solution_seconds}s</span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-slate-300">
                      <span>{item.task_completed ? "✓ أكمل المهمة" : "✗ لم يكمل"}</span>
                      <span>•</span>
                      <span>{item.found_solution ? "✓ وجد الحل" : "✗ لم يجد الحل"}</span>
                      <span>•</span>
                      <span>{item.question_formulation_easy ? "✓ صياغة سهلة" : "✗ صعوبة بالصياغة"}</span>
                    </div>
                    {item.difficulty_faced && (
                      <p className="mt-1.5 text-amber-200">{ar ? "الصعوبة: " : "Difficulty: "}{item.difficulty_faced}</p>
                    )}
                    {item.suggested_improvement && (
                      <p className="mt-1 text-slate-300">{ar ? "المقترح: " : "Suggestion: "}{item.suggested_improvement}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
