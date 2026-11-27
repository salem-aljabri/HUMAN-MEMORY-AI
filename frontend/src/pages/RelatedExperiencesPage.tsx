import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, GitFork, Scale, Sparkles } from "lucide-react";
import { api } from "@/services/api";
import { useLanguage } from "@/contexts/LanguageContext";

export function RelatedExperiencesPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { lang } = useLanguage();
  const ar = lang === "ar";

  const { data: knowledgeList = [] } = useQuery({
    queryKey: ["knowledge-for-graph"],
    queryFn: () => api.searchKnowledge(),
  });

  const [selectedId, setSelectedId] = useState<string>(id || "");

  useEffect(() => {
    if (id) {
      setSelectedId(id);
    } else if (!selectedId && knowledgeList.length > 0) {
      setSelectedId(knowledgeList[0].experience.id);
    }
  }, [id, knowledgeList, selectedId]);

  const { data: graph, isLoading } = useQuery({
    queryKey: ["related-graph", selectedId],
    queryFn: () => api.getRelatedGraph(selectedId),
    enabled: Boolean(selectedId),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold text-white">
            <GitFork className="h-6 w-6 text-[#38BDF8]" />
            {ar ? "شبكة الخبرات المتشابهة (Knowledge Graph)" : "Related Experiences Graph"}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {ar
              ? "استعراض الروابط الدلالية الحقيقية المخزنة بين الخبرات المعتمدة، مع أوجه التشابه والاختلاف."
              : "Visualizes actual stored semantic links between approved experiences, highlighting similarities and differences."}
          </p>
        </div>

        <select
          value={selectedId}
          onChange={(e) => {
            setSelectedId(e.target.value);
            navigate(`/related/${e.target.value}`);
          }}
          className="input-dark max-w-md"
        >
          {knowledgeList.map(({ experience }) => (
            <option key={experience.id} value={experience.id}>
              {experience.title}
            </option>
          ))}
        </select>
      </div>

      {isLoading || !graph ? (
        <div className="card-surface h-72 animate-pulse p-6" />
      ) : (
        <>
          {/* Interactive SVG Knowledge Graph */}
          <div className="card-surface p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-[#38BDF8]">
                {ar ? "التمثيل البصري للعلاقات الفعلية" : "Visual Knowledge Graph"}
              </span>
              <span className="text-xs text-slate-400">
                {ar ? `عدد الروابط الفعلية: ${graph.related.length}` : `Linked nodes: ${graph.related.length}`}
              </span>
            </div>

            {graph.related.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-700 p-8 text-center text-sm text-slate-400">
                {ar
                  ? "لا توجد علاقات مشابهة فوق الحد الأدنى لهذه التجربة في البيانات الفعلية."
                  : "No stored semantic links above threshold for this experience."}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <svg viewBox="0 0 760 320" className="mx-auto h-72 w-full max-w-4xl">
                  {/* Edges */}
                  {graph.related.map((link, idx) => {
                    const total = graph.related.length;
                    const angle = ((idx + 1) / (total + 1)) * Math.PI - Math.PI / 2;
                    const tx = 560;
                    const ty = 160 + Math.sin(angle) * 115;
                    return (
                      <g key={link.experience.id}>
                        <line
                          x1="210"
                          y1="160"
                          x2={tx}
                          y2={ty}
                          stroke="#2563EB"
                          strokeWidth={Math.max(2, link.similarity_score * 5)}
                          strokeOpacity="0.65"
                        />
                        <rect
                          x={(210 + tx) / 2 - 24}
                          y={(160 + ty) / 2 - 12}
                          width="48"
                          height="22"
                          rx="11"
                          fill="#0B1120"
                          stroke="#38BDF8"
                        />
                        <text
                          x={(210 + tx) / 2}
                          y={(160 + ty) / 2 + 3}
                          textAnchor="middle"
                          className="fill-[#38BDF8] text-[11px] font-bold"
                        >
                          {Math.round(link.similarity_score * 100)}%
                        </text>

                        {/* Related Node */}
                        <g
                          onClick={() => {
                            setSelectedId(link.experience.id);
                            navigate(`/related/${link.experience.id}`);
                          }}
                          className="cursor-pointer"
                        >
                          <rect
                            x={tx - 15}
                            y={ty - 28}
                            width="195"
                            height="56"
                            rx="14"
                            fill="#111C32"
                            stroke="#38BDF8"
                            strokeOpacity="0.55"
                          />
                          <text
                            x={tx + 82}
                            y={ty - 4}
                            textAnchor="middle"
                            className="fill-white text-[11px] font-semibold"
                          >
                            {link.experience.title.slice(0, 28)}
                            {link.experience.title.length > 28 ? "…" : ""}
                          </text>
                          <text
                            x={tx + 82}
                            y={ty + 14}
                            textAnchor="middle"
                            className="fill-slate-400 text-[10px]"
                          >
                            {ar ? link.experience.department_name_ar : link.experience.department_name_en}
                          </text>
                        </g>
                      </g>
                    );
                  })}

                  {/* Primary Node */}
                  <rect
                    x="20"
                    y="120"
                    width="205"
                    height="80"
                    rx="16"
                    fill="#2563EB"
                    stroke="#38BDF8"
                    strokeWidth="2"
                  />
                  <text x="122" y="148" textAnchor="middle" className="fill-sky-100 text-[10px] font-bold">
                    {ar ? "التجربة الأساسية" : "Primary Experience"}
                  </text>
                  <text x="122" y="170" textAnchor="middle" className="fill-white text-[11px] font-bold">
                    {graph.primary.title.slice(0, 26)}
                    {graph.primary.title.length > 26 ? "…" : ""}
                  </text>
                </svg>
              </div>
            )}
          </div>

          {/* Comparison Cards */}
          <div className="grid gap-4 md:grid-cols-2">
            {graph.related.map((link) => (
              <div key={link.experience.id} className="card-surface space-y-4 p-5">
                <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <Link
                      to={`/knowledge/${link.experience.id}`}
                      className="text-base font-bold text-white hover:text-[#38BDF8]"
                    >
                      {link.experience.title}
                    </Link>
                    <p className="mt-1 text-xs text-slate-400">
                      {link.experience.expert_name} •{" "}
                      {ar ? link.experience.department_name_ar : link.experience.department_name_en}
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#2563EB]/20 px-3 py-1 text-xs font-bold text-[#38BDF8]">
                    <Sparkles className="h-3.5 w-3.5" />
                    {Math.round(link.similarity_score * 100)}%
                  </span>
                </div>

                <div className="space-y-3">
                  <div className="rounded-xl border border-emerald-500/20 bg-emerald-950/15 p-3">
                    <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {ar ? "أوجه التشابه" : "Similarities"}
                    </h4>
                    <ul className="space-y-1 text-xs text-slate-200">
                      {link.similarities.map((s, i) => (
                        <li key={i}>• {s}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-amber-500/20 bg-amber-950/15 p-3">
                    <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-amber-400">
                      <Scale className="h-3.5 w-3.5" />
                      {ar ? "الاختلافات" : "Differences"}
                    </h4>
                    <ul className="space-y-1 text-xs text-slate-200">
                      {link.differences.map((d, i) => (
                        <li key={i}>• {d}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
