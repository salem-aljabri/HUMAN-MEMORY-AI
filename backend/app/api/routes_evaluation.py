from __future__ import annotations

from typing import List
import uuid

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session, joinedload

from app.ai import (
    AnswerGenerationService,
    ConfidenceGroundingService,
    RetrievalService,
)
from app.ai.text_utils import normalize_text
from app.api.deps import get_client_ip, get_current_user
from app.core.database import get_db
from app.models.entities import (
    EvaluationQuestion,
    EvaluationResult,
    Experience,
    User,
)
from app.schemas import (
    EvaluationQuestionOut,
    EvaluationResultOut,
    EvaluationSummaryOut,
)
from app.services.audit_service import log_activity

router = APIRouter(prefix="/api/evaluation", tags=["Evaluation Center"])


@router.get("/questions", response_model=List[EvaluationQuestionOut])
def list_evaluation_questions(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    rows = (
        db.query(EvaluationQuestion)
        .options(joinedload(EvaluationQuestion.expected_experience))
        .order_by(EvaluationQuestion.created_at.asc())
        .all()
    )
    return [
        EvaluationQuestionOut(
            id=r.id,
            question_text=r.question_text,
            reference_answer=r.reference_answer,
            expected_experience_id=r.expected_experience_id,
            expected_experience_title=(
                r.expected_experience.title if r.expected_experience else None
            ),
            expected_keywords=list(r.expected_keywords or []),
            category=r.category,
            should_refuse=r.should_refuse,
        )
        for r in rows
    ]


@router.post("/run", response_model=EvaluationSummaryOut)
def run_evaluation(
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Execute live retrieval + grounding evaluation across all seeded test questions."""
    questions = (
        db.query(EvaluationQuestion)
        .options(joinedload(EvaluationQuestion.expected_experience))
        .order_by(EvaluationQuestion.created_at.asc())
        .all()
    )

    run_id = uuid.uuid4()
    retrieval_svc = RetrievalService()
    grounding_svc = ConfidenceGroundingService()
    answer_svc = AnswerGenerationService()

    results_out: List[EvaluationResultOut] = []
    correct_count = 0

    for eq in questions:
        retrieved = retrieval_svc.retrieve_approved(db=db, query=eq.question_text, top_k=3)
        grounding = grounding_svc.evaluate(query=eq.question_text, retrieved=retrieved)
        generated = answer_svc.generate(question=eq.question_text, grounding=grounding)

        retrieved_ids = [str(item.experience.id) for item in generated.sources]
        retrieved_titles = [item.experience.title for item in generated.sources]
        top_score = generated.confidence_score

        if eq.should_refuse:
            is_correct = generated.status == "insufficient"
            match_details = (
                "نجح النظام في الامتناع لعدم وجود مصدر موثق"
                if is_correct
                else "أجاب النظام رغم عدم وجود مصدر"
            )
            system_answer_text = generated.refusal_message or generated.summary
        else:
            expected_id_str = str(eq.expected_experience_id) if eq.expected_experience_id else None
            source_hit = bool(expected_id_str and expected_id_str in retrieved_ids)
            system_answer_text = (
                f"{generated.summary}\n{generated.proposed_solution}".strip()
                if generated.status != "insufficient"
                else (generated.refusal_message or "")
            )
            norm_ans = normalize_text(
                system_answer_text + " " + " ".join(generated.execution_steps)
            )
            kw_hits = sum(
                1 for kw in (eq.expected_keywords or []) if normalize_text(kw) in norm_ans
            )
            kw_ok = kw_hits >= 1 or not eq.expected_keywords
            is_correct = source_hit and generated.status in {"grounded", "partial"} and kw_ok
            match_details = (
                f"تم استرجاع المصدر المتوقع ({'نعم' if source_hit else 'لا'}) | "
                f"تطابق الكلمات المفتاحية: {kw_hits}/{len(eq.expected_keywords or [])}"
            )

        if is_correct:
            correct_count += 1

        res_row = EvaluationResult(
            run_id=run_id,
            evaluation_question_id=eq.id,
            system_answer=system_answer_text,
            retrieved_experience_ids=retrieved_ids,
            top_similarity_score=top_score,
            is_correct=is_correct,
            match_details=match_details,
        )
        db.add(res_row)
        db.flush()

        results_out.append(
            EvaluationResultOut(
                id=res_row.id,
                run_id=run_id,
                evaluation_question_id=eq.id,
                question_text=eq.question_text,
                reference_answer=eq.reference_answer,
                system_answer=res_row.system_answer,
                retrieved_experience_ids=retrieved_ids,
                retrieved_titles=retrieved_titles,
                top_similarity_score=round(top_score, 3),
                is_correct=is_correct,
                match_details=match_details,
                evaluated_at=res_row.evaluated_at,
            )
        )

    log_activity(
        db,
        action="evaluation.run",
        entity_type="evaluation",
        entity_id=str(run_id),
        user=current_user,
        details={"total": len(questions), "correct": correct_count},
        ip_address=get_client_ip(request),
    )
    db.commit()

    total = len(questions)
    accuracy = round((correct_count / total) * 100, 1) if total > 0 else 0.0
    return EvaluationSummaryOut(
        has_run=True,
        run_id=run_id,
        total_questions=total,
        correct_count=correct_count,
        incorrect_count=total - correct_count,
        accuracy_percent=accuracy,
        evaluated_at=results_out[0].evaluated_at if results_out else None,
        results=results_out,
    )


@router.get("/results", response_model=EvaluationSummaryOut)
def get_latest_evaluation_results(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    total_questions = db.query(EvaluationQuestion).count()
    latest = (
        db.query(EvaluationResult)
        .order_by(EvaluationResult.evaluated_at.desc())
        .first()
    )
    if not latest:
        return EvaluationSummaryOut(
            has_run=False,
            run_id=None,
            total_questions=total_questions,
            correct_count=0,
            incorrect_count=0,
            accuracy_percent=None,
            evaluated_at=None,
            results=[],
        )

    rows = (
        db.query(EvaluationResult)
        .options(joinedload(EvaluationResult.evaluation_question))
        .filter(EvaluationResult.run_id == latest.run_id)
        .all()
    )
    exp_map = {
        str(e.id): e.title
        for e in db.query(Experience.id, Experience.title).all()
    }

    results_out: List[EvaluationResultOut] = []
    correct_count = 0
    for r in rows:
        if r.is_correct:
            correct_count += 1
        eq = r.evaluation_question
        ids = list(r.retrieved_experience_ids or [])
        results_out.append(
            EvaluationResultOut(
                id=r.id,
                run_id=r.run_id,
                evaluation_question_id=r.evaluation_question_id,
                question_text=eq.question_text if eq else "",
                reference_answer=eq.reference_answer if eq else "",
                system_answer=r.system_answer,
                retrieved_experience_ids=ids,
                retrieved_titles=[exp_map.get(i, i) for i in ids],
                top_similarity_score=round(r.top_similarity_score, 3),
                is_correct=r.is_correct,
                match_details=r.match_details,
                evaluated_at=r.evaluated_at,
            )
        )

    total = len(rows)
    accuracy = round((correct_count / total) * 100, 1) if total > 0 else 0.0
    return EvaluationSummaryOut(
        has_run=True,
        run_id=latest.run_id,
        total_questions=total,
        correct_count=correct_count,
        incorrect_count=total - correct_count,
        accuracy_percent=accuracy,
        evaluated_at=latest.evaluated_at,
        results=results_out,
    )
