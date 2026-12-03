from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, List, Optional

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.types import GUID, JSONBCompat, VectorCompat


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Role(Base):
    __tablename__ = "roles"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    display_name_ar: Mapped[str] = mapped_column(String(100), nullable=False)
    display_name_en: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    permissions: Mapped[List[str]] = mapped_column(JSONBCompat(), default=list, nullable=False)

    users: Mapped[List["User"]] = relationship(back_populates="role")


class Department(Base):
    __tablename__ = "departments"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False, index=True)
    name_ar: Mapped[str] = mapped_column(String(150), nullable=False)
    name_en: Mapped[str] = mapped_column(String(150), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    users: Mapped[List["User"]] = relationship(back_populates="department")
    experiences: Mapped[List["Experience"]] = relationship(back_populates="department")


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("roles.id"), nullable=False)
    department_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        GUID(), ForeignKey("departments.id"), nullable=True
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_demo_account: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    role: Mapped["Role"] = relationship(back_populates="users")
    department: Mapped[Optional["Department"]] = relationship(back_populates="users")
    experiences: Mapped[List["Experience"]] = relationship(
        back_populates="expert_user", foreign_keys="Experience.expert_id"
    )
    questions: Mapped[List["Question"]] = relationship(back_populates="user")


class Experience(Base):
    __tablename__ = "experiences"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    title: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    expert_name: Mapped[str] = mapped_column(String(150), nullable=False, index=True)
    expert_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        GUID(), ForeignKey("users.id"), nullable=True
    )
    department_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("departments.id"), nullable=False, index=True
    )
    problem_type: Mapped[str] = mapped_column(String(150), nullable=False)

    # Original preserved human experience fields (never deleted when extracted knowledge is edited)
    raw_description: Mapped[str] = mapped_column(Text, nullable=False)
    symptoms_raw: Mapped[str] = mapped_column(Text, default="", nullable=False)
    incident_context: Mapped[str] = mapped_column(Text, default="", nullable=False)
    possible_causes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    tools_used: Mapped[List[str]] = mapped_column(JSONBCompat(), default=list, nullable=False)
    solution_steps_raw: Mapped[str] = mapped_column(Text, default="", nullable=False)
    final_outcome: Mapped[str] = mapped_column(Text, default="", nullable=False)
    lessons_learned: Mapped[str] = mapped_column(Text, default="", nullable=False)
    warnings_raw: Mapped[str] = mapped_column(Text, default="", nullable=False)
    unknown_fields: Mapped[List[str]] = mapped_column(JSONBCompat(), default=list, nullable=False)
    keywords: Mapped[List[str]] = mapped_column(JSONBCompat(), default=list, nullable=False)

    # Voice capture metadata
    capture_method: Mapped[str] = mapped_column(String(20), default="text", nullable=False)
    audio_file_path: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    audio_duration_seconds: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    audio_transcript: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Workflow status: draft | processing | extracted | pending_review | approved | rejected
    status: Mapped[str] = mapped_column(String(30), default="pending_review", nullable=False, index=True)
    is_demo_synthetic: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    source_reference: Mapped[str] = mapped_column(String(255), default="", nullable=False)

    approved_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        GUID(), ForeignKey("users.id"), nullable=True
    )
    approved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    expert_user: Mapped[Optional["User"]] = relationship(
        back_populates="experiences", foreign_keys=[expert_id]
    )
    approver_user: Mapped[Optional["User"]] = relationship(foreign_keys=[approved_by])
    department: Mapped["Department"] = relationship(back_populates="experiences")
    extracted_knowledge: Mapped[Optional["ExtractedKnowledge"]] = relationship(
        back_populates="experience", uselist=False, cascade="all, delete-orphan"
    )
    revisions: Mapped[List["KnowledgeRevision"]] = relationship(
        back_populates="experience", cascade="all, delete-orphan", order_by="KnowledgeRevision.created_at.desc()"
    )
    embedding_record: Mapped[Optional["ExperienceEmbedding"]] = relationship(
        back_populates="experience", uselist=False, cascade="all, delete-orphan"
    )
    outgoing_relationships: Mapped[List["ExperienceRelationship"]] = relationship(
        back_populates="source_experience",
        foreign_keys="ExperienceRelationship.source_experience_id",
        cascade="all, delete-orphan",
    )
    incoming_relationships: Mapped[List["ExperienceRelationship"]] = relationship(
        back_populates="target_experience",
        foreign_keys="ExperienceRelationship.target_experience_id",
        cascade="all, delete-orphan",
    )


