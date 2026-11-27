import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Database,
  FileText,
  GitFork,
  Search,
  Sparkles,
  User,
} from "lucide-react";
import { api } from "@/services/api";
import { useLanguage } from "@/contexts/LanguageContext";
import { KnowledgeCardView } from "@/components/KnowledgeCardView";
import { StatusBadge, SyntheticBadge } from "@/components/StatusBadge";

export function KnowledgeMemoryPage() {
  const { id } = useParams();
  const { lang } = useLanguage();
  const ar = lang === "ar";

  const [queryText, setQueryText] = useState("");
  const [searchMode, setSearchMode] = useState<"hybrid" | "text" | "semantic">("hybrid");
  const [departmentId, setDepartmentId] = useState("");
  const [expertFilter, setExpertFilter] = useState("");
  const [sortBy, setSortBy] = useState<"newest" | "relevance">("newest");

  const { data: departments = [] } = useQuery({
    queryKey: ["departments"],
    queryFn: api.getDepartments,
  });

  const { data: items = [], isLoading } = useQuery({
    queryKey: ["knowledge-search", queryText, searchMode, departmentId, expertFilter, sortBy],
    queryFn: () =>
      api.searchKnowledge({
        q: queryText || undefined,
        mode: searchMode,
        department_id: departmentId || undefined,
        expert_name: expertFilter || undefined,
        sort: queryText ? sortBy : "newest",
      }),
    enabled: !id,
  });

  const { data: detailExp, isLoading: detailLoading } = useQuery({
    queryKey: ["experience-detail", id],
    queryFn: () => api.getExperience(id!),
    enabled: Boolean(id),
  });

  const { data: relatedGraph } = useQuery({
    queryKey: ["related-graph", id],
    queryFn: () => api.getRelatedGraph(id!),
    enabled: Boolean(id),
  });

  // Detail View
  if (id) {
    if (detailLoading) return <div className="card-surface h-64 animate-pulse p-6" />;
    if (!detailExp) {
      return (
        <div className="card-surface p-6 text-sm text-rose-300">
          {ar ? "لم يتم العثور على التجربة المعتمدة." : "Approved experience not found."}
        </div>
      );
    }

    const BackArrow = ar ? ArrowRight : ArrowLeft;
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/knowledge" className="btn-secondary py-2 text-xs">
            <BackArrow className="h-4 w-4" />
            {ar ? "العودة إلى الذاكرة المعرفية" : "Back to Knowledge Memory"}
          </Link>
          <Link to={`/related/${detailExp.id}`} className="btn-primary py-2 text-xs">
            <GitFork className="h-4 w-4" />
            {ar ? "عرض شبكة الخبرات المتشابهة" : "Explore Related Graph"}
          </Link>
        </div>

        <div className="card-surface p-6">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={detailExp.status} />
            {detailExp.is_demo_synthetic && <SyntheticBadge />}
            <span className="rounded-full border border-slate-700 bg-slate-800 px-2.5 py-0.5 text-xs text-slate-300">
              {ar ? detailExp.department_name_ar : detailExp.department_name_en}
            </span>
          </div>

          <h1 className="mt-3 text-2xl font-extrabold text-white">{detailExp.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-400">
            <span className="flex items-center gap-1.5">
              <User className="h-3.5 w-3.5 text-[#38BDF8]" />
              {detailExp.expert_name}
            </span>
            <span>•</span>
            <span>{new Date(detailExp.created_at).toLocaleDateString(ar ? "ar-SA" : "en-US")}</span>
            {detailExp.source_reference && (
              <>
                <span>•</span>
                <span className="text-slate-300">{detailExp.source_reference}</span>
              </>
            )}
          </div>
        </div>

        {/* Original Narrative */}
        <div className="card-surface p-6">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
            <FileText className="h-4 w-4 text-[#38BDF8]" />
            {ar ? "النص الأصلي للتجربة والمصدر" : "Original Raw Experience & Source"}
          </h2>
          <p className="leading-relaxed text-slate-200">{detailExp.raw_description}</p>
          {detailExp.audio_transcript && (
            <div className="mt-3 rounded-xl border border-slate-800 bg-[#0B1120] p-3 text-xs text-slate-300">
              <span className="font-semibold text-[#38BDF8]">
                {ar ? "النص الصوتي المفرّغ: " : "Voice Transcript: "}
              </span>
              {detailExp.audio_transcript}
            </div>
          )}
        </div>

        {/* Extracted Knowledge */}
        {detailExp.extracted_knowledge && (
          <div className="card-surface p-6">
            <KnowledgeCardView knowledge={detailExp.extracted_knowledge} />
          </div>
        )}

        {/* Related Experiences */}
        {relatedGraph && relatedGraph.related.length > 0 && (
          <div className="card-surface p-6">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-white">
              <GitFork className="h-4 w-4 text-[#38BDF8]" />
              {ar ? "خبرات مشابهة ومرتبطة دلاليًا" : "Semantically Related Experiences"}
            </h2>
            <div className="grid gap-3 md:grid-cols-2">
              {relatedGraph.related.map((link) => (
                <Link
                  key={link.experience.id}
                  to={`/knowledge/${link.experience.id}`}
                  className="rounded-xl border border-slate-800 bg-[#0B1120]/80 p-4 transition hover:border-[#38BDF8]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white">{link.experience.title}</h3>
                    <span className="shrink-0 rounded-full bg-[#2563EB]/20 px-2 py-0.5 text-xs font-bold text-[#38BDF8]">
                      {Math.round(link.similarity_score * 100)}%
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-400">
                    {link.similarities.slice(0, 2).join(" • ")}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Library List View
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold text-white">
            <Database className="h-6 w-6 text-[#38BDF8]" />
            {ar ? "مكتبة الذاكرة المعرفية المعتمدة" : "Approved Knowledge Memory Library"}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {ar
              ? "تضم الخبرات المعتمدة بشريًا فقط — قابلة للبحث النصي والدلالي."
              : "Contains strictly human-approved experiences searchable via text and semantic vector similarity."}
          </p>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="card-surface grid gap-3 p-4 md:grid-cols-12">
        <div className="relative md:col-span-5">
          <Search className="pointer-events-none absolute top-3 start-3.5 h-4 w-4 text-slate-400" />
          <input
            value={queryText}
            onChange={(e) => {
              setQueryText(e.target.value);
              if (e.target.value) setSortBy("relevance");
            }}
            className="input-dark ps-10"
            placeholder={ar ? "ابحث نصيًا أو دلاليًا (مثال: تسرب في المضخة أو حرارة المحرك)..." : "Search text or meaning..."}
          />
        </div>

        <select
          value={searchMode}
          onChange={(e) => setSearchMode(e.target.value as "hybrid" | "text" | "semantic")}
          className="input-dark md:col-span-2"
        >
          <option value="hybrid">{ar ? "بحث هجين (دلالي+نصي)" : "Hybrid Search"}</option>
          <option value="semantic">{ar ? "بحث دلالي" : "Semantic Vector"}</option>
          <option value="text">{ar ? "بحث نصي مباشر" : "Exact Text"}</option>
        </select>

        <select
          value={departmentId}
          onChange={(e) => setDepartmentId(e.target.value)}
          className="input-dark md:col-span-2"
        >
          <option value="">{ar ? "كل المجالات" : "All Departments"}</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {ar ? d.name_ar : d.name_en}
            </option>
          ))}
        </select>

        <input
          value={expertFilter}
          onChange={(e) => setExpertFilter(e.target.value)}
          className="input-dark md:col-span-2"
          placeholder={ar ? "تصفية بالخبير..." : "Filter by expert..."}
        />

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as "newest" | "relevance")}
          className="input-dark md:col-span-1"
        >
          <option value="newest">{ar ? "الأحدث" : "Newest"}</option>
          <option value="relevance">{ar ? "الصلة" : "Relevance"}</option>
        </select>
      </div>

      {/* Results Grid */}
      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="card-surface h-44 animate-pulse p-5" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="card-surface p-10 text-center text-sm text-slate-400">
          {ar ? "لا توجد خبرات معتمدة مطابقة لمعايير البحث." : "No matching approved experiences found."}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map(({ experience: exp, similarity_score }) => (
            <Link
              key={exp.id}
              to={`/knowledge/${exp.id}`}
              className="card-surface group flex flex-col justify-between p-5 transition hover:border-[#38BDF8]/60"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={exp.status} />
                    {exp.is_demo_synthetic && <SyntheticBadge />}
                  </div>
                  {similarity_score !== undefined && similarity_score !== null && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#2563EB]/20 px-2.5 py-0.5 text-xs font-bold text-[#38BDF8]">
                      <Sparkles className="h-3 w-3" />
                      {Math.round(similarity_score * 100)}%
                    </span>
                  )}
                </div>

                <h3 className="mt-3 text-base font-bold text-white group-hover:text-[#38BDF8]">
                  {exp.title}
                </h3>
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-300">
                  {exp.extracted_knowledge?.problem || exp.raw_description}
                </p>
              </div>

              <div className="mt-4 space-y-2.5 border-t border-slate-800 pt-3">
                <div className="flex flex-wrap gap-1.5">
                  {(exp.keywords || []).slice(0, 4).map((kw) => (
                    <span
                      key={kw}
                      className="rounded-md bg-slate-800/90 px-2 py-0.5 text-[11px] text-slate-300"
                    >
                      #{kw}
                    </span>
                  ))}
                </div>
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>{exp.expert_name}</span>
                  <span>{ar ? exp.department_name_ar : exp.department_name_en}</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
