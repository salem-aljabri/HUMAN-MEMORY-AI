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
  context: string;
  root_cause: string;
  symptoms: string[];
  tools: string[];
  solution_steps: string[];
  outcome: string;
  lessons_learned: string[];
  warnings: string[];
  missing_information: string[];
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

export interface KnowledgeRevision {
  id: string;
  experience_id: string;
  version: number;
  editor_email: string;
  action: string;
  snapshot: Record<string, unknown>;
  notes: string;
  created_at: string;
}

export interface CompletenessCheckResult {
  is_complete: boolean;
  missing_prompts: string[];
  completeness_score: number;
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
  symptoms_raw: string;
  incident_context: string;
  possible_causes: string;
  tools_used: string[];
  solution_steps_raw: string;
  final_outcome: string;
  lessons_learned: string;
  warnings_raw: string;
  unknown_fields: string[];
  keywords: string[];
  capture_method: "text" | "voice";
  audio_duration_seconds?: number | null;
  audio_transcript?: string | null;
  status: "draft" | "processing" | "extracted" | "pending_review" | "approved" | "rejected";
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

export interface SmartSuggestion {
  original_query: string;
  is_underspecified: boolean;
  missing_details: string[];
  suggested_rewrite: string;
  related_prompts: string[];
  detected_domain: string;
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
  match_reason: string;
  original_problem: string;
  recorded_solution: string;
  knowledge_version: number;
  experience_created_at?: string | null;
  claim_verified: boolean;
  is_demo_synthetic: boolean;
}

export interface ProcessingStage {
  stage: string;
  label_ar: string;
  label_en: string;
  status: string;
  duration_ms: number;
}

export interface CauseComparisonItem {
  experience_id: string;
  title: string;
  root_cause: string;
  context: string;
  solution_summary: string;
  difference_note: string;
}

export interface AskResponse {
  question_id: string;
  question_text: string;
  status: "grounded" | "partial" | "insufficient" | "clarification_needed";
  summary: string;
  proposed_solution: string;
  execution_steps: string[];
  warnings: string[];
  clarifying_questions: string[];
  disambiguation_note?: string | null;
  cause_comparison: CauseComparisonItem[];
  processing_stages: ProcessingStage[];
  parsed_intent: Record<string, unknown>;
  confidence_score: number;
  source_reliability_score: number;
  response_time_ms?: number | null;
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
  source_verified: boolean;
  problem_understood: boolean;
  response_time_ms: number;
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
  source_reliability_percent?: number | null;
  problem_understanding_percent?: number | null;
  avg_response_time_ms?: number | null;
  evaluated_at?: string | null;
  results: EvaluationResult[];
}

export interface ExtendedCaseResult {
  case_name: string;
  category: string;
  query: string;
  expected_behavior: string;
  actual_status: string;
  passed: boolean;
  details: string;
}

export interface ExtendedEvaluationSummary {
  total_cases: number;
  passed_cases: number;
  pass_rate_percent: number;
  cases: ExtendedCaseResult[];
}

export interface ResolutionComparison {
  id: string;
  case_title: string;
  question_text: string;
  traditional_seconds: number;
  ai_seconds: number;
  time_reduction_percent: number;
  found_verified_source: boolean;
  notes: string;
  created_at: string;
}

export interface ResolutionSpeedSummary {
  has_measurements: boolean;
  total_comparisons: number;
  avg_traditional_seconds?: number | null;
  avg_ai_seconds?: number | null;
  avg_time_reduction_percent?: number | null;
  items: ResolutionComparison[];
}

export interface UserFeedbackItem {
  id: string;
  tester_name: string;
  task_completed: boolean;
  found_solution: boolean;
  question_formulation_easy: boolean;
  time_to_solution_seconds: number;
  difficulty_faced: string;
  suggested_improvement: string;
  created_at: string;
}

export interface UserFeedbackSummary {
  total_responses: number;
  task_completion_rate?: number | null;
  solution_found_rate?: number | null;
  avg_time_seconds?: number | null;
  items: UserFeedbackItem[];
}

export interface DashboardStats {
  total_experiences: number;
  approved_experiences: number;
  pending_review_experiences: number;
  draft_or_rejected_experiences: number;
  total_questions_asked: number;
  retrieval_success_rate?: number | null;
  source_reliability_rate?: number | null;
  avg_time_reduction_percent?: number | null;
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
