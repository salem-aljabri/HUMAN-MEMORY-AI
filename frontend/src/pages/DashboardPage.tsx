import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  Activity,
  Brain,
  CheckCircle2,
  Clock,
  Database,
  Gauge,
  Layers,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { api } from "@/services/api";
import { useLanguage } from "@/contexts/LanguageContext";
import { StatusBadge, SyntheticBadge } from "@/components/StatusBadge";

export function DashboardPage() {
  const { lang } = useLanguage();
  const ar = lang === "ar";

  const { data: stats, isLoading, error } = useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: api.getDashboardStats,
  });

  if (isLoading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="card-surface h-28 animate-pulse p-5" />
        ))}
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="card-surface border-rose-500/40 p-6 text-sm text-rose-300">
        {ar ? "تعذر تحميل إحصائيات لوحة التحكم." : "Failed to load dashboard statistics."}
      </div>
    );
  }

  const statCards = [
    {
      label: ar ? "إجمالي الخبرات" : "Total Experiences",
      value: stats.total_experiences,
      icon: Database,
      color: "text-[#38BDF8]",
      bg: "bg-[#38BDF8]/15",
    },
    {
      label: ar ? "الخبرات المعتمدة" : "Approved Knowledge",
      value: stats.approved_experiences,
      icon: CheckCircle2,
      color: "text-emerald-400",
      bg: "bg-emerald-500/15",
    },
    {
      label: ar ? "بانتظار المراجعة" : "Pending Review",
      value: stats.pending_review_experiences,
      icon: Clock,
      color: "text-amber-400",
      bg: "bg-amber-500/15",
    },
    {
      label: ar ? "الأسئلة المطروحة" : "Questions Asked",
      value: stats.total_questions_asked,
      icon: MessageSquareText,
      color: "text-indigo-400",
      bg: "bg-indigo-500/15",
    },
    {
      label: ar ? "دقة الاسترجاع المقاسة" : "Retrieval Accuracy",
      value:
        stats.evaluation_has_run && stats.retrieval_success_rate !== null
          ? `${stats.retrieval_success_rate}%`
          : ar
            ? "لم تُقَس بعد"
            : "Not Measured",
      icon: Activity,
      color: stats.evaluation_has_run ? "text-emerald-400" : "text-slate-400",
      bg: stats.evaluation_has_run ? "bg-emerald-500/15" : "bg-slate-700/30",
    },
    {
      label: ar ? "تقليل زمن الوصول" : "Time Reduction",
      value:
        stats.avg_time_reduction_percent !== null && stats.avg_time_reduction_percent !== undefined
          ? `${stats.avg_time_reduction_percent}%`
          : ar
            ? "لم يُقَس بعد"
            : "Not Measured",
      icon: Gauge,
      color: stats.avg_time_reduction_percent !== null ? "text-[#38BDF8]" : "text-slate-400",
      bg: stats.avg_time_reduction_percent !== null ? "bg-[#38BDF8]/15" : "bg-slate-700/30",
    },
  ];

  const maxDeptCount = Math.max(1, ...stats.top_departments.map((d) => d.count));
  const growth = stats.knowledge_growth;
  const maxGrowth = Math.max(1, ...growth.map((g) => g.total));

  return (
    <div className="space-y-6">
      {/* Collective Memory Hero Section */}
      <section className="relative overflow-hidden rounded-2xl border border-[#2563EB]/40 bg-gradient-to-br from-[#111C32] via-[#132240] to-[#0B1120] p-6 shadow-xl">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#38BDF8]/30 bg-[#2563EB]/15 px-3 py-1 text-xs font-semibold text-[#38BDF8]">
              <Brain className="h-3.5 w-3.5" />
              Your Organization&apos;s Collective Memory
            </div>
            <h1 className="text-2xl font-extrabold text-white sm:text-3xl">
              {ar ? "الذاكرة المعرفية الجماعية لمؤسستك" : "Your Organization's Collective Memory"}
            </h1>
            <p className="text-sm leading-relaxed text-slate-300">
              {ar
                ? "كل حادثة ميدانية أو عطل تقني يعالجه خبير لا ينتهي بإغلاق التذكرة — بل يتحول عبر دورة الاستخلاص والمراجعة البشرية إلى أصل معرفي دائم متاح لكل موظف مع توثيق مصدره الأصلي."
                : "Every resolved field incident becomes a verified institutional knowledge asset—captured from experts, structured by AI, approved by humans, and retrieved with strict source citations."}
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:items-end">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { step: "1", title: ar ? "التقاط" : "Capture" },
                { step: "2", title: ar ? "استخلاص" : "Extract" },
                { step: "3", title: ar ? "اعتماد بشري" : "Approve" },
                { step: "4", title: ar ? "إجابة موثقة" : "Grounded RAG" },
              ].map((item) => (
                <div
                  key={item.step}
                  className="rounded-xl border border-slate-700/70 bg-[#0B1120]/70 px-3 py-2 text-center"
                >
                  <div className="text-[11px] font-bold text-[#38BDF8]">0{item.step}</div>
                  <div className="mt-0.5 text-xs font-semibold text-white">{item.title}</div>
                </div>
              ))}
            </div>
            {stats.source_reliability_rate !== null && stats.source_reliability_rate !== undefined && (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                {ar ? `موثوقية المصادر المقاسة: ${stats.source_reliability_rate}%` : `Source Reliability: ${stats.source_reliability_rate}%`}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* KPI Cards */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="card-surface p-4 transition hover:border-slate-700">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">{card.label}</span>
                <div className={`rounded-xl p-2 ${card.bg}`}>
                  <Icon className={`h-4 w-4 ${card.color}`} />
                </div>
              </div>
              <div className="mt-3 text-xl font-extrabold text-white">{card.value}</div>
            </div>
          );
        })}
      </section>

      {/* Charts Row */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="card-surface p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4.5 w-4.5 text-[#38BDF8]" />
              <h2 className="text-sm font-bold text-white">
                {ar ? "نمو المعرفة المؤسسية بمرور الوقت" : "Knowledge Growth Over Time"}
              </h2>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#38BDF8]" />
                {ar ? "الإجمالي" : "Total"}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                {ar ? "المعتمد" : "Approved"}
              </span>
            </div>
          </div>

          {growth.length > 0 ? (
            <div className="space-y-2">
              <svg viewBox="0 0 600 180" className="h-48 w-full overflow-visible">
                {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                  const y = 155 - t * 130;
                  return (
                    <line key={t} x1="30" x2="585" y1={y} y2={y} stroke="#1e293b" strokeDasharray="3 3" />
                  );
                })}
                {(() => {
                  const stepX = growth.length > 1 ? 540 / (growth.length - 1) : 0;
                  const ptsTotal = growth
                    .map((g, i) => `${40 + i * stepX},${155 - (g.total / maxGrowth) * 130}`)
                    .join(" ");
                  const ptsApproved = growth
                    .map((g, i) => `${40 + i * stepX},${155 - (g.approved / maxGrowth) * 130}`)
                    .join(" ");
                  return (
                    <>
                      <polyline fill="none" stroke="#38BDF8" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" points={ptsTotal} />
                      <polyline fill="none" stroke="#22C55E" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" points={ptsApproved} />
                      {growth.map((g, i) => {
                        const cx = 40 + i * stepX;
                        const cyT = 155 - (g.total / maxGrowth) * 130;
                        const cyA = 155 - (g.approved / maxGrowth) * 130;
                        return (
                          <g key={g.label}>
                            <circle cx={cx} cy={cyT} r="4" fill="#38BDF8" />
                            <circle cx={cx} cy={cyA} r="4" fill="#22C55E" />
                            <text x={cx} y="174" textAnchor="middle" className="fill-slate-400 text-[9px]">
                              {g.label.slice(5)}
                            </text>
                          </g>
                        );
                      })}
                    </>
                  );
                })()}
              </svg>
            </div>
          ) : (
            <p className="text-sm text-slate-400">{ar ? "لا توجد نقاط زمنية بعد." : "No growth data yet."}</p>
          )}
        </div>

        <div className="card-surface p-5 lg:col-span-5">
          <div className="mb-4 flex items-center gap-2">
            <Layers className="h-4.5 w-4.5 text-[#38BDF8]" />
            <h2 className="text-sm font-bold text-white">
              {ar ? "أكثر المجالات تسجيلًا للخبرات" : "Top Knowledge Domains"}
            </h2>
          </div>
          <div className="space-y-3.5">
            {stats.top_departments.map((dept) => {
              const pct = Math.round((dept.count / maxDeptCount) * 100);
              return (
                <div key={dept.department_name_en} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">
                      {ar ? dept.department_name_ar : dept.department_name_en}
                    </span>
                    <span className="font-bold text-[#38BDF8]">{dept.count}</span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-[#0B1120]">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#38BDF8]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Recent Experiences & Recent Q&As */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="card-surface p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">
              {ar ? "آخر الخبرات المضافة" : "Recent Experiences"}
            </h2>
            <Link to="/knowledge" className="text-xs font-semibold text-[#38BDF8] hover:underline">
              {ar ? "عرض الكل" : "View all"}
            </Link>
          </div>
          <div className="space-y-3">
            {stats.recent_experiences.map((exp) => (
              <Link
                key={exp.id}
                to={exp.status === "approved" ? `/knowledge/${exp.id}` : `/extraction/${exp.id}`}
                className="block rounded-xl border border-slate-800 bg-[#0B1120]/70 p-3.5 transition hover:border-[#38BDF8]/50"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-white">{exp.title}</h3>
                  <StatusBadge status={exp.status} />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span>{exp.expert_name}</span>
                  <span>•</span>
                  <span>{ar ? exp.department_name_ar : exp.department_name_en}</span>
                  {exp.is_demo_synthetic && <SyntheticBadge />}
                </div>
              </Link>
            ))}
          </div>
        </div>

        <div className="card-surface p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">
              {ar ? "آخر الأسئلة والإجابات" : "Recent Assistant Q&As"}
            </h2>
            <Link to="/assistant" className="text-xs font-semibold text-[#38BDF8] hover:underline">
              {ar ? "طرح سؤال" : "Ask Assistant"}
            </Link>
          </div>

          {stats.recent_questions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-sm text-slate-400">
              <Sparkles className="mx-auto mb-2 h-6 w-6 text-[#38BDF8]" />
              {ar
                ? "لم تُطرح أسئلة بعد في هذه الجلسة. جرّب المساعد المعرفي الآن!"
                : "No questions asked yet. Try the AI Knowledge Assistant!"}
            </div>
          ) : (
            <div className="space-y-3">
              {stats.recent_questions.map((qa) => (
                <div key={qa.question_id} className="rounded-xl border border-slate-800 bg-[#0B1120]/70 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-white">{qa.question_text}</p>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        qa.status === "grounded"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : qa.status === "partial"
                            ? "bg-amber-500/15 text-amber-300"
                            : "bg-slate-700 text-slate-300"
                      }`}
                    >
                      {qa.status}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-xs text-slate-400">
                    {qa.refusal_message || qa.summary}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
