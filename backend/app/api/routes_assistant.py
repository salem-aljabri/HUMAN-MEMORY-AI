from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session, joinedload

from app.ai import (
    AnswerGenerationService,
    ConfidenceGroundingService,
    RetrievalService,
)
from app.api.deps import get_client_ip, get_current_user
from app.core.database import get_db
from app.models.entities import Answer, AnswerSource, Experience, Question, User
from app.schemas import AskRequest, AskResponse
from app.services.audit_service import log_activity
from app.services.serializers import serialize_question_answer

router = APIRouter(prefix="/api/assistant", tags=["AI Knowledge Assistant"])


@router.post("/ask", response_model=AskResponse)
def ask_assistant(
    payload: AskRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    RAG Pipeline:
    1. Retrieve ONLY approved institutional experiences.
    2. Evaluate grounding & enforce strict anti-hallucination policy.
    3. Generate cited answer or explicit refusal.
    """
    q_record = Question(
        user_id=current_user.id,
        question_text=payload.question.strip(),
        department_filter=payload.department_filter,
    )
    db.add(q_record)
    db.flush()

    retrieved = RetrievalService().retrieve_approved(
        db=db,
        query=q_record.question_text,
        top_k=4,
        department_name=payload.department_filter,
    )
    grounding = ConfidenceGroundingService().evaluate(
        query=q_record.question_text,
        retrieved=retrieved,
    )
    generated = AnswerGenerationService().generate(
        question=q_record.question_text,
        grounding=grounding,
    )

    ans_record = Answer(
        question_id=q_record.id,
        status=generated.status,
        summary=generated.summary,
        proposed_solution=generated.proposed_solution,
        execution_steps=generated.execution_steps,
        warnings=generated.warnings,
        confidence_score=generated.confidence_score,
        is_demo_mode=generated.is_demo_mode,
        ai_provider_used=generated.ai_provider_used,
        refusal_message=generated.refusal_message,
        limitation_note=generated.limitation_note,
    )
    db.add(ans_record)
    db.flush()

    for idx, src in enumerate(generated.sources, start=1):
        db.add(
            AnswerSource(
                answer_id=ans_record.id,
                experience_id=src.experience.id,
                similarity_score=src.similarity_score,
                rank=idx,
                matched_excerpt=src.matched_excerpt,
                expert_name=src.experience.expert_name,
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
            "source_count": len(generated.sources),
        },
        ip_address=get_client_ip(request),
    )
    db.commit()

    # Reload with source relationships for clean serialization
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