class ExtractedKnowledge(Base):
    __tablename__ = "extracted_knowledge"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    experience_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("experiences.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    problem: Mapped[str] = mapped_column(Text, nullable=False)
    context: Mapped[str] = mapped_column(Text, default="", nullable=False)
    root_cause: Mapped[str] = mapped_column(Text, default="", nullable=False)
    symptoms: Mapped[List[str]] = mapped_column(JSONBCompat(), default=list, nullable=False)
    tools: Mapped[List[str]] = mapped_column(JSONBCompat(), default=list, nullable=False)
    solution_steps: Mapped[List[str]] = mapped_column(JSONBCompat(), default=list, nullable=False)
    outcome: Mapped[str] = mapped_column(Text, default="", nullable=False)
    lessons_learned: Mapped[List[str]] = mapped_column(JSONBCompat(), default=list, nullable=False)
    warnings: Mapped[List[str]] = mapped_column(JSONBCompat(), default=list, nullable=False)
    missing_information: Mapped[List[str]] = mapped_column(JSONBCompat(), default=list, nullable=False)
    keywords: Mapped[List[str]] = mapped_column(JSONBCompat(), default=list, nullable=False)

    # ai_extracted | pending_review | human_approved | draft | rejected
    review_badge: Mapped[str] = mapped_column(String(40), default="ai_extracted", nullable=False)
    ai_provider_used: Mapped[str] = mapped_column(String(60), default="demo", nullable=False)
    is_demo_mode: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    reviewed_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        GUID(), ForeignKey("users.id"), nullable=True
    )
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    review_notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    experience: Mapped["Experience"] = relationship(back_populates="extracted_knowledge")
    reviewer: Mapped[Optional["User"]] = relationship(foreign_keys=[reviewed_by])


class KnowledgeRevision(Base):
    __tablename__ = "knowledge_revisions"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    experience_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("experiences.id", ondelete="CASCADE"), nullable=False, index=True
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    edited_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    editor_email: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    action: Mapped[str] = mapped_column(String(50), nullable=False)
    snapshot: Mapped[dict[str, Any]] = mapped_column(JSONBCompat(), default=dict, nullable=False)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    experience: Mapped["Experience"] = relationship(back_populates="revisions")


class ExperienceEmbedding(Base):
    __tablename__ = "experience_embeddings"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    experience_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("experiences.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    content_text: Mapped[str] = mapped_column(Text, nullable=False)
    embedding: Mapped[List[float]] = mapped_column(VectorCompat(384), nullable=False)
    model_name: Mapped[str] = mapped_column(String(100), default="local-bilingual-v1", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    experience: Mapped["Experience"] = relationship(back_populates="embedding_record")


class ExperienceRelationship(Base):
    __tablename__ = "experience_relationships"
    __table_args__ = (
        UniqueConstraint("source_experience_id", "target_experience_id", name="uq_exp_pair"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    source_experience_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("experiences.id", ondelete="CASCADE"), nullable=False, index=True
    )
    target_experience_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("experiences.id", ondelete="CASCADE"), nullable=False, index=True
    )
    similarity_score: Mapped[float] = mapped_column(Float, nullable=False)
    relationship_type: Mapped[str] = mapped_column(String(60), default="semantic_related", nullable=False)
    similarities: Mapped[List[str]] = mapped_column(JSONBCompat(), default=list, nullable=False)
    differences: Mapped[List[str]] = mapped_column(JSONBCompat(), default=list, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    source_experience: Mapped["Experience"] = relationship(
        back_populates="outgoing_relationships", foreign_keys=[source_experience_id]
    )
    target_experience: Mapped["Experience"] = relationship(
        back_populates="incoming_relationships", foreign_keys=[target_experience_id]
    )


class Question(Base):
    __tablename__ = "questions"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        GUID(), ForeignKey("users.id"), nullable=True
    )
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    department_filter: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    parent_question_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), nullable=True)
    clarification_context: Mapped[str] = mapped_column(Text, default="", nullable=False)
    parsed_intent: Mapped[dict[str, Any]] = mapped_column(JSONBCompat(), default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    user: Mapped[Optional["User"]] = relationship(back_populates="questions")
    answer: Mapped[Optional["Answer"]] = relationship(
        back_populates="question", uselist=False, cascade="all, delete-orphan"
    )


class Answer(Base):
    __tablename__ = "answers"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    question_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("questions.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    # grounded | partial | insufficient | clarification_needed
    status: Mapped[str] = mapped_column(String(30), nullable=False)
    summary: Mapped[str] = mapped_column(Text, default="", nullable=False)
    proposed_solution: Mapped[str] = mapped_column(Text, default="", nullable=False)
    execution_steps: Mapped[List[str]] = mapped_column(JSONBCompat(), default=list, nullable=False)
    warnings: Mapped[List[str]] = mapped_column(JSONBCompat(), default=list, nullable=False)
    clarifying_questions: Mapped[List[str]] = mapped_column(JSONBCompat(), default=list, nullable=False)
    disambiguation_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    cause_comparison: Mapped[List[dict[str, Any]]] = mapped_column(JSONBCompat(), default=list, nullable=False)
    processing_stages: Mapped[List[dict[str, Any]]] = mapped_column(JSONBCompat(), default=list, nullable=False)
    confidence_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    source_reliability_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    response_time_ms: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    search_started_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    answer_ready_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    is_demo_mode: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    ai_provider_used: Mapped[str] = mapped_column(String(60), default="demo", nullable=False)
    refusal_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    limitation_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    question: Mapped["Question"] = relationship(back_populates="answer")
    sources: Mapped[List["AnswerSource"]] = relationship(
        back_populates="answer", cascade="all, delete-orphan", order_by="AnswerSource.rank"
    )


class AnswerSource(Base):
    __tablename__ = "answer_sources"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    answer_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("answers.id", ondelete="CASCADE"), nullable=False, index=True
    )
    experience_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("experiences.id", ondelete="CASCADE"), nullable=False
    )
    similarity_score: Mapped[float] = mapped_column(Float, nullable=False)
    rank: Mapped[int] = mapped_column(Integer, nullable=False)
    matched_excerpt: Mapped[str] = mapped_column(Text, default="", nullable=False)
    match_reason: Mapped[str] = mapped_column(Text, default="", nullable=False)
    expert_name: Mapped[str] = mapped_column(String(150), default="", nullable=False)
    knowledge_version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    experience_created_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    claim_verified: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    answer: Mapped["Answer"] = relationship(back_populates="sources")
    experience: Mapped["Experience"] = relationship()


