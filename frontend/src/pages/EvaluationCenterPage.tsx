import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  CheckCircle2,
  Play,
  Target,
  XCircle,
} from "lucide-react";
import { api } from "@/services/api";
import { useLanguage } from "@/contexts/LanguageContext";
import { useToast } from "@/contexts/ToastContext";

export function EvaluationCenterPage() {
  const { lang } = useLanguage();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const ar = lang === "ar";

  const { data: questions = [] } = useQuery({
    queryKey: ["eval-questions"],
    queryFn: api.getEvaluationQuestions,
  });

  const { data: summary, isLoading } = useQuery({
    queryKey: ["eval-results"],
    queryFn: api.getEvaluationResults,
  });

  const runMut = useMutation({
    mutationFn: api.runEvaluation,
    onSuccess: (data) => {
      queryClient.setQueryData(["eval-results"], data);
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      notify(
        ar
          ? `اكتمل التقييم: ${data.correct_count}/${data.total_questions} (${data.accuracy_percent}%)`
          : `Evaluation complete: ${data.correct_count}/${data.total_questions} (${data.accuracy_percent}%)`,
        "success"
      );
    },
    onError: (e) => notify((e as Error).message, "error"),
  });

  return (
    <div className="space-y-6">
      <div className="card-surface flex flex-wrap items-center justify-between gap-4 border-[#2563EB]/40 p-6">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold text-white">
            <Activity className="h-6 w-6 text-[#38BDF8]" />
            {ar ? "مركز تقييم دقة الاسترجاع (Evaluation Center)" : "Evaluation Center"}
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            {ar
              ? "اختبر دقة استرجاع النظام وتوثيقه عبر 10 أسئلة مرجعية مرتبطة بالتجارب المعتمدة. لا تُحسب أي نسبة نجاح قبل التنفيذ الفعلي."
              : "Benchmark retrieval & grounding across 10 reference questions. Accuracy is computed only after an actual run."}
          </p>
        </div>

        <button
          type="button"
          disabled={runMut.isPending}
          onClick={() => runMut.mutate()}
          className="btn-primary px-5 py-3"
        >
          <Play className="h-4 w-4" />
          {runMut.isPending
            ? ar ? "جاري تشغيل الاختبار..." : "Running Benchmark..."
            : ar ? "تشغيل التقييم الآن" : "Run Evaluation Now"}
        </button>
      </div>

      {/* Metrics Strip */}
      <div className="grid gap-4 sm:grid-cols-4">
        <div className="card-surface p-4">
          <div className="text-xs text-slate-400">{ar ? "الأسئلة الاختبارية" : "Test Questions"}</div>
          <div className="mt-2 text-2xl font-extrabold text-white">
            {summary?.total_questions ?? questions.length}
          </div>
        </div>
        <div className="card-surface p-4">
          <div className="text-xs text-slate-400">{ar ? "الإجابات الصحيحة" : "Correct Answers"}</div>
          <div className="mt-2 text-2xl font-extrabold text-emerald-400">
            {summary?.has_run ? summary.correct_count : "—"}
          </div>
        </div>
        <div className="card-surface p-4">
          <div className="text-xs text-slate-400">{ar ? "الإجابات غير الصحيحة" : "Incorrect Answers"}</div>
          <div className="mt-2 text-2xl font-extrabold text-rose-400">
            {summary?.has_run ? summary.incorrect_count : "—"}
          </div>
        </div>
        <div className="card-surface p-4">
          <div className="text-xs text-slate-400">{ar ? "دقة الاسترجاع الفعلية" : "Measured Retrieval Accuracy"}</div>
          <div className="mt-2 flex items-center gap-2 text-2xl font-extrabold text-[#38BDF8]">
            <Target className="h-5 w-5" />
            {summary?.has_run && summary.accuracy_percent !== null
              ? `${summary.accuracy_percent}%`
              : ar ? "لم يُنفذ بعد" : "Not Run"}
          </div>
        </div>
      </div>

      {/* Results OR Unrun Question Set */}
      {isLoading ? (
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
                    <p className="mt-1 text-xs text-slate-400">{r.match_details}</p>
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
                        <span
                          key={i}
                          className="rounded-md bg-[#2563EB]/15 px-2 py-0.5 text-[11px] text-[#38BDF8]"
                        >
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
            {ar ? "مجموعة الأسئلة الاختبارية الجاهزة (اضغط تشغيل التقييم للقياس الفعلي)" : "Prepared Benchmark Questions (Run evaluation to measure accuracy)"}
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
      )}
    </div>
  );
}
