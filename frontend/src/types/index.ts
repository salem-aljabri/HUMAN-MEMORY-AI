export type UserRole = "expert" | "employee" | "admin";

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  role_display_ar: string;
  role_display_en: string;
  department_id?: string | null;
  department_name_ar?: string | null;
  department_name_en?: string | null;
  is_active: boolean;
  is_demo_account: boolean;
  created_at: string;
}

export interface Department {
  id: string;
  name: string;
  name_ar: string;
  name_en: string;
  description: string;
}

export interface RoleInfo {
  id: string;
  name: UserRole;
  display_name_ar: string;
  display_name_en: string;
  description: string;
  permissions: string[];
}

export interface ExtractedKnowledge {
  id: string;
  experience_id: string;
  problem: string;
  root_cause: string;
  symptoms: string[];
  tools: string[];
  solution_steps: string[];
  outcome: string;
  lessons_learned: string[];
  warnings: string[];
  keywords: string[];
  review_badge: "ai_extracted" | "pending_review" | "human_approved" | "draft" | "rejected";
  ai_provider_used: string;
  is_demo_mode: boolean;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  review_notes: string;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface Experience {
  id: string;
  title: string;
  expert_name: string;
  expert_id?: string | null;
  department_id: string;
  department_name_ar: string;
  department_name_en: string;
  problem_type: string;
  raw_description: string;
  possible_causes: string;
  tools_used: string[];
  solution_steps_raw: string;
  final_outcome: string;
  lessons_learned: string;
  keywords: string[];
  capture_method: "text" | "voice";
  audio_duration_seconds?: number | null;
  audio_transcript?: string | null;
  status: "draft" | "extracted" | "pending_review" | "approved" | "rejected";
  is_demo_synthetic: boolean;
  source_reference: string;
  approved_by?: string | null;
  approved_at?: string | null;
  created_at: string;
  updated_at: string;
  extracted_knowledge?: ExtractedKnowledge | null;
}

export interface KnowledgeSearchItem {
  experience: Experience;
  similarity_score?: number | null;
}

export interface RelatedExperienceLink {
  experience: Experience;
  similarity_score: number;
  relationship_type: string;
  similarities: string[];
  differences: string[];
}

export interface RelatedGraph {
  primary: Experience;
  related: RelatedExperienceLink[];
}

export interface AnswerSource {
  experience_id: string;
  title: string;
  expert_name: string;
  department_name_ar: string;
  department_name_en: string;
  similarity_score: number;
  rank: number;
  matched_excerpt: string;
  is_demo_synthetic: boolean;
}

export interface AskResponse {
  question_id: string;
  question_text: string;
  status: "grounded" | "partial" | "insufficient";
  summary: string;
  proposed_solution: string;
  execution_steps: string[];
  warnings: string[];
  confidence_score: number;
  is_demo_mode: boolean;
  ai_provider_used: string;
  refusal_message?: string | null;
  limitation_note?: string | null;
  sources: AnswerSource[];
  created_at: string;
}

export interface EvaluationQuestion {
  id: string;
  question_text: string;
  reference_answer: string;
  expected_experience_id?: string | null;
  expected_experience_title?: string | null;
  expected_keywords: string[];
  category: string;
  should_refuse: boolean;
}

export interface EvaluationResult {
  id: string;
  run_id: string;
  evaluation_question_id: string;
  question_text: string;
  reference_answer: string;
  system_answer: string;
  retrieved_experience_ids: string[];
  retrieved_titles: string[];
  top_similarity_score: number;
  is_correct: boolean;
  match_details: string;
  evaluated_at: string;
}

export interface EvaluationSummary {
  has_run: boolean;
  run_id?: string | null;
  total_questions: number;
  correct_count: number;
  incorrect_count: number;
  accuracy_percent?: number | null;
  evaluated_at?: string | null;
  results: EvaluationResult[];
}

export interface DashboardStats {
  total_experiences: number;
  approved_experiences: number;
  pending_review_experiences: number;
  draft_or_rejected_experiences: number;
  total_questions_asked: number;
  retrieval_success_rate?: number | null;
  evaluation_has_run: boolean;
  ai_mode: string;
  is_demo_mode: boolean;
  recent_experiences: Experience[];
  recent_questions: AskResponse[];
  top_departments: { department_name_ar: string; department_name_en: string; count: number }[];
  knowledge_growth: { label: string; total: number; approved: number }[];
}

export interface ActivityLog {
  id: string;
  user_email?: string | null;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  details: Record<string, unknown>;
  ip_address?: string | null;
  created_at: string;
}

export interface AIStatus {
  provider: string;
  is_demo_mode: boolean;
  connected: boolean;
  chat_model: string;
  embedding_model: string;
  stt_model: string;
  has_api_key: boolean;
  database_dialect: string;
}

export interface TranscriptionResult {
  transcript: string;
  audio_file_id: string;
  duration_seconds?: number | null;
  is_demo_mode: boolean;
  provider: string;
  notice: string;
}
