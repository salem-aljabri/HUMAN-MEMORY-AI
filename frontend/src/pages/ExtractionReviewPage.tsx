import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Cpu,
  Edit3,
  FileEdit,
  History,
  RefreshCw,
  Save,
  XCircle,
} from "lucide-react";
import { api } from "@/services/api";
import { useLanguage } from "@/contexts/LanguageContext";
import { useToast } from "@/contexts/ToastContext";
import { KnowledgeCardView } from "@/components/KnowledgeCardView";
import { StatusBadge, SyntheticBadge } from "@/components/StatusBadge";

export function ExtractionReviewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { lang } = useLanguage();
  const { notify } = useToast();
  const ar = lang === "ar";

  const { data: experiences = [], isLoading } = useQuery({
    queryKey: ["experiences-all"],
    queryFn: () => api.listExperiences(),
  });

  const selected =
    experiences.find((e) => e.id === id) ||
    experiences.find((e) => e.status !== "approved") ||
    experiences[0];

  const { data: revisions = [] } = useQuery({
    queryKey: ["experience-revisions", selected?.id],
    queryFn: () => api.getExperienceRevisions(selected!.id),
    enabled: Boolean(selected?.id),
  });

  const [editing, setEditing] = useState(false);
  const [notes, setNotes] = useState("");
  const [form, setForm] = useState({
    problem: "",
    context: "",
    root_cause: "",
    symptoms: "",
    tools: "",
    solution_steps: "",
    outcome: "",
    lessons_learned: "",
    warnings: "",
    missing_information: "",
    keywords: "",
  });

  useEffect(() => {
    if (selected?.extracted_knowledge) {
      const ek = selected.extracted_knowledge;
      setForm({
        problem: ek.problem,
        context: ek.context || "",
        root_cause: ek.root_cause,
        symptoms: (ek.symptoms || []).join("\n"),
        tools: (ek.tools || []).join(", "),
        solution_steps: (ek.solution_steps || []).join("\n"),
        outcome: ek.outcome,
        lessons_learned: (ek.lessons_learned || []).join("\n"),
        warnings: (ek.warnings || []).join("\n"),
        missing_information: (ek.missing_information || []).join("\n"),
        keywords: (ek.keywords || []).join(", "),
      });
      setNotes(ek.review_notes || "");
      setEditing(false);
    }
  }, [selected?.id, selected?.extracted_knowledge?.version]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["experiences-all"] });
    queryClient.invalidateQueries({ queryKey: ["experience-revisions", selected?.id] });
    queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
    queryClient.invalidateQueries({ queryKey: ["knowledge-search"] });
  };

  const approveMut = useMutation({
    mutationFn: () => api.approveExperience(selected!.id, notes),
    onSuccess: () => {
      invalidate();
      notify(ar ? "تم اعتماد الخبرة وإضافتها للذاكرة المعرفية" : "Experience approved!", "success");
    },
    onError: (e) => notify((e as Error).message, "error"),
  });

  const rejectMut = useMutation({
    mutationFn: () => api.rejectExperience(selected!.id, notes),
    onSuccess: () => {
      invalidate();
      notify(ar ? "تم رفض الاستخلاص" : "Extraction rejected", "info");
    },
    onError: (e) => notify((e as Error).message, "error"),
  });

  const draftMut = useMutation({
    mutationFn: () => api.saveExperienceDraft(selected!.id, notes),
    onSuccess: () => {
      invalidate();
      notify(ar ? "تم حفظ التجربة كمسودة" : "Saved as draft", "info");
    },
    onError: (e) => notify((e as Error).message, "error"),
  });

  const reanalyzeMut = useMutation({
    mutationFn: () => api.extractKnowledge(selected!.id),
    onSuccess: () => {
      invalidate();
      notify(ar ? "تمت إعادة تحليل الخبرة بالذكاء الاصطناعي" : "Re-analysis complete", "success");
    },
    onError: (e) => notify((e as Error).message, "error"),
  });

  const saveEditMut = useMutation({
    mutationFn: () =>
      api.updateExtractedKnowledge(selected!.id, {
        problem: form.problem,
        context: form.context,
        root_cause: form.root_cause,
        symptoms: form.symptoms.split("\n").map((s) => s.trim()).filter(Boolean),
        tools: form.tools.split(/[,،]+/).map((s) => s.trim()).filter(Boolean),
        solution_steps: form.solution_steps.split("\n").map((s) => s.trim()).filter(Boolean),
        outcome: form.outcome,
        lessons_learned: form.lessons_learned.split("\n").map((s) => s.trim()).filter(Boolean),
        warnings: form.warnings.split("\n").map((s) => s.trim()).filter(Boolean),
        missing_information: form.missing_information.split("\n").map((s) => s.trim()).filter(Boolean),
        keywords: form.keywords.split(/[,،]+/).map((s) => s.trim()).filter(Boolean),
        review_notes: notes,
      }),
    onSuccess: () => {
      setEditing(false);
      invalidate();
      notify(ar ? "تم حفظ التعديلات وتسجيلها في سجل المراجعات" : "Knowledge card updated & logged", "success");
    },
    onError: (e) => notify((e as Error).message, "error"),
  });

  if (isLoading) {
    return <div className="card-surface h-64 animate-pulse p-6" />;
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left Queue List */}
      <div className="card-surface space-y-3 p-4 lg:col-span-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h2 className="text-sm font-bold text-white">
            {ar ? "سجل الخبرات للمراجعة البشرية" : "Human Review Queue"}
          </h2>
          <span className="rounded-full bg-[#2563EB]/20 px-2.5 py-0.5 text-xs font-bold text-[#38BDF8]">
            {experiences.length}
          </span>
        </div>

        <div className="max-h-[68vh] space-y-2 overflow-y-auto pe-1">
          {experiences.map((exp) => (
            <button
              key={exp.id}
              type="button"
              onClick={() => navigate(`/extraction/${exp.id}`)}
              className={`w-full rounded-xl border p-3 text-start transition ${
                selected?.id === exp.id
                  ? "border-[#38BDF8] bg-[#182745]"
                  : "border-slate-800 bg-[#0B1120]/70 hover:border-slate-700"
              }`}
            >
              <div className="line-clamp-2 text-xs font-semibold text-white">{exp.title}</div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400">{exp.expert_name}</span>
                <StatusBadge status={exp.status} />
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Right Extraction & Human Review */}
      <div className="space-y-5 lg:col-span-8">
        {!selected ? (
          <div className="card-surface p-8 text-center text-sm text-slate-400">
            {ar ? "لا توجد خبرات محددة." : "No experience selected."}
          </div>
        ) : (
          <>
            <div className="card-surface p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={selected.status} />
                    {selected.is_demo_synthetic && <SyntheticBadge />}
                  </div>
                  <h1 className="mt-2 text-xl font-extrabold text-white">{selected.title}</h1>
                  <p className="mt-1 text-xs text-slate-400">
                    {selected.expert_name} • {ar ? selected.department_name_ar : selected.department_name_en} • {selected.problem_type}
                  </p>
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-slate-800 bg-[#0B1120]/80 p-3.5">
                <div className="mb-1 text-xs font-semibold text-slate-400">
                  {ar ? "السرد الأصلي للخبرة (محفوظ ولا يُحذف عند التعديل):" : "Original Expert Narrative (Preserved):"}
                </div>
                <p className="text-sm leading-relaxed text-slate-200">{selected.raw_description}</p>
              </div>

              {/* Action Toolbar */}
              <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-800 pt-4">
                <button
                  type="button"
                  disabled={approveMut.isPending}
                  onClick={() => approveMut.mutate()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {ar ? "اعتماد الخبرة" : "Approve Experience"}
                </button>

                <button
                  type="button"
                  onClick={() => setEditing((v) => !v)}
                  className="btn-secondary py-2 text-xs"
                >
                  <Edit3 className="h-4 w-4 text-[#38BDF8]" />
                  {editing ? (ar ? "إلغاء التعديل" : "Cancel Edit") : ar ? "تعديل المعلومات" : "Edit Info"}
                </button>

                <button
                  type="button"
                  disabled={reanalyzeMut.isPending}
                  onClick={() => reanalyzeMut.mutate()}
                  className="btn-secondary py-2 text-xs"
                >
                  <RefreshCw className={`h-4 w-4 text-[#38BDF8] ${reanalyzeMut.isPending ? "animate-spin" : ""}`} />
                  {ar ? "إعادة التحليل" : "Re-analyze"}
                </button>

                <button
                  type="button"
                  disabled={draftMut.isPending}
                  onClick={() => draftMut.mutate()}
                  className="btn-secondary py-2 text-xs"
                >
                  <FileEdit className="h-4 w-4 text-slate-300" />
                  {ar ? "حفظ كمسودة" : "Save as Draft"}
                </button>

                <button
                  type="button"
                  disabled={rejectMut.isPending}
                  onClick={() => rejectMut.mutate()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-950/40 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-900/50"
                >
                  <XCircle className="h-4 w-4" />
                  {ar ? "رفض الاستخلاص" : "Reject Extraction"}
                </button>
              </div>
            </div>

            {/* Editable Form OR Read Card */}
            <div className="card-surface p-5">
              {editing ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <span className="text-sm font-bold text-white">
                      {ar ? "تعديل بطاقة المعرفة المستخلصة" : "Edit Extracted Knowledge Card"}
                    </span>
                    <button
                      type="button"
                      disabled={saveEditMut.isPending}
                      onClick={() => saveEditMut.mutate()}
                      className="btn-primary py-2 text-xs"
                    >
                      <Save className="h-4 w-4" />
                      {ar ? "حفظ التعديلات" : "Save Changes"}
                    </button>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs text-slate-300">Problem</label>
                      <textarea rows={3} value={form.problem} onChange={(e) => setForm({ ...form, problem: e.target.value })} className="input-dark" />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-300">Root Cause</label>
                      <textarea rows={3} value={form.root_cause} onChange={(e) => setForm({ ...form, root_cause: e.target.value })} className="input-dark" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs text-slate-300">Context & Conditions</label>
                      <input value={form.context} onChange={(e) => setForm({ ...form, context: e.target.value })} className="input-dark" />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-300">Symptoms (one per line)</label>
                      <textarea rows={3} value={form.symptoms} onChange={(e) => setForm({ ...form, symptoms: e.target.value })} className="input-dark" />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-300">Tools (comma separated)</label>
                      <textarea rows={3} value={form.tools} onChange={(e) => setForm({ ...form, tools: e.target.value })} className="input-dark" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs text-slate-300">Solution Steps (one per line)</label>
                      <textarea rows={4} value={form.solution_steps} onChange={(e) => setForm({ ...form, solution_steps: e.target.value })} className="input-dark" />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-300">Outcome</label>
                      <textarea rows={2} value={form.outcome} onChange={(e) => setForm({ ...form, outcome: e.target.value })} className="input-dark" />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-300">Warnings (one per line)</label>
                      <textarea rows={2} value={form.warnings} onChange={(e) => setForm({ ...form, warnings: e.target.value })} className="input-dark" />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-300">Lessons Learned (one per line)</label>
                      <textarea rows={2} value={form.lessons_learned} onChange={(e) => setForm({ ...form, lessons_learned: e.target.value })} className="input-dark" />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-300">Missing Information (one per line)</label>
                      <textarea rows={2} value={form.missing_information} onChange={(e) => setForm({ ...form, missing_information: e.target.value })} className="input-dark" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs text-slate-300">Keywords (comma separated)</label>
                      <input value={form.keywords} onChange={(e) => setForm({ ...form, keywords: e.target.value })} className="input-dark" />
                    </div>
                  </div>
                </div>
              ) : selected.extracted_knowledge ? (
                <KnowledgeCardView knowledge={selected.extracted_knowledge} />
              ) : (
                <div className="p-6 text-center text-sm text-slate-400">
                  <Cpu className="mx-auto mb-2 h-6 w-6 text-[#38BDF8]" />
                  {ar ? "لم يتم استخلاص هذه التجربة بعد — اضغط إعادة التحليل." : "No extraction yet — click Re-analyze."}
                </div>
              )}
            </div>

            {/* Revision History (Phase 6) */}
            <div className="card-surface p-5">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
                <History className="h-4 w-4 text-[#38BDF8]" />
                {ar ? "سجل المراجعات والتعديلات (Revision History)" : "Knowledge Revision History"}
              </h3>
              {revisions.length === 0 ? (
                <p className="text-xs text-slate-400">{ar ? "لا توجد تعديلات مسجلة بعد." : "No revisions recorded yet."}</p>
              ) : (
                <div className="space-y-2">
                  {revisions.map((rev) => (
                    <div
                      key={rev.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0B1120]/70 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-[#2563EB]/20 px-2 py-0.5 font-mono text-[#38BDF8]">
                          v{rev.version}
                        </span>
                        <span className="font-semibold text-white">{rev.action}</span>
                        <span className="text-slate-400">• {rev.notes}</span>
                      </div>
                      <div className="text-[11px] text-slate-400" dir="ltr">
                        {rev.editor_email} • {new Date(rev.created_at).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