class EvaluationQuestion(Base):
    __tablename__ = "evaluation_questions"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    reference_answer: Mapped[str] = mapped_column(Text, nullable=False)
    expected_experience_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        GUID(), ForeignKey("experiences.id", ondelete="SET NULL"), nullable=True
    )
    expected_keywords: Mapped[List[str]] = mapped_column(JSONBCompat(), default=list, nullable=False)
    category: Mapped[str] = mapped_column(String(100), default="general", nullable=False)
    should_refuse: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    expected_experience: Mapped[Optional["Experience"]] = relationship()
    results: Mapped[List["EvaluationResult"]] = relationship(
        back_populates="evaluation_question", cascade="all, delete-orphan"
    )


class EvaluationResult(Base):
    __tablename__ = "evaluation_results"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    run_id: Mapped[uuid.UUID] = mapped_column(GUID(), nullable=False, index=True)
    evaluation_question_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("evaluation_questions.id", ondelete="CASCADE"), nullable=False
    )
    system_answer: Mapped[str] = mapped_column(Text, nullable=False)
    retrieved_experience_ids: Mapped[List[str]] = mapped_column(JSONBCompat(), default=list, nullable=False)
    top_similarity_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    is_correct: Mapped[bool] = mapped_column(Boolean, nullable=False)
    source_verified: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    problem_understood: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    response_time_ms: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    match_details: Mapped[str] = mapped_column(Text, default="", nullable=False)
    evaluated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    evaluation_question: Mapped["EvaluationQuestion"] = relationship(back_populates="results")


class ResolutionComparison(Base):
    __tablename__ = "resolution_comparisons"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    case_title: Mapped[str] = mapped_column(String(255), nullable=False)
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    traditional_seconds: Mapped[float] = mapped_column(Float, nullable=False)
    ai_seconds: Mapped[float] = mapped_column(Float, nullable=False)
    time_reduction_percent: Mapped[float] = mapped_column(Float, nullable=False)
    found_verified_source: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class UserFeedback(Base):
    __tablename__ = "user_feedback"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    tester_name: Mapped[str] = mapped_column(String(150), nullable=False)
    task_completed: Mapped[bool] = mapped_column(Boolean, nullable=False)
    found_solution: Mapped[bool] = mapped_column(Boolean, nullable=False)
    question_formulation_easy: Mapped[bool] = mapped_column(Boolean, nullable=False)
    time_to_solution_seconds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    difficulty_faced: Mapped[str] = mapped_column(Text, default="", nullable=False)
    suggested_improvement: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class ActivityLog(Base):
    __tablename__ = "activity_logs"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    user_email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    action: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    entity_type: Mapped[str] = mapped_column(String(100), nullable=False)
    entity_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    details: Mapped[dict[str, Any]] = mapped_column(JSONBCompat(), default=dict, nullable=False)
    ip_address: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
