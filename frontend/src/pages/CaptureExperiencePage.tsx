import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Square,
  Upload,
  Wand2,
} from "lucide-react";
import { api } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useToast } from "@/contexts/ToastContext";
import type { CompletenessCheckResult } from "@/types";

export function CaptureExperiencePage() {
  const { user } = useAuth();
  const { lang } = useLanguage();
  const { notify } = useToast();
  const navigate = useNavigate();
  const ar = lang === "ar";

  const { data: departments = [] } = useQuery({
    queryKey: ["departments"],
    queryFn: api.getDepartments,
  });

  const [mode, setMode] = useState<"text" | "voice">("text");
  const [title, setTitle] = useState("");
  const [expertName, setExpertName] = useState(user?.full_name || "");
  const [departmentId, setDepartmentId] = useState("");
  const [problemType, setProblemType] = useState("");
  const [rawDescription, setRawDescription] = useState("");
  const [symptomsRaw, setSymptomsRaw] = useState("");
  const [incidentContext, setIncidentContext] = useState("");
  const [possibleCauses, setPossibleCauses] = useState("");
  const [toolsText, setToolsText] = useState("");
  const [solutionStepsRaw, setSolutionStepsRaw] = useState("");
  const [finalOutcome, setFinalOutcome] = useState("");
  const [lessonsLearned, setLessonsLearned] = useState("");
  const [warningsRaw, setWarningsRaw] = useState("");
  const [keywordsText, setKeywordsText] = useState("");
  const [unknownFields, setUnknownFields] = useState<string[]>([]);
  const [completeness, setCompleteness] = useState<CompletenessCheckResult | null>(null);

  // Voice recording & transcription state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [audioTranscript, setAudioTranscript] = useState("");
  const [transcribeNotice, setTranscribeNotice] = useState("");
  const [transcribing, setTranscribing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!departmentId && departments.length > 0) {
      setDepartmentId(departments[0].id);
    }
  }, [departments, departmentId]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  const toggleUnknown = (fieldKey: string) => {
    setUnknownFields((prev) =>
      prev.includes(fieldKey) ? prev.filter((k) => k !== fieldKey) : [...prev, fieldKey]
    );
  };

  const runCompletenessCheck = async () => {
    try {
      const res = await api.checkCompleteness({
        raw_description: rawDescription,
        symptoms_raw: symptomsRaw,
        incident_context: incidentContext,
        possible_causes: possibleCauses,
        solution_steps_raw: solutionStepsRaw,
        final_outcome: finalOutcome,
        warnings_raw: warningsRaw,
        unknown_fields: unknownFields,
      });
      setCompleteness(res);
    } catch (err) {
      notify((err as Error).message, "error");
    }
  };

  const prefillSample = () => {
    setTitle("توقف حساس التدفق في خط التبريد الثانوي بسبب تراكم الأملاح");
    setProblemType("عطل أجهزة قياس وتبريد");
    setRawDescription(
      "لاحظنا توقف قراءة حساس التدفق في خط التبريد الثانوي وإطلاق إنذار توقف الضخ رغم استمرار عمل المضخة. تبين وجود ترسبات أملاح كلسية على ريشة الحساس الميكانيكية."
    );
    setSymptomsRaw("إنذار توقف الضخ الكاذب\nتوقف قراءة التدفق على الشاشة");
    setIncidentContext("أثناء التشغيل الصيفي المستمر مع ارتفاع نسبة عسر المياه");
    setPossibleCauses("تراكم أملاح وترسبات كلسية في خط التبريد لعدم وجود فلتر قبل حساس التدفق.");
    setToolsText("مفاتيح فك، محلول إزالة تكلسات، ملتميتر، حساس تدفق احتياطي");
    setSolutionStepsRaw(
      "1. عزل خط التبريد الفرعي وإيقاف المضخة.\n2. فك حساس التدفق وتنظيف الريشة بمحلول إزالة التكلسات.\n3. التحقق من استجابة الإشارة بالملتميتر وإعادة التركيب."
    );
    setFinalOutcome("عادت قراءة التدفق للانتظام وتوقف الإنذار الكاذب.");
    setLessonsLearned("تنظيف حساسات التدفق كل 3 أشهر وتجنب استخدام أدوات حادة على ريشة الحساس.");
    setWarningsRaw("لا تستخدم أداة معدنية حادة لتنظيف ريشة الحساس حتى لا يتلف المستشعر المغناطيسي.");
    setKeywordsText("حساس التدفق, التبريد, تكلسات, صيانة");
    setUnknownFields([]);
    setCompleteness(null);
  };

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      notify(
        ar ? "المتصفح لا يدعم التسجيل المباشر — يمكنك رفع ملف صوتي." : "Microphone not supported; upload an audio file instead.",
        "error"
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const file = new File([blob], "expert-voice-note.webm", { type: "audio/webm" });
        await handleUploadAudio(file, recordSeconds);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordSeconds(0);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      notify(
        ar ? "تعذر الوصول للميكروفون. يمكنك رفع ملف صوتي بديلًا." : "Microphone access denied. You can upload an audio file.",
        "error"
      );
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
    mediaRecorderRef.current?.stop();
  };

  const handleUploadAudio = async (file: File, durationSec?: number) => {
    setTranscribing(true);
    try {
      const res = await api.transcribeAudio(file, durationSec);
      setAudioTranscript(res.transcript);
      setTranscribeNotice(res.notice);
      if (!rawDescription.trim()) {
        setRawDescription(res.transcript);
      }
      notify(ar ? "تم تحويل التسجيل الصوتي إلى نص قابل للتعديل" : "Audio transcribed cleanly", "success");
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setTranscribing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!departmentId) return;
    setSubmitting(true);
    try {
      const created = await api.createExperience({
        title,
        expert_name: expertName,
        department_id: departmentId,
        problem_type: problemType,
        raw_description: rawDescription,
        symptoms_raw: symptomsRaw,
        incident_context: incidentContext,
        possible_causes: possibleCauses,
        tools_used: toolsText
          .split(/[,،]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        solution_steps_raw: solutionStepsRaw,
        final_outcome: finalOutcome,
        lessons_learned: lessonsLearned,
        warnings_raw: warningsRaw,
        unknown_fields: unknownFields,
        keywords: keywordsText
          .split(/[,،]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        capture_method: mode,
        audio_transcript: mode === "voice" ? audioTranscript : undefined,
        audio_duration_seconds: mode === "voice" && recordSeconds > 0 ? recordSeconds : undefined,
        auto_extract: true,
      });
      notify(
        ar ? "تم تسجيل التجربة واستخلاص المعرفة بانتظار المراجعة" : "Experience captured and extracted for review",
        "success"
      );
      navigate(`/extraction/${created.id}`);
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const formatTimer = (sec: number) => {
    const m = String(Math.floor(sec / 60)).padStart(2, "0");
    const s = String(sec % 60).padStart(2, "0");
    return `${m}:${s}`;
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-white">
            {ar ? "تسجيل خبرة عملية متكاملة" : "Capture Expert Experience"}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {ar
              ? "سجّل المشكلة والأعراض والظروف والحل والتحذيرات مع إمكانية فحص اكتمال المعرفة قبل الاستخلاص."
              : "Record problem, symptoms, context, solution, and warnings with completeness validation."}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={runCompletenessCheck} className="btn-secondary text-xs">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            {ar ? "فحص اكتمال المعرفة" : "Check Completeness"}
          </button>
          <button type="button" onClick={prefillSample} className="btn-secondary text-xs">
            <Wand2 className="h-4 w-4 text-[#38BDF8]" />
            {ar ? "تعبئة مثال تجريبي" : "Fill Sample"}
          </button>
        </div>
      </div>

      {/* Completeness Guidance Banner (Phase 5.2) */}
      {completeness && (
        <div
          className={`rounded-2xl border p-4 text-xs ${
            completeness.is_complete
              ? "border-emerald-500/40 bg-emerald-950/20 text-emerald-200"
              : "border-amber-500/40 bg-amber-950/25 text-amber-200"
          }`}
        >
          <div className="flex items-center justify-between gap-2 font-bold">
            <span className="flex items-center gap-1.5">
              {completeness.is_complete ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              ) : (
                <AlertCircle className="h-4 w-4 text-amber-400" />
              )}
              {ar
                ? `نسبة اكتمال تفاصيل الخبرة: ${Math.round(completeness.completeness_score * 100)}%`
                : `Completeness Score: ${Math.round(completeness.completeness_score * 100)}%`}
            </span>
          </div>
          {!completeness.is_complete && (
            <ul className="mt-2 space-y-1 text-amber-100">
              {completeness.missing_prompts.map((msg, idx) => (
                <li key={idx}>• {msg}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-800 bg-[#111C32] p-2">
        <button
          type="button"
          onClick={() => setMode("text")}
          className={`flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition ${
            mode === "text" ? "bg-[#2563EB] text-white" : "text-slate-300 hover:bg-[#182745]"
          }`}
        >
          <FileText className="h-4 w-4" />
          {ar ? "1. الإدخال النصي المنظم" : "1. Text Capture"}
        </button>
        <button
          type="button"
          onClick={() => setMode("voice")}
          className={`flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition ${
            mode === "voice" ? "bg-[#2563EB] text-white" : "text-slate-300 hover:bg-[#182745]"
          }`}
        >
          <Mic className="h-4 w-4" />
          {ar ? "2. التسجيل أو الرفع الصوتي" : "2. Voice Recording / Upload"}
        </button>
      </div>

      {/* Voice Panel */}
      {mode === "voice" && (
        <div className="card-surface space-y-4 border-[#38BDF8]/30 p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {!isRecording ? (
                <button type="button" onClick={startRecording} className="btn-primary">
                  <Mic className="h-4 w-4" />
                  {ar ? "بدء التسجيل الصوتي" : "Start Recording"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-500"
                >
                  <Square className="h-4 w-4" />
                  {ar ? "إيقاف التسجيل" : "Stop Recording"}
                </button>
              )}

              <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-[#0B1120] px-3 py-2 font-mono text-sm text-[#38BDF8]">
                {isRecording ? <Mic className="h-4 w-4 animate-pulse text-rose-400" /> : <MicOff className="h-4 w-4 text-slate-500" />}
                {formatTimer(recordSeconds)}
              </div>
            </div>

            <label className="btn-secondary cursor-pointer">
              <Upload className="h-4 w-4 text-[#38BDF8]" />
              {transcribing ? (ar ? "جاري التحويل..." : "Transcribing...") : ar ? "رفع ملف صوتي" : "Upload Audio File"}
              <input
                type="file"
                accept=".wav,.mp3,.webm,.ogg,.m4a"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleUploadAudio(file);
                }}
              />
            </label>
          </div>

          {transcribeNotice && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              {transcribeNotice}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {ar ? "النص المستخرج من الصوت (قابل للتعديل قبل التحليل)" : "Extracted Transcript (Editable)"}
            </label>
            <textarea
              rows={3}
              value={audioTranscript}
              onChange={(e) => {
                setAudioTranscript(e.target.value);
                setRawDescription(e.target.value);
              }}
              className="input-dark"
            />
          </div>
        </div>
      )}

      {/* Experience Form */}
      <form onSubmit={handleSubmit} className="card-surface space-y-5 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {ar ? "1. عنوان التجربة *" : "1. Experience Title *"}
            </label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="input-dark"
              placeholder={ar ? "مثال: معالجة انقطاع مضخة التبريد الرئيسية" : "e.g., Resolving main cooling pump cavitation"}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {ar ? "2. اسم الخبير أو المرجع *" : "2. Expert Name / Reference *"}
            </label>
            <input required value={expertName} onChange={(e) => setExpertName(e.target.value)} className="input-dark" />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {ar ? "3. المجال / القسم *" : "3. Department / Domain *"}
            </label>
            <select required value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className="input-dark">
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {ar ? d.name_ar : d.name_en}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {ar ? "نوع المشكلة *" : "Problem Type *"}
            </label>
            <input
              required
              value={problemType}
              onChange={(e) => setProblemType(e.target.value)}
              className="input-dark"
              placeholder={ar ? "عطل ميكانيكي / عطل شبكات / مشكلة طاقة" : "Mechanical / Network / Power"}
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {ar ? "4. وصف المشكلة والتجربة *" : "4. Problem Description *"}
            </label>
            <textarea
              required
              rows={4}
              value={rawDescription}
              onChange={(e) => setRawDescription(e.target.value)}
              className="input-dark"
              placeholder={ar ? "اشرح ما حدث بالتفصيل..." : "Describe what happened..."}
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-300">
                {ar ? "5. الأعراض المرصودة" : "5. Symptoms"}
              </label>
              <label className="flex cursor-pointer items-center gap-1 text-[11px] text-slate-400">
                <input
                  type="checkbox"
                  checked={unknownFields.includes("symptoms_raw")}
                  onChange={() => toggleUnknown("symptoms_raw")}
                />
                {ar ? "غير معروف" : "Unknown"}
              </label>
            </div>
            <textarea
              rows={2}
              disabled={unknownFields.includes("symptoms_raw")}
              value={symptomsRaw}
              onChange={(e) => setSymptomsRaw(e.target.value)}
              className="input-dark disabled:opacity-40"
              placeholder={ar ? "صوت طقطقة، ارتفاع حرارة، فصل متكرر..." : "Noise, overheat, frequent trips..."}
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-300">
                {ar ? "6. الظروف التي ظهرت فيها المشكلة" : "6. Operating Conditions / Context"}
              </label>
              <label className="flex cursor-pointer items-center gap-1 text-[11px] text-slate-400">
                <input
                  type="checkbox"
                  checked={unknownFields.includes("incident_context")}
                  onChange={() => toggleUnknown("incident_context")}
                />
                {ar ? "غير معروف" : "Unknown"}
              </label>
            </div>
            <textarea
              rows={2}
              disabled={unknownFields.includes("incident_context")}
              value={incidentContext}
              onChange={(e) => setIncidentContext(e.target.value)}
              className="input-dark disabled:opacity-40"
              placeholder={ar ? "أثناء ذروة التشغيل / بعد الصيانة الدورية..." : "During peak load / after maintenance..."}
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-300">
                {ar ? "7. السبب الجذري" : "7. Root Cause"}
              </label>
              <label className="flex cursor-pointer items-center gap-1 text-[11px] text-slate-400">
                <input
                  type="checkbox"
                  checked={unknownFields.includes("possible_causes")}
                  onChange={() => toggleUnknown("possible_causes")}
                />
                {ar ? "غير معروف" : "Unknown"}
              </label>
            </div>
            <textarea
              rows={3}
              disabled={unknownFields.includes("possible_causes")}
              value={possibleCauses}
              onChange={(e) => setPossibleCauses(e.target.value)}
              className="input-dark disabled:opacity-40"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {ar ? "8. الأدوات المستخدمة (مفصولة بفاصلة)" : "8. Tools Used (comma-separated)"}
            </label>
            <textarea
              rows={3}
              value={toolsText}
              onChange={(e) => setToolsText(e.target.value)}
              className="input-dark"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {ar ? "9. خطوات الحل" : "9. Solution Steps"}
            </label>
            <textarea
              rows={3}
              value={solutionStepsRaw}
              onChange={(e) => setSolutionStepsRaw(e.target.value)}
              className="input-dark"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-300">
                {ar ? "10. النتيجة النهائية" : "10. Final Outcome"}
              </label>
              <label className="flex cursor-pointer items-center gap-1 text-[11px] text-slate-400">
                <input
                  type="checkbox"
                  checked={unknownFields.includes("final_outcome")}
                  onChange={() => toggleUnknown("final_outcome")}
                />
                {ar ? "غير معروف" : "Unknown"}
              </label>
            </div>
            <textarea
              rows={2}
              disabled={unknownFields.includes("final_outcome")}
              value={finalOutcome}
              onChange={(e) => setFinalOutcome(e.target.value)}
              className="input-dark disabled:opacity-40"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {ar ? "11. الدروس المستفادة" : "11. Lessons Learned"}
            </label>
            <textarea
              rows={2}
              value={lessonsLearned}
              onChange={(e) => setLessonsLearned(e.target.value)}
              className="input-dark"
            />
          </div>

          <div className="sm:col-span-2">
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-300">
                {ar ? "12. الأخطاء التي يجب تجنبها (Warnings)" : "12. Mistakes to Avoid (Warnings)"}
              </label>
              <label className="flex cursor-pointer items-center gap-1 text-[11px] text-slate-400">
                <input
                  type="checkbox"
                  checked={unknownFields.includes("warnings_raw")}
                  onChange={() => toggleUnknown("warnings_raw")}
                />
                {ar ? "غير معروف" : "Unknown"}
              </label>
            </div>
            <textarea
              rows={2}
              disabled={unknownFields.includes("warnings_raw")}
              value={warningsRaw}
              onChange={(e) => setWarningsRaw(e.target.value)}
              className="input-dark disabled:opacity-40"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {ar ? "الكلمات المفتاحية (مفصولة بفاصلة)" : "Keywords (comma-separated)"}
            </label>
            <input
              value={keywordsText}
              onChange={(e) => setKeywordsText(e.target.value)}
              className="input-dark"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Sparkles className="h-4 w-4 text-[#38BDF8]" />
            {ar
              ? "لن تُتاح الخبرة للبحث قبل المراجعة البشرية والاعتماد."
              : "Experience remains isolated from search until human approval."}
          </div>
          <button type="submit" disabled={submitting} className="btn-primary">
            <Send className="h-4 w-4" />
            {submitting
              ? ar ? "جاري الحفظ والاستخلاص..." : "Saving..."
              : ar ? "حفظ والانتقال لاستخلاص المعرفة" : "Submit & Extract Knowledge"}
          </button>
        </div>
      </form>
    </div>
  );
}
