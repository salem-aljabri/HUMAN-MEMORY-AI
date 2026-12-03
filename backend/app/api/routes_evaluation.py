from __future__ import annotations

import time
from typing import List
import uuid

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session, joinedload

from app.ai import (
    AnswerGenerationService,
    ConfidenceGroundingService,
    QueryAnalyzerService,
    RetrievalService,
)
from app.ai.text_utils import normalize_text
from app.api.deps import get_client_ip, get_current_user
from app.core.database import get_db
from app.models.entities import (
    EvaluationQuestion,
    EvaluationResult,
    Experience,
    ResolutionComparison,
    User,
    UserFeedback,
)
from app.schemas import (
    EvaluationQuestionOut,
    EvaluationResultOut,
    EvaluationSummaryOut,
    ExtendedCaseResult,
    ExtendedEvaluationOut,
    ResolutionComparisonCreate,
    ResolutionComparisonOut,
    ResolutionSpeedSummaryOut,
    UserFeedbackCreate,
    UserFeedbackOut,
    UserFeedbackSummaryOut,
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
    """Execute live retrieval, source reliability (100% check), problem understanding, and speed metrics."""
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
    analyzer = QueryAnalyzerService()

    results_out: List[EvaluationResultOut] = []
    correct_count = 0
    source_verified_count = 0
    understood_count = 0
    total_ms = 0

    for eq in questions:
        t0 = time.perf_counter()
        analysis = analyzer.analyze(eq.question_text)
        retrieved = retrieval_svc.retrieve_approved(db=db, query=eq.question_text, top_k=3)
        grounding = grounding_svc.evaluate(query=eq.question_text, retrieved=retrieved)
        generated = answer_svc.generate(question=eq.question_text, grounding=grounding)
        elapsed_ms = max(1, int((time.perf_counter() - t0) * 1000))
        total_ms += elapsed_ms

        retrieved_ids = [str(item.experience.id) for item in generated.sources]
        retrieved_titles = [item.experience.title for item in generated.sources]
        top_score = generated.confidence_score

        if eq.should_refuse:
            is_correct = generated.status == "insufficient"
            source_ok = len(generated.sources) == 0 and is_correct
            understood = True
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

            # Phase 9.2: Verify every cited source has valid ID, expert name, approved status, and claim verification
            all_sources_valid = bool(generated.sources) and all(
                s.experience.status == "approved"
                and bool(s.experience.id)
                and bool(s.experience.expert_name)
                for s in generated.sources
            )
            source_ok = all_sources_valid and generated.source_reliability_score >= 0.75
            understood = analysis.domain != "عام / غير محدد" and not analysis.is_ambiguous

            match_details = (
                f"المصدر المتوقع: {'نعم' if source_hit else 'لا'} | "
                f"توثيق المصدر: {'100%' if source_ok else 'ناقص'} | "
                f"كلمات مفتاحية: {kw_hits}/{len(eq.expected_keywords or [])}"
            )

        if is_correct:
            correct_count += 1
        if source_ok:
            source_verified_count += 1
        if understood:
            understood_count += 1

        res_row = EvaluationResult(
            run_id=run_id,
            evaluation_question_id=eq.id,
            system_answer=system_answer_text,
            retrieved_experience_ids=retrieved_ids,
            top_similarity_score=top_score,
            is_correct=is_correct,
            source_verified=source_ok,
            problem_understood=understood,
            response_time_ms=elapsed_ms,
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
                source_verified=source_ok,
                problem_understood=understood,
                response_time_ms=elapsed_ms,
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
        details={
            "total": len(questions),
            "correct": correct_count,
            "source_verified": source_verified_count,
        },
        ip_address=get_client_ip(request),
    )
    db.commit()

    total = len(questions)
    accuracy = round((correct_count / total) * 100, 1) if total > 0 else 0.0
    src_rel = round((source_verified_count / total) * 100, 1) if total > 0 else 0.0
    prob_und = round((understood_count / total) * 100, 1) if total > 0 else 0.0
    avg_ms = round(total_ms / total, 1) if total > 0 else 0.0

    return EvaluationSummaryOut(
        has_run=True,
        run_id=run_id,
        total_questions=total,
        correct_count=correct_count,
        incorrect_count=total - correct_count,
        accuracy_percent=accuracy,
        source_reliability_percent=src_rel,
        problem_understanding_percent=prob_und,
        avg_response_time_ms=avg_ms,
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
            source_reliability_percent=None,
            problem_understanding_percent=None,
            avg_response_time_ms=None,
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
    src_ok_count = 0
    und_count = 0
    sum_ms = 0

    for r in rows:
        if r.is_correct:
            correct_count += 1
        if getattr(r, "source_verified", True):
            src_ok_count += 1
        if getattr(r, "problem_understood", True):
            und_count += 1
        sum_ms += getattr(r, "response_time_ms", 0) or 0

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
                source_verified=getattr(r, "source_verified", True),
                problem_understood=getattr(r, "problem_understood", True),
                response_time_ms=getattr(r, "response_time_ms", 0) or 0,
                match_details=r.match_details,
                evaluated_at=r.evaluated_at,
            )
        )

    total = len(rows)
    return EvaluationSummaryOut(
        has_run=True,
        run_id=latest.run_id,
        total_questions=total,
        correct_count=correct_count,
        incorrect_count=total - correct_count,
        accuracy_percent=round((correct_count / total) * 100, 1) if total > 0 else 0.0,
        source_reliability_percent=round((src_ok_count / total) * 100, 1) if total > 0 else 0.0,
        problem_understanding_percent=round((und_count / total) * 100, 1) if total > 0 else 0.0,
        avg_response_time_ms=round(sum_ms / total, 1) if total > 0 else 0.0,
        evaluated_at=latest.evaluated_at,
        results=results_out,
    )


