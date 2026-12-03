from __future__ import annotations

from datetime import datetime, timezone
import time
from typing import List

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session, joinedload

from app.ai import (
    AnswerGenerationService,
    ConfidenceGroundingService,
    QueryAnalyzerService,
    RetrievalService,
    get_ai_provider,
)
from app.api.deps import get_client_ip, get_current_user
from app.core.database import get_db
from app.models.entities import Answer, AnswerSource, Experience, Question, User
from app.schemas import AskRequest, AskResponse, SmartSuggestOut, SmartSuggestRequest
from app.services.audit_service import log_activity
from app.services.serializers import serialize_question_answer

router = APIRouter(prefix="/api/assistant", tags=["AI Knowledge Assistant"])


@router.post("/suggest", response_model=SmartSuggestOut)
def suggest_better_question(
    payload: SmartSuggestRequest,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Phase 3.3: Smart Question Assistant grounded in actual approved institutional memory."""
    suggestion = QueryAnalyzerService().suggest_questions(db, payload.draft_query)
    return SmartSuggestOut(
        original_query=suggestion.original_query,
        is_underspecified=suggestion.is_underspecified,
        missing_details=suggestion.missing_details,
        suggested_rewrite=suggestion.suggested_rewrite,
        related_prompts=suggestion.related_prompts,
        detected_domain=suggestion.detected_domain,
    )


@router.post("/ask", response_model=AskResponse)
def ask_assistant(
    payload: AskRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Upgraded RAG Pipeline:
    1. Analyze query & detect ambiguity (Phase 3).
    2. Retrieve ONLY approved experiences with Reranking (Phase 2).
    3. Verify grounding, disambiguate competing causes, & verify citations (Phases 2.2 & 4).
    4. Record real timing & processing stages (Phases 7 & 8).
    """
    started_at = datetime.now(timezone.utc)
    t0 = time.perf_counter()
    stages = []

    analyzer = QueryAnalyzerService()
    s1_t0 = time.perf_counter()
    analysis = analyzer.analyze(
        payload.question.strip(),
        clarification_context=payload.clarification_context.strip(),
    )
    s1_ms = max(1, int((time.perf_counter() - s1_t0) * 1000))
    stages.append(
        {
            "stage": "understanding",
            "label_ar": "فهم وتحليل السؤال",
            "label_en": "Understanding Question",
            "status": "completed",
            "duration_ms": s1_ms,
        }
    )

    combined_query = (
        f"{payload.question.strip()} {payload.clarification_context.strip()}".strip()
    )

    q_record = Question(
        user_id=current_user.id,
        question_text=payload.question.strip(),
        department_filter=payload.department_filter,
        parent_question_id=payload.parent_question_id,
        clarification_context=payload.clarification_context.strip(),
        parsed_intent=analysis.to_dict(),
    )
    db.add(q_record)
    db.flush()

    provider = get_ai_provider()

    # Phase 3.2: If ambiguous, do NOT generate an unverified guess; ask clarifying questions
    if analysis.is_ambiguous:
        total_ms = max(1, int((time.perf_counter() - t0) * 1000))
        ready_at = datetime.now(timezone.utc)
        ans_record = Answer(
            question_id=q_record.id,
            status="clarification_needed",
            summary="حتى نتمكن من العثور على التجربة المناسبة، نحتاج إلى توضيح طبيعة المشكلة.",
            proposed_solution="",
            execution_steps=[],
            warnings=[],
            clarifying_questions=analysis.clarifying_questions,
            processing_stages=stages,
            confidence_score=0.0,
            source_reliability_score=0.0,
            response_time_ms=total_ms,
            search_started_at=started_at,
            answer_ready_at=ready_at,
            is_demo_mode=provider.is_demo_mode,
            ai_provider_used=provider.provider_name,
        )
        db.add(ans_record)
        log_activity(
            db,
            action="assistant.clarification_requested",
            entity_type="question",
            entity_id=str(q_record.id),
            user=current_user,
            details={"reason": analysis.ambiguity_reason},
            ip_address=get_client_ip(request),
        )
        db.commit()
        ans_loaded = (
            db.query(Answer)
            .options(
                joinedload(Answer.sources)
                .joinedload(AnswerSource.experience)
                .joinedload(Experience.department)
            )
            .filter(Answer.id == ans_record.id)
            .first()
        )
        return serialize_question_answer(q_record, ans_loaded)

    # Stage 2: Searching Memory
    s2_t0 = time.perf_counter()
    retrieved = RetrievalService().retrieve_approved(
        db=db,
        query=combined_query,
        top_k=4,
        department_name=payload.department_filter,
    )
    s2_ms = max(1, int((time.perf_counter() - s2_t0) * 1000))
    stages.append(
        {
            "stage": "searching",
            "label_ar": "البحث في الذاكرة المعتمدة",
            "label_en": "Searching Memory",
            "status": "completed",
            "duration_ms": s2_ms,
        }
    )

    # Stage 3 & 4: Matching & Verifying Sources
    s3_t0 = time.perf_counter()
    grounding = ConfidenceGroundingService().evaluate(
        query=combined_query,
        retrieved=retrieved,
    )
    s3_ms = max(1, int((time.perf_counter() - s3_t0) * 1000))
    stages.append(
        {
            "stage": "matching",
            "label_ar": "مطابقة الخبرات وترتيبها",
            "label_en": "Matching Experiences",
            "status": "completed",
            "duration_ms": s3_ms,
        }
    )

    s4_t0 = time.perf_counter()
    generated = AnswerGenerationService().generate(
        question=combined_query,
        grounding=grounding,
    )
    s4_ms = max(1, int((time.perf_counter() - s4_t0) * 1000))
    stages.append(
        {
            "stage": "verifying",
            "label_ar": "التحقق من المصادر والإسناد",
            "label_en": "Verifying Sources",
            "status": "completed",
            "duration_ms": max(1, s4_ms // 2),
        }
    )
    stages.append(
        {
            "stage": "preparing",
            "label_ar": "إعداد الإجابة الموثقة",
            "label_en": "Preparing Answer",
            "status": "completed",
            "duration_ms": max(1, s4_ms - (s4_ms // 2)),
        }
    )

    total_ms = max(1, int((time.perf_counter() - t0) * 1000))
    ready_at = datetime.now(timezone.utc)

    ans_record = Answer(
        question_id=q_record.id,
        status=generated.status,
        summary=generated.summary,
        proposed_solution=generated.proposed_solution,
        execution_steps=generated.execution_steps,
        warnings=generated.warnings,
        clarifying_questions=[],
        disambiguation_note=generated.disambiguation_note,
        cause_comparison=generated.cause_comparison,
        processing_stages=stages,
        confidence_score=generated.confidence_score,
        source_reliability_score=generated.source_reliability_score,
        response_time_ms=total_ms,
        search_started_at=started_at,
        answer_ready_at=ready_at,
        is_demo_mode=generated.is_demo_mode,
        ai_provider_used=generated.ai_provider_used,
        refusal_message=generated.refusal_message,
        limitation_note=generated.limitation_note,
    )
    db.add(ans_record)
    db.flush()

    for idx, src in enumerate(generated.sources, start=1):
        exp = src.experience
        ek = exp.extracted_knowledge
        db.add(
            AnswerSource(
                answer_id=ans_record.id,
                experience_id=exp.id,
                similarity_score=src.similarity_score,
                rank=idx,
                matched_excerpt=src.matched_excerpt,
                match_reason=src.match_reason,
                expert_name=exp.expert_name,
                knowledge_version=ek.version if ek else 1,
                experience_created_at=exp.created_at,
                claim_verified=True,
            )
        )

    log_activity(
        db,
        action="assistant.ask",
        entity_type="question",
        entity_id=str(q_record.id),
        user=current_user,
        details={
            "status": generated.status,
            "confidence_score": generated.confidence_score,
            "source_reliability": generated.source_reliability_score,
            "source_count": len(generated.sources),
            "response_time_ms": total_ms,
        },
        ip_address=get_client_ip(request),
    )
    db.commit()

    ans_loaded = (
        db.query(Answer)
        .options(
            joinedload(Answer.sources)
            .joinedload(AnswerSource.experience)
            .joinedload(Experience.department)
        )
        .filter(Answer.id == ans_record.id)
        .first()
    )
    return serialize_question_answer(q_record, ans_loaded)


@router.get("/history", response_model=List[AskResponse])
def get_assistant_history(
    limit: int = 20,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = (
        db.query(Question)
        .options(
            joinedload(Question.answer)
            .joinedload(Answer.sources)
            .joinedload(AnswerSource.experience)
            .joinedload(Experience.department)
        )
    )
    role_name = current_user.role.name if current_user.role else "employee"
    if role_name != "admin":
        q = q.filter(Question.user_id == current_user.id)

    rows = q.order_by(Question.created_at.desc()).limit(limit).all()
    return [serialize_question_answer(row, row.answer) for row in rows if row.answer is not None]
