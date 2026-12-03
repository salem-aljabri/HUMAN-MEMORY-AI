from __future__ import annotations

from app.models.entities import (
    Answer,
    Experience,
    ExtractedKnowledge,
    Question,
    User,
)
from app.schemas import (
    AnswerSourceOut,
    AskResponse,
    ExperienceOut,
    ExtractedKnowledgeOut,
    UserOut,
)


def serialize_user(user: User) -> UserOut:
    return UserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role.name if user.role else "employee",
        role_display_ar=user.role.display_name_ar if user.role else "موظف",
        role_display_en=user.role.display_name_en if user.role else "Employee",
        department_id=user.department_id,
        department_name_ar=user.department.name_ar if user.department else None,
        department_name_en=user.department.name_en if user.department else None,
        is_active=user.is_active,
        is_demo_account=user.is_demo_account,
        created_at=user.created_at,
    )


def serialize_extracted(ek: ExtractedKnowledge) -> ExtractedKnowledgeOut:
    return ExtractedKnowledgeOut(
        id=ek.id,
        experience_id=ek.experience_id,
        problem=ek.problem,
        context=getattr(ek, "context", "") or "",
        root_cause=ek.root_cause,
        symptoms=list(ek.symptoms or []),
        tools=list(ek.tools or []),
        solution_steps=list(ek.solution_steps or []),
        outcome=ek.outcome,
        lessons_learned=list(ek.lessons_learned or []),
        warnings=list(ek.warnings or []),
        missing_information=list(getattr(ek, "missing_information", None) or []),
        keywords=list(ek.keywords or []),
        review_badge=ek.review_badge,
        ai_provider_used=ek.ai_provider_used,
        is_demo_mode=ek.is_demo_mode,
        reviewed_by=ek.reviewed_by,
        reviewed_at=ek.reviewed_at,
        review_notes=ek.review_notes or "",
        version=ek.version,
        created_at=ek.created_at,
        updated_at=ek.updated_at,
    )


def serialize_experience(exp: Experience) -> ExperienceOut:
    return ExperienceOut(
        id=exp.id,
        title=exp.title,
        expert_name=exp.expert_name,
        expert_id=exp.expert_id,
        department_id=exp.department_id,
        department_name_ar=exp.department.name_ar if exp.department else "",
        department_name_en=exp.department.name_en if exp.department else "",
        problem_type=exp.problem_type,
        raw_description=exp.raw_description,
        symptoms_raw=getattr(exp, "symptoms_raw", "") or "",
        incident_context=getattr(exp, "incident_context", "") or "",
        possible_causes=exp.possible_causes or "",
        tools_used=list(exp.tools_used or []),
        solution_steps_raw=exp.solution_steps_raw or "",
        final_outcome=exp.final_outcome or "",
        lessons_learned=exp.lessons_learned or "",
        warnings_raw=getattr(exp, "warnings_raw", "") or "",
        unknown_fields=list(getattr(exp, "unknown_fields", None) or []),
        keywords=list(exp.keywords or []),
        capture_method=exp.capture_method,
        audio_duration_seconds=exp.audio_duration_seconds,
        audio_transcript=exp.audio_transcript,
        status=exp.status,
        is_demo_synthetic=exp.is_demo_synthetic,
        source_reference=exp.source_reference or "",
        approved_by=exp.approved_by,
        approved_at=exp.approved_at,
        created_at=exp.created_at,
        updated_at=exp.updated_at,
        extracted_knowledge=(
            serialize_extracted(exp.extracted_knowledge)
            if exp.extracted_knowledge
            else None
        ),
    )


def serialize_question_answer(q: Question, ans: Answer) -> AskResponse:
    sources_out = []
    for src in sorted(ans.sources or [], key=lambda s: s.rank):
        exp = src.experience
        ek = exp.extracted_knowledge if exp else None
        sources_out.append(
            AnswerSourceOut(
                experience_id=src.experience_id,
                title=exp.title if exp else "خبرة معتمدة",
                expert_name=src.expert_name or (exp.expert_name if exp else ""),
                department_name_ar=(
                    exp.department.name_ar if exp and exp.department else ""
                ),
                department_name_en=(
                    exp.department.name_en if exp and exp.department else ""
                ),
                similarity_score=round(src.similarity_score, 3),
                rank=src.rank,
                matched_excerpt=src.matched_excerpt,
                match_reason=getattr(src, "match_reason", "") or "",
                original_problem=(ek.problem if ek else (exp.raw_description[:200] if exp else "")),
                recorded_solution=(ek.outcome if ek else (exp.final_outcome if exp else "")),
                knowledge_version=getattr(src, "knowledge_version", 1) or (ek.version if ek else 1),
                experience_created_at=getattr(src, "experience_created_at", None) or (exp.created_at if exp else None),
                claim_verified=getattr(src, "claim_verified", True),
                is_demo_synthetic=exp.is_demo_synthetic if exp else False,
            )
        )

    return AskResponse(
        question_id=q.id,
        question_text=q.question_text,
        status=ans.status,
        summary=ans.summary,
        proposed_solution=ans.proposed_solution,
        execution_steps=list(ans.execution_steps or []),
        warnings=list(ans.warnings or []),
        clarifying_questions=list(getattr(ans, "clarifying_questions", None) or []),
        disambiguation_note=getattr(ans, "disambiguation_note", None),
        cause_comparison=list(getattr(ans, "cause_comparison", None) or []),
        processing_stages=list(getattr(ans, "processing_stages", None) or []),
        parsed_intent=dict(getattr(q, "parsed_intent", None) or {}),
        confidence_score=round(ans.confidence_score, 3),
        source_reliability_score=round(getattr(ans, "source_reliability_score", 0.0) or 0.0, 3),
        response_time_ms=getattr(ans, "response_time_ms", None),
        is_demo_mode=ans.is_demo_mode,
        ai_provider_used=ans.ai_provider_used,
        refusal_message=ans.refusal_message,
        limitation_note=ans.limitation_note,
        sources=sources_out,
        created_at=q.created_at,
    )
