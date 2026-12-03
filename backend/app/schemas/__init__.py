from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Optional
import uuid

from pydantic import BaseModel, EmailStr, Field


# ---------- Auth & Users ----------
class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: "UserOut"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=4, max_length=128)


class RegisterRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=150)
    password: str = Field(min_length=6, max_length=128)
    department_id: Optional[uuid.UUID] = None


class DemoLoginRequest(BaseModel):
    role: str = Field(default="expert", pattern="^(expert|employee|admin)$")


class RoleOut(BaseModel):
    id: uuid.UUID
    name: str
    display_name_ar: str
    display_name_en: str
    description: str
    permissions: List[str]

    model_config = {"from_attributes": True}


class DepartmentOut(BaseModel):
    id: uuid.UUID
    name: str
    name_ar: str
    name_en: str
    description: str

    model_config = {"from_attributes": True}


class DepartmentCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    name_ar: str = Field(min_length=2, max_length=150)
    name_en: str = Field(min_length=2, max_length=150)
    description: str = ""


class UserOut(BaseModel):
    id: uuid.UUID
    email: EmailStr
    full_name: str
    role: str
    role_display_ar: str
    role_display_en: str
    department_id: Optional[uuid.UUID] = None
    department_name_ar: Optional[str] = None
    department_name_en: Optional[str] = None
    is_active: bool
    is_demo_account: bool
    created_at: datetime


class UserRoleUpdate(BaseModel):
    role_name: str = Field(pattern="^(expert|employee|admin)$")
    is_active: Optional[bool] = None
    department_id: Optional[uuid.UUID] = None


# ---------- Experiences & Extracted Knowledge ----------
class ExtractedKnowledgeBase(BaseModel):
    problem: str
    context: str = ""
    root_cause: str = ""
    symptoms: List[str] = Field(default_factory=list)
    tools: List[str] = Field(default_factory=list)
    solution_steps: List[str] = Field(default_factory=list)
    outcome: str = ""
    lessons_learned: List[str] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)
    missing_information: List[str] = Field(default_factory=list)
    keywords: List[str] = Field(default_factory=list)


class ExtractedKnowledgeUpdate(ExtractedKnowledgeBase):
    review_notes: Optional[str] = ""


class ExtractedKnowledgeOut(ExtractedKnowledgeBase):
    id: uuid.UUID
    experience_id: uuid.UUID
    review_badge: str
    ai_provider_used: str
    is_demo_mode: bool
    reviewed_by: Optional[uuid.UUID] = None
    reviewed_at: Optional[datetime] = None
    review_notes: str = ""
    version: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class KnowledgeRevisionOut(BaseModel):
    id: uuid.UUID
    experience_id: uuid.UUID
    version: int
    editor_email: str
    action: str
    snapshot: Dict[str, Any]
    notes: str
    created_at: datetime

    model_config = {"from_attributes": True}


class CompletenessCheckRequest(BaseModel):
    raw_description: str = ""
    symptoms_raw: str = ""
    incident_context: str = ""
    possible_causes: str = ""
    solution_steps_raw: str = ""
    final_outcome: str = ""
    warnings_raw: str = ""
    unknown_fields: List[str] = Field(default_factory=list)


class CompletenessCheckOut(BaseModel):
    is_complete: bool
    missing_prompts: List[str]
    completeness_score: float


class ExperienceCreate(BaseModel):
    title: str = Field(min_length=3, max_length=255)
    expert_name: str = Field(min_length=2, max_length=150)
    department_id: uuid.UUID
    problem_type: str = Field(min_length=2, max_length=150)
    raw_description: str = Field(min_length=10)
    symptoms_raw: str = ""
    incident_context: str = ""
    possible_causes: str = ""
    tools_used: List[str] = Field(default_factory=list)
    solution_steps_raw: str = ""
    final_outcome: str = ""
    lessons_learned: str = ""
    warnings_raw: str = ""
    unknown_fields: List[str] = Field(default_factory=list)
    keywords: List[str] = Field(default_factory=list)
    capture_method: str = Field(default="text", pattern="^(text|voice)$")
    audio_transcript: Optional[str] = None
    audio_duration_seconds: Optional[int] = None
    auto_extract: bool = True


class ExperienceUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=255)
    expert_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    department_id: Optional[uuid.UUID] = None
    problem_type: Optional[str] = None
    raw_description: Optional[str] = Field(default=None, min_length=10)
    symptoms_raw: Optional[str] = None
    incident_context: Optional[str] = None
    possible_causes: Optional[str] = None
    tools_used: Optional[List[str]] = None
    solution_steps_raw: Optional[str] = None
    final_outcome: Optional[str] = None
    lessons_learned: Optional[str] = None
    warnings_raw: Optional[str] = None
    unknown_fields: Optional[List[str]] = None
    keywords: Optional[List[str]] = None
    audio_transcript: Optional[str] = None


class ReviewActionRequest(BaseModel):
    notes: str = ""
    knowledge_override: Optional[ExtractedKnowledgeUpdate] = None


class ExperienceOut(BaseModel):
    id: uuid.UUID
    title: str
    expert_name: str
    expert_id: Optional[uuid.UUID] = None
    department_id: uuid.UUID
    department_name_ar: str = ""
    department_name_en: str = ""
    problem_type: str
    raw_description: str
    symptoms_raw: str = ""
    incident_context: str = ""
    possible_causes: str
    tools_used: List[str]
    solution_steps_raw: str
    final_outcome: str
    lessons_learned: str
    warnings_raw: str = ""
    unknown_fields: List[str] = Field(default_factory=list)
    keywords: List[str]
    capture_method: str
    audio_duration_seconds: Optional[int] = None
    audio_transcript: Optional[str] = None
    status: str
    is_demo_synthetic: bool
    source_reference: str
    approved_by: Optional[uuid.UUID] = None
    approved_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    extracted_knowledge: Optional[ExtractedKnowledgeOut] = None


class ExtractRequest(BaseModel):
    experience_id: uuid.UUID


class TranscriptionOut(BaseModel):
    transcript: str
    audio_file_id: str
    duration_seconds: Optional[int] = None
    is_demo_mode: bool
    provider: str
    notice: str


# ---------- Knowledge & Related Graph ----------
class KnowledgeSearchItem(BaseModel):
    experience: ExperienceOut
    similarity_score: Optional[float] = None


class RelatedExperienceLinkOut(BaseModel):
    experience: ExperienceOut
    similarity_score: float
    relationship_type: str
    similarities: List[str]
    differences: List[str]


class RelatedGraphOut(BaseModel):
    primary: ExperienceOut
    related: List[RelatedExperienceLinkOut]


# ---------- AI Assistant ----------
class SmartSuggestRequest(BaseModel):
    draft_query: str = ""


class SmartSuggestOut(BaseModel):
    original_query: str
    is_underspecified: bool
    missing_details: List[str]
    suggested_rewrite: str
    related_prompts: List[str]
    detected_domain: str


class AskRequest(BaseModel):
    question: str = Field(min_length=3, max_length=1000)
    department_filter: Optional[str] = None
    clarification_context: str = ""
    parent_question_id: Optional[uuid.UUID] = None


class AnswerSourceOut(BaseModel):
    experience_id: uuid.UUID
    title: str
    expert_name: str
    department_name_ar: str
    department_name_en: str
    similarity_score: float
    rank: int
    matched_excerpt: str
    match_reason: str = ""
    original_problem: str = ""
    recorded_solution: str = ""
    knowledge_version: int = 1
    experience_created_at: Optional[datetime] = None
    claim_verified: bool = True
    is_demo_synthetic: bool


class ProcessingStageOut(BaseModel):
    stage: str
    label_ar: str
    label_en: str
    status: str
    duration_ms: int


class CauseComparisonItem(BaseModel):
    experience_id: str
    title: str
    root_cause: str
    context: str
    solution_summary: str
    difference_note: str


class AskResponse(BaseModel):
    question_id: uuid.UUID
    question_text: str
    status: str  # grounded | partial | insufficient | clarification_needed
    summary: str
    proposed_solution: str
    execution_steps: List[str]
    warnings: List[str]
    clarifying_questions: List[str] = Field(default_factory=list)
    disambiguation_note: Optional[str] = None
    cause_comparison: List[CauseComparisonItem] = Field(default_factory=list)
    processing_stages: List[ProcessingStageOut] = Field(default_factory=list)
    parsed_intent: Dict[str, Any] = Field(default_factory=dict)
    confidence_score: float
    source_reliability_score: float = 0.0
    response_time_ms: Optional[int] = None
    is_demo_mode: bool
    ai_provider_used: str
    refusal_message: Optional[str] = None
    limitation_note: Optional[str] = None
    sources: List[AnswerSourceOut]
    created_at: datetime


