import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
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
  const [possibleCauses, setPossibleCauses] = useState("");
  const [toolsText, setToolsText] = useState("");
  const [solutionStepsRaw, setSolutionStepsRaw] = useState("");
  const [finalOutcome, setFinalOutcome] = useState("");
  const [lessonsLearned, setLessonsLearned] = useState("");
  const [keywordsText, setKeywordsText] = useState("");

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

  const prefillSample = () => {
    setTitle("توقف حساس التدفق في خط التبريد الثانوي بسبب تراكم الأملاح");
    setProblemType("عطل أجهزة قياس وتبريد");
    setRawDescription(
      "لاحظنا توقف قراءة حساس التدفق في خط التبريد الثانوي وإطلاق إنذار توقف الضخ رغم استمرار عمل المضخة. تبين وجود ترسبات أملاح كلسية على ريشة الحساس الميكانيكية."
    );
    setPossibleCauses("تراكم أملاح وترسبات في خط التبريد لعدم وجود فلتر قبل حساس التدفق.");
    setToolsText("مفاتيح فك، محلول إزالة تكلسات، ملتميتر، حساس تدفق احتياطي");
    setSolutionStepsRaw(
      "1. عزل خط التبريد الفرعي وإيقاف المضخة.\n2. فك حساس التدفق وتنظيف الريشة بمحلول إزالة التكلسات.\n3. التحقق من استجابة الإشارة بالملتميتر وإعادة التركيب."
    );
    setFinalOutcome("عادت قراءة التدفق للانتظام وتوقف الإنذار الكاذب.");
    setLessonsLearned("تنظيف حساسات التدفق كل 3 أشهر وتجنب استخدام أدوات حادة على ريشة الحساس.");
    setKeywordsText("حساس التدفق, التبريد, تكلسات, صيانة");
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
        possible_causes: possibleCauses,
        tools_used: toolsText
          .split(/[,،]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        solution_steps_raw: solutionStepsRaw,
        final_outcome: finalOutcome,
        lessons_learned: lessonsLearned,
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
            {ar ? "تسجيل خبرة عملية جديدة" : "Capture Expert Experience"}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {ar
              ? "حوّل تجربتك الميدانية نصيًا أو صوتيًا إلى معرفة منظمة جاهزة للاستخلاص والمراجعة البشرية."
              : "Record operational expertise via text or voice before AI extraction and human review."}
          </p>
        </div>
        <button type="button" onClick={prefillSample} className="btn-secondary text-xs">
          <Wand2 className="h-4 w-4 text-[#38BDF8]" />
          {ar ? "تعبئة مثال تجريبي سريع" : "Fill Sample Experience"}
        </button>
      </div>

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
          {ar ? "1. الإدخال النصي المباشر" : "1. Text Capture"}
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
              {ar ? "النص المستخرج من الصوت (قابل للتعديل قبل التحليل)" : "Extracted Transcript (Editable before extraction)"}
            </label>
            <textarea
              rows={3}
              value={audioTranscript}
              onChange={(e) => {
                setAudioTranscript(e.target.value);
                setRawDescription(e.target.value);
              }}
              className="input-dark"
              placeholder={ar ? "سيظهر هنا النص المستخرج من الصوت ويمكنك تعديله..." : "Transcribed text will appear here..."}
            />
          </div>
        </div>
      )}

      {/* Experience Form */}
      <form onSubmit={handleSubmit} className="card-surface space-y-5 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {ar ? "عنوان التجربة *" : "Experience Title *"}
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
              {ar ? "اسم الخبير *" : "Expert Name *"}
            </label>
            <input
              required
              value={expertName}
              onChange={(e) => setExpertName(e.target.value)}
              className="input-dark"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {ar ? "القسم أو المجال *" : "Department / Domain *"}
            </label>
            <select
              required
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="input-dark"
            >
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
              placeholder={ar ? "مثال: عطل ميكانيكي / عطل شبكات / مشكلة طاقة" : "e.g., Mechanical Fault / Network Outage"}
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {ar ? "وصف التجربة *" : "Experience Description *"}
            </label>
            <textarea
              required
              rows={4}
              value={rawDescription}
              onChange={(e) => setRawDescription(e.target.value)}
              className="input-dark"
              placeholder={ar ? "اشرح ما حدث بالتفصيل..." : "Describe the incident and context in detail..."}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {ar ? "الأسباب المحتملة" : "Possible Causes"}
            </label>
            <textarea
              rows={3}
              value={possibleCauses}
              onChange={(e) => setPossibleCauses(e.target.value)}
              className="input-dark"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {ar ? "الأدوات المستخدمة (مفصولة بفاصلة)" : "Tools Used (comma-separated)"}
            </label>
            <textarea
              rows={3}
              value={toolsText}
              onChange={(e) => setToolsText(e.target.value)}
              className="input-dark"
              placeholder={ar ? "مقياس ضغط، ملتميتر، كاميرا حرارية" : "Pressure gauge, multimeter"}
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {ar ? "خطوات الحل" : "Solution Steps"}
            </label>
            <textarea
              rows={4}
              value={solutionStepsRaw}
              onChange={(e) => setSolutionStepsRaw(e.target.value)}
              className="input-dark"
              placeholder={ar ? "اكتب كل خطوة في سطر مستقل..." : "One step per line..."}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {ar ? "النتيجة النهائية" : "Final Outcome"}
            </label>
            <textarea
              rows={3}
              value={finalOutcome}
              onChange={(e) => setFinalOutcome(e.target.value)}
              className="input-dark"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              {ar ? "الدروس المستفادة" : "Lessons Learned"}
            </label>
            <textarea
              rows={3}
              value={lessonsLearned}
              onChange={(e) => setLessonsLearned(e.target.value)}
              className="input-dark"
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
              placeholder={ar ? "مضخة، ضغط، صيانة" : "pump, pressure, maintenance"}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Sparkles className="h-4 w-4 text-[#38BDF8]" />
            {ar
              ? "سيتم استخلاص المعرفة تلقائيًا وإرسالها لمرحلة المراجعة البشرية قبل الاعتماد."
              : "AI will extract structured knowledge for human review before approval."}
          </div>
          <button type="submit" disabled={submitting} className="btn-primary">
            <Send className="h-4 w-4" />
            {submitting
              ? ar ? "جاري الحفظ والاستخلاص..." : "Saving & Extracting..."
              : ar ? "حفظ والانتقال لاستخلاص المعرفة" : "Submit & Extract Knowledge"}
          </button>
        </div>
      </form>
    </div>
  );
}
