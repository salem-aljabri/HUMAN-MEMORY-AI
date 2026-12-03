import { CheckCircle2, Clock, Cpu, FileEdit, FlaskConical, Loader2, XCircle } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

export function StatusBadge({ status }: { status: string }) {
  const { lang } = useLanguage();

  const map: Record<string, { labelAr: string; labelEn: string; cls: string; icon: JSX.Element }> = {
    approved: {
      labelAr: "معتمد بشريًا",
      labelEn: "Human Approved",
      cls: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
      icon: <CheckCircle2 className="h-3.5 w-3.5" />,
    },
    human_approved: {
      labelAr: "معتمد بشريًا",
      labelEn: "Human Approved",
      cls: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
      icon: <CheckCircle2 className="h-3.5 w-3.5" />,
    },
    processing: {
      labelAr: "قيد المعالجة",
      labelEn: "Processing",
      cls: "border-indigo-500/40 bg-indigo-500/15 text-indigo-300",
      icon: <Loader2 className="h-3.5 w-3.5 animate-spin" />,
    },
    pending_review: {
      labelAr: "بانتظار المراجعة",
      labelEn: "Pending Review",
      cls: "border-amber-500/40 bg-amber-500/15 text-amber-300",
      icon: <Clock className="h-3.5 w-3.5" />,
    },
    ai_extracted: {
      labelAr: "مستخرج بالذكاء الاصطناعي",
      labelEn: "AI Extracted",
      cls: "border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#38BDF8]",
      icon: <Cpu className="h-3.5 w-3.5" />,
    },
    extracted: {
      labelAr: "مستخرج بالذكاء الاصطناعي",
      labelEn: "AI Extracted",
      cls: "border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#38BDF8]",
      icon: <Cpu className="h-3.5 w-3.5" />,
    },
    draft: {
      labelAr: "مسودة",
      labelEn: "Draft",
      cls: "border-slate-500/40 bg-slate-500/15 text-slate-300",
      icon: <FileEdit className="h-3.5 w-3.5" />,
    },
    rejected: {
      labelAr: "مرفوض",
      labelEn: "Rejected",
      cls: "border-rose-500/40 bg-rose-500/15 text-rose-300",
      icon: <XCircle className="h-3.5 w-3.5" />,
    },
  };

  const cfg = map[status] || map.pending_review;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${cfg.cls}`}>
      {cfg.icon}
      {lang === "ar" ? cfg.labelAr : cfg.labelEn}
    </span>
  );
}

export function SyntheticBadge() {
  const { lang } = useLanguage();
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-medium text-indigo-300">
      <FlaskConical className="h-3 w-3" />
      {lang === "ar" ? "بيانات تجريبية اصطناعية" : "Synthetic Demo Data"}
    </span>
  );
}