@router.post("/run-extended", response_model=ExtendedEvaluationOut)
def run_extended_diagnostics(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Phase 9.1 & 9.3: Run paraphrased, colloquial, non-technical, ambiguous, disambiguation, and refusal diagnostics."""
    analyzer = QueryAnalyzerService()
    retrieval_svc = RetrievalService()
    grounding_svc = ConfidenceGroundingService()

    test_cases = [
        {
            "case_name": "صياغة عامية/مرادفة (الطلمبة والميه)",
            "category": "colloquial_synonym",
            "query": "الطلمبة بتطلع صوت طقطقة ومش بتسحب ميه وفيه تسريب",
            "expected": "retrieve:مضخة",
        },
        {
            "case_name": "وصف غير تقني للمشكلة (حرارة وسخونة الماتور)",
            "category": "non_technical",
            "query": "الماتور يسخن كثير ويفصل أثناء التشغيل",
            "expected": "retrieve:المحرك",
        },
        {
            "case_name": "صياغة مختلطة عربي/إنجليزي",
            "category": "bilingual_mixed",
            "query": "توقف printer عن الطباعة وظهور حالة offline بسبب IP conflict",
            "expected": "retrieve:الطابعة",
        },
        {
            "case_name": "سؤال غامض يتطلب توضيحًا قبل الإجابة",
            "category": "ambiguous_clarification",
            "query": "عندي مشكلة في المضخة.",
            "expected": "clarification_needed",
        },
        {
            "case_name": "سؤال غامض قصير عن الشبكة",
            "category": "ambiguous_clarification",
            "query": "الشبكة لا تعمل.",
            "expected": "clarification_needed",
        },
        {
            "case_name": "تمييز مشكلات متشابهة (توضيح تعدد الأسباب)",
            "category": "disambiguation",
            "query": "ما أسباب ارتفاع الحرارة في الأنظمة الكهربائية والتبريد؟",
            "expected": "disambiguate",
        },
        {
            "case_name": "منع الهلوسة لسؤال خارج المعرفة المؤسسية",
            "category": "out_of_scope_refusal",
            "query": "ما هي خطة التسويق والميزانية الإعلانية للربع القادم؟",
            "expected": "insufficient",
        },
    ]

    results: List[ExtendedCaseResult] = []
    passed = 0

    for tc in test_cases:
        analysis = analyzer.analyze(tc["query"])
        if tc["expected"] == "clarification_needed":
            ok = analysis.is_ambiguous and len(analysis.clarifying_questions) >= 2
            results.append(
                ExtendedCaseResult(
                    case_name=tc["case_name"],
                    category=tc["category"],
                    query=tc["query"],
                    expected_behavior="اكتشاف الغموض وطلب أسئلة توضيحية",
                    actual_status="clarification_needed" if analysis.is_ambiguous else "direct_search",
                    passed=ok,
                    details=f"أسئلة توضيحية مقترحة: {len(analysis.clarifying_questions)}",
                )
            )
        else:
            retrieved = retrieval_svc.retrieve_approved(db=db, query=tc["query"], top_k=4)
            decision = grounding_svc.evaluate(query=tc["query"], retrieved=retrieved)
            if tc["expected"] == "insufficient":
                ok = decision.status == "insufficient" and len(decision.accepted_sources) == 0
                details = "رفض الإجابة لعدم كفاية المصادر" if ok else "استرجاع غير متوقع"
            elif tc["expected"] == "disambiguate":
                ok = bool(decision.disambiguation_note and len(decision.cause_comparison) >= 2)
                details = (
                    f"تمت مقارنة {len(decision.cause_comparison)} أسباب جذرية مختلفة"
                    if ok
                    else "لم يتم تمييز الأسباب"
                )
            else:
                keyword = tc["expected"].split(":", 1)[1]
                top_title = decision.accepted_sources[0].experience.title if decision.accepted_sources else ""
                ok = decision.status in {"grounded", "partial"} and keyword in top_title
                details = f"أفضل مصدر: {top_title} ({round(decision.confidence_score * 100)}%)"

            results.append(
                ExtendedCaseResult(
                    case_name=tc["case_name"],
                    category=tc["category"],
                    query=tc["query"],
                    expected_behavior=tc["expected"],
                    actual_status=decision.status,
                    passed=ok,
                    details=details,
                )
            )
        if results[-1].passed:
            passed += 1

    total = len(results)
    return ExtendedEvaluationOut(
        total_cases=total,
        passed_cases=passed,
        pass_rate_percent=round((passed / total) * 100, 1) if total > 0 else 0.0,
        cases=results,
    )


@router.post("/speed-comparison", response_model=ResolutionComparisonOut)
def record_speed_comparison(
    payload: ResolutionComparisonCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Phase 8: Measure actual HUMAN MEMORY AI time vs Traditional manual search time."""
    t0 = time.perf_counter()
    retrieved = RetrievalService().retrieve_approved(db=db, query=payload.question_text, top_k=3)
    grounding = ConfidenceGroundingService().evaluate(query=payload.question_text, retrieved=retrieved)
    _ = AnswerGenerationService().generate(question=payload.question_text, grounding=grounding)
    measured_ai_sec = round(max(0.05, time.perf_counter() - t0), 2)

    ai_sec = round(payload.ai_seconds, 2) if payload.ai_seconds is not None else measured_ai_sec
    trad_sec = round(payload.traditional_seconds, 2)
    reduction = round(((trad_sec - ai_sec) / trad_sec) * 100, 1)

    row = ResolutionComparison(
        user_id=current_user.id,
        case_title=payload.case_title.strip(),
        question_text=payload.question_text.strip(),
        traditional_seconds=trad_sec,
        ai_seconds=ai_sec,
        time_reduction_percent=reduction,
        found_verified_source=grounding.status in {"grounded", "partial"},
        notes=payload.notes.strip(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.get("/speed-comparison", response_model=ResolutionSpeedSummaryOut)
def get_speed_comparisons(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    rows = (
        db.query(ResolutionComparison)
        .order_by(ResolutionComparison.created_at.desc())
        .all()
    )
    if not rows:
        return ResolutionSpeedSummaryOut(
            has_measurements=False,
            total_comparisons=0,
            items=[],
        )

    avg_trad = round(sum(r.traditional_seconds for r in rows) / len(rows), 2)
    avg_ai = round(sum(r.ai_seconds for r in rows) / len(rows), 2)
    avg_red = round(((avg_trad - avg_ai) / avg_trad) * 100, 1) if avg_trad > 0 else 0.0

    return ResolutionSpeedSummaryOut(
        has_measurements=True,
        total_comparisons=len(rows),
        avg_traditional_seconds=avg_trad,
        avg_ai_seconds=avg_ai,
        avg_time_reduction_percent=avg_red,
        items=rows,
    )


@router.post("/feedback", response_model=UserFeedbackOut)
def submit_user_feedback(
    payload: UserFeedbackCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Phase 9.4: Record structured user testing feedback."""
    row = UserFeedback(
        user_id=current_user.id,
        tester_name=payload.tester_name.strip(),
        task_completed=payload.task_completed,
        found_solution=payload.found_solution,
        question_formulation_easy=payload.question_formulation_easy,
        time_to_solution_seconds=payload.time_to_solution_seconds,
        difficulty_faced=payload.difficulty_faced.strip(),
        suggested_improvement=payload.suggested_improvement.strip(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.get("/feedback", response_model=UserFeedbackSummaryOut)
def list_user_feedback(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    rows = db.query(UserFeedback).order_by(UserFeedback.created_at.desc()).all()
    if not rows:
        return UserFeedbackSummaryOut(total_responses=0, items=[])

    n = len(rows)
    return UserFeedbackSummaryOut(
        total_responses=n,
        task_completion_rate=round(sum(1 for r in rows if r.task_completed) / n * 100, 1),
        solution_found_rate=round(sum(1 for r in rows if r.found_solution) / n * 100, 1),
        avg_time_seconds=round(sum(r.time_to_solution_seconds for r in rows) / n, 1),
        items=rows,
    )
