import type {
  AIStatus,
  ActivityLog,
  AskResponse,
  CompletenessCheckResult,
  DashboardStats,
  Department,
  EvaluationQuestion,
  EvaluationSummary,
  Experience,
  ExtendedEvaluationSummary,
  ExtractedKnowledge,
  KnowledgeRevision,
  KnowledgeSearchItem,
  RelatedGraph,
  ResolutionComparison,
  ResolutionSpeedSummary,
  RoleInfo,
  SmartSuggestion,
  TranscriptionResult,
  User,
  UserFeedbackItem,
  UserFeedbackSummary,
  UserRole,
} from "@/types";

const TOKEN_KEY = "hm_ai_token";

const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL || "").trim().replace(/\/+$/, "");
const API_BASE =
  RAW_API_BASE && !RAW_API_BASE.startsWith("http://") && !RAW_API_BASE.startsWith("https://")
    ? `https://${RAW_API_BASE}`
    : RAW_API_BASE;

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const url = path.startsWith("http") ? path : `${API_BASE}${path}`;
  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errBody = await res.json();
      detail = errBody.detail || JSON.stringify(errBody);
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

export const api = {
  // Auth
  login: (email: string, password: string) =>
    request<{ access_token: string; user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  register: (payload: { email: string; full_name: string; password: string; department_id?: string }) =>
    request<{ access_token: string; user: User }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  demoLogin: (role: UserRole) =>
    request<{ access_token: string; user: User }>("/api/auth/demo", {
      method: "POST",
      body: JSON.stringify({ role }),
    }),
  me: () => request<User>("/api/auth/me"),

  // Dashboard
  getDashboardStats: () => request<DashboardStats>("/api/dashboard/stats"),

  // Departments
  getDepartments: () => request<Department[]>("/api/knowledge/departments"),

  // Experiences & Extraction & Review
  listExperiences: (params?: { status?: string; department_id?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set("status", params.status);
    if (params?.department_id) qs.set("department_id", params.department_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<Experience[]>(`/api/experiences${suffix}`);
  },
  getExperience: (id: string) => request<Experience>(`/api/experiences/${id}`),
  getExperienceRevisions: (id: string) =>
    request<KnowledgeRevision[]>(`/api/experiences/${id}/revisions`),
  checkCompleteness: (payload: {
    raw_description: string;
    symptoms_raw: string;
    incident_context: string;
    possible_causes: string;
    solution_steps_raw: string;
    final_outcome: string;
    warnings_raw: string;
    unknown_fields: string[];
  }) =>
    request<CompletenessCheckResult>("/api/experiences/completeness-check", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  createExperience: (payload: {
    title: string;
    expert_name: string;
    department_id: string;
    problem_type: string;
    raw_description: string;
    symptoms_raw?: string;
    incident_context?: string;
    possible_causes: string;
    tools_used: string[];
    solution_steps_raw: string;
    final_outcome: string;
    lessons_learned: string;
    warnings_raw?: string;
    unknown_fields?: string[];
    keywords: string[];
    capture_method: "text" | "voice";
    audio_transcript?: string;
    audio_duration_seconds?: number;
    auto_extract: boolean;
  }) =>
    request<Experience>("/api/experiences", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  extractKnowledge: (experienceId: string) =>
    request<ExtractedKnowledge>("/api/ai/extract", {
      method: "POST",
      body: JSON.stringify({ experience_id: experienceId }),
    }),
  transcribeAudio: (file: File, durationSeconds?: number, browserTranscriptHint?: string) => {
    const form = new FormData();
    form.append("file", file);
    if (durationSeconds !== undefined) {
      form.append("duration_seconds", String(durationSeconds));
    }
    if (browserTranscriptHint) {
      form.append("browser_transcript_hint", browserTranscriptHint);
    }
    return request<TranscriptionResult>("/api/ai/transcribe", {
      method: "POST",
      body: form,
    });
  },
  updateExtractedKnowledge: (
    experienceId: string,
    payload: {
      problem: string;
      context?: string;
      root_cause: string;
      symptoms: string[];
      tools: string[];
      solution_steps: string[];
      outcome: string;
      lessons_learned: string[];
      warnings: string[];
      missing_information?: string[];
      keywords: string[];
      review_notes?: string;
    }
  ) =>
    request<ExtractedKnowledge>(`/api/experiences/${experienceId}/knowledge`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  approveExperience: (experienceId: string, notes = "") =>
    request<Experience>(`/api/experiences/${experienceId}/approve`, {
      method: "POST",
      body: JSON.stringify({ notes }),
    }),
  rejectExperience: (experienceId: string, notes = "") =>
    request<Experience>(`/api/experiences/${experienceId}/reject`, {
      method: "POST",
      body: JSON.stringify({ notes }),
    }),
  saveExperienceDraft: (experienceId: string, notes = "") =>
    request<Experience>(`/api/experiences/${experienceId}/draft`, {
      method: "POST",
      body: JSON.stringify({ notes }),
    }),

  // Knowledge Memory & Related
  searchKnowledge: (params?: {
    q?: string;
    mode?: "hybrid" | "text" | "semantic";
    department_id?: string;
    expert_name?: string;
    sort?: "newest" | "relevance";
  }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set("q", params.q);
    if (params?.mode) qs.set("mode", params.mode);
    if (params?.department_id) qs.set("department_id", params.department_id);
    if (params?.expert_name) qs.set("expert_name", params.expert_name);
    if (params?.sort) qs.set("sort", params.sort);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<KnowledgeSearchItem[]>(`/api/knowledge${suffix}`);
  },
  getRelatedGraph: (experienceId: string) =>
    request<RelatedGraph>(`/api/knowledge/related/${experienceId}`),

  // Assistant
  suggestQuestion: (draft_query: string) =>
    request<SmartSuggestion>("/api/assistant/suggest", {
      method: "POST",
      body: JSON.stringify({ draft_query }),
    }),
  askAssistant: (
    question: string,
    options?: {
      departmentFilter?: string;
      clarificationContext?: string;
      parentQuestionId?: string;
    }
  ) =>
    request<AskResponse>("/api/assistant/ask", {
      method: "POST",
      body: JSON.stringify({
        question,
        department_filter: options?.departmentFilter || null,
        clarification_context: options?.clarificationContext || "",
        parent_question_id: options?.parentQuestionId || null,
      }),
    }),
  getAssistantHistory: () => request<AskResponse[]>("/api/assistant/history"),

  // Evaluation & Benchmarks & Feedback
  getEvaluationQuestions: () => request<EvaluationQuestion[]>("/api/evaluation/questions"),
  getEvaluationResults: () => request<EvaluationSummary>("/api/evaluation/results"),
  runEvaluation: () =>
    request<EvaluationSummary>("/api/evaluation/run", {
      method: "POST",
    }),
  runExtendedEvaluation: () =>
    request<ExtendedEvaluationSummary>("/api/evaluation/run-extended", {
      method: "POST",
    }),
  recordSpeedComparison: (payload: {
    case_title: string;
    question_text: string;
    traditional_seconds: number;
    ai_seconds?: number;
    notes?: string;
  }) =>
    request<ResolutionComparison>("/api/evaluation/speed-comparison", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getSpeedComparisons: () =>
    request<ResolutionSpeedSummary>("/api/evaluation/speed-comparison"),
  submitUserFeedback: (payload: {
    tester_name: string;
    task_completed: boolean;
    found_solution: boolean;
    question_formulation_easy: boolean;
    time_to_solution_seconds: number;
    difficulty_faced: string;
    suggested_improvement: string;
  }) =>
    request<UserFeedbackItem>("/api/evaluation/feedback", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getUserFeedback: () => request<UserFeedbackSummary>("/api/evaluation/feedback"),

  // Admin
  getUsers: () => request<User[]>("/api/admin/users"),
  updateUserRole: (userId: string, role_name: UserRole, is_active?: boolean) =>
    request<User>(`/api/admin/users/${userId}`, {
      method: "PATCH",
      body: JSON.stringify({ role_name, is_active }),
    }),
  getRoles: () => request<RoleInfo[]>("/api/admin/roles"),
  createDepartment: (payload: { name: string; name_ar: string; name_en: string; description: string }) =>
    request<Department>("/api/admin/departments", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getActivityLogs: () => request<ActivityLog[]>("/api/admin/logs"),
  getAIStatus: () => request<AIStatus>("/api/admin/ai-status"),
};