# ---------- Evaluation Center, Speed & User Testing ----------
class EvaluationQuestionOut(BaseModel):
    id: uuid.UUID
    question_text: str
    reference_answer: str
    expected_experience_id: Optional[uuid.UUID] = None
    expected_experience_title: Optional[str] = None
    expected_keywords: List[str]
    category: str
    should_refuse: bool


class EvaluationResultOut(BaseModel):
    id: uuid.UUID
    run_id: uuid.UUID
    evaluation_question_id: uuid.UUID
    question_text: str
    reference_answer: str
    system_answer: str
    retrieved_experience_ids: List[str]
    retrieved_titles: List[str]
    top_similarity_score: float
    is_correct: bool
    source_verified: bool = True
    problem_understood: bool = True
    response_time_ms: int = 0
    match_details: str
    evaluated_at: datetime


class EvaluationSummaryOut(BaseModel):
    has_run: bool
    run_id: Optional[uuid.UUID] = None
    total_questions: int
    correct_count: int
    incorrect_count: int
    accuracy_percent: Optional[float] = None
    source_reliability_percent: Optional[float] = None
    problem_understanding_percent: Optional[float] = None
    avg_response_time_ms: Optional[float] = None
    evaluated_at: Optional[datetime] = None
    results: List[EvaluationResultOut]


class ExtendedCaseResult(BaseModel):
    case_name: str
    category: str
    query: str
    expected_behavior: str
    actual_status: str
    passed: bool
    details: str


class ExtendedEvaluationOut(BaseModel):
    total_cases: int
    passed_cases: int
    pass_rate_percent: float
    cases: List[ExtendedCaseResult]


class ResolutionComparisonCreate(BaseModel):
    case_title: str = Field(min_length=2, max_length=255)
    question_text: str = Field(min_length=3)
    traditional_seconds: float = Field(gt=0)
    ai_seconds: Optional[float] = Field(default=None, gt=0)
    notes: str = ""


class ResolutionComparisonOut(BaseModel):
    id: uuid.UUID
    case_title: str
    question_text: str
    traditional_seconds: float
    ai_seconds: float
    time_reduction_percent: float
    found_verified_source: bool
    notes: str
    created_at: datetime

    model_config = {"from_attributes": True}


class ResolutionSpeedSummaryOut(BaseModel):
    has_measurements: bool
    total_comparisons: int
    avg_traditional_seconds: Optional[float] = None
    avg_ai_seconds: Optional[float] = None
    avg_time_reduction_percent: Optional[float] = None
    items: List[ResolutionComparisonOut]


class UserFeedbackCreate(BaseModel):
    tester_name: str = Field(min_length=2, max_length=150)
    task_completed: bool
    found_solution: bool
    question_formulation_easy: bool
    time_to_solution_seconds: int = Field(ge=1)
    difficulty_faced: str = ""
    suggested_improvement: str = ""


class UserFeedbackOut(UserFeedbackCreate):
    id: uuid.UUID
    created_at: datetime

    model_config = {"from_attributes": True}


class UserFeedbackSummaryOut(BaseModel):
    total_responses: int
    task_completion_rate: Optional[float] = None
    solution_found_rate: Optional[float] = None
    avg_time_seconds: Optional[float] = None
    items: List[UserFeedbackOut]


# ---------- Dashboard & Admin ----------
class DomainStat(BaseModel):
    department_name_ar: str
    department_name_en: str
    count: int


class GrowthPoint(BaseModel):
    label: str
    total: int
    approved: int


class DashboardStatsOut(BaseModel):
    total_experiences: int
    approved_experiences: int
    pending_review_experiences: int
    draft_or_rejected_experiences: int
    total_questions_asked: int
    retrieval_success_rate: Optional[float] = None
    source_reliability_rate: Optional[float] = None
    avg_time_reduction_percent: Optional[float] = None
    evaluation_has_run: bool
    ai_mode: str
    is_demo_mode: bool
    recent_experiences: List[ExperienceOut]
    recent_questions: List[AskResponse]
    top_departments: List[DomainStat]
    knowledge_growth: List[GrowthPoint]


class ActivityLogOut(BaseModel):
    id: uuid.UUID
    user_email: Optional[str] = None
    action: str
    entity_type: str
    entity_id: Optional[str] = None
    details: Dict[str, Any]
    ip_address: Optional[str] = None
    created_at: datetime


class AIStatusOut(BaseModel):
    provider: str
    is_demo_mode: bool
    connected: bool
    chat_model: str
    embedding_model: str
    stt_model: str
    has_api_key: bool
    database_dialect: str
