from __future__ import annotations

from collections import OrderedDict

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.ai import get_ai_provider
from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.entities import (
    Answer,
    AnswerSource,
    Department,
    EvaluationResult,
    Experience,
    Question,
    ResolutionComparison,
    User,
)
from app.schemas import DashboardStatsOut, DomainStat, GrowthPoint
from app.services.serializers import serialize_experience, serialize_question_answer

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get("/stats", response_model=DashboardStatsOut)
def get_dashboard_stats(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    total_exp = db.query(Experience).count()
    approved_exp = db.query(Experience).filter(Experience.status == "approved").count()
    pending_exp = (
        db.query(Experience)
        .filter(Experience.status.in_(["pending_review", "extracted", "processing"]))
        .count()
    )
    draft_rejected = (
        db.query(Experience)
        .filter(Experience.status.in_(["draft", "rejected"]))
        .count()
    )
    total_questions = db.query(Question).count()

    latest_eval = (
        db.query(EvaluationResult)
        .order_by(EvaluationResult.evaluated_at.desc())
        .first()
    )
    eval_has_run = latest_eval is not None
    retrieval_rate = None
    source_rel_rate = None
    if latest_eval:
        run_rows = (
            db.query(EvaluationResult)
            .filter(EvaluationResult.run_id == latest_eval.run_id)
            .all()
        )
        if run_rows:
            correct = sum(1 for r in run_rows if r.is_correct)
            src_ok = sum(1 for r in run_rows if getattr(r, "source_verified", True))
            retrieval_rate = round((correct / len(run_rows)) * 100, 1)
            source_rel_rate = round((src_ok / len(run_rows)) * 100, 1)

    speed_rows = db.query(ResolutionComparison).all()
    avg_time_reduction = None
    if speed_rows:
        avg_trad = sum(r.traditional_seconds for r in speed_rows) / len(speed_rows)
        avg_ai = sum(r.ai_seconds for r in speed_rows) / len(speed_rows)
        if avg_trad > 0:
            avg_time_reduction = round(((avg_trad - avg_ai) / avg_trad) * 100, 1)

    role_name = current_user.role.name if current_user.role else "employee"
    exp_q = db.query(Experience).options(
        joinedload(Experience.department),
        joinedload(Experience.extracted_knowledge),
    )
    if role_name == "employee":
        exp_q = exp_q.filter(Experience.status == "approved")
    recent_exps = exp_q.order_by(Experience.created_at.desc()).limit(5).all()

    recent_qs = (
        db.query(Question)
        .options(
            joinedload(Question.answer)
            .joinedload(Answer.sources)
            .joinedload(AnswerSource.experience)
            .joinedload(Experience.department)
        )
        .order_by(Question.created_at.desc())
        .limit(5)
        .all()
    )

    dept_rows = (
        db.query(
            Department.name_ar,
            Department.name_en,
            func.count(Experience.id).label("cnt"),
        )
        .join(Experience, Experience.department_id == Department.id)
        .group_by(Department.id, Department.name_ar, Department.name_en)
        .order_by(func.count(Experience.id).desc())
        .all()
    )
    top_departments = [
        DomainStat(
            department_name_ar=r.name_ar,
            department_name_en=r.name_en,
            count=r.cnt,
        )
        for r in dept_rows
    ]

    all_exps = db.query(Experience.created_at, Experience.status).order_by(
        Experience.created_at.asc()
    ).all()
    buckets: "OrderedDict[str, dict]" = OrderedDict()
    running_total = 0
    running_approved = 0
    for created_at, st in all_exps:
        label = created_at.strftime("%Y-%m-%d")
        running_total += 1
        if st == "approved":
            running_approved += 1
        buckets[label] = {"total": running_total, "approved": running_approved}

    knowledge_growth = [
        GrowthPoint(label=k, total=v["total"], approved=v["approved"])
        for k, v in buckets.items()
    ]

    provider = get_ai_provider()
    return DashboardStatsOut(
        total_experiences=total_exp,
        approved_experiences=approved_exp,
        pending_review_experiences=pending_exp,
        draft_or_rejected_experiences=draft_rejected,
        total_questions_asked=total_questions,
        retrieval_success_rate=retrieval_rate,
        source_reliability_rate=source_rel_rate,
        avg_time_reduction_percent=avg_time_reduction,
        evaluation_has_run=eval_has_run,
        ai_mode=provider.provider_name,
        is_demo_mode=provider.is_demo_mode,
        recent_experiences=[serialize_experience(e) for e in recent_exps],
        recent_questions=[
            serialize_question_answer(q, q.answer) for q in recent_qs if q.answer
        ],
        top_departments=top_departments,
        knowledge_growth=knowledge_growth,
    )
