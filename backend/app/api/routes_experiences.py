from __future__ import annotations

from datetime import datetime, timezone
from typing import List, Optional
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session, joinedload

from app.ai import (
    EmbeddingService,
    KnowledgeExtractionService,
    RetrievalService,
    check_experience_completeness,
)
from app.api.deps import get_client_ip, get_current_user, require_roles
from app.core.database import get_db
from app.models.entities import (
    Department,
    Experience,
    ExtractedKnowledge,
    KnowledgeRevision,
    User,
)
from app.schemas import (
    CompletenessCheckOut,
    CompletenessCheckRequest,
    ExperienceCreate,
    ExperienceOut,
    ExperienceUpdate,
    ExtractedKnowledgeOut,
    ExtractedKnowledgeUpdate,
    KnowledgeRevisionOut,
    ReviewActionRequest,
)
from app.services.audit_service import log_activity
from app.services.serializers import serialize_experience, serialize_extracted

router = APIRouter(prefix="/api/experiences", tags=["Experiences"])


def _record_revision(
    db: Session,
    *,
    experience_id: uuid.UUID,
    ek: ExtractedKnowledge,
    user: Optional[User],
    action: str,
    notes: str = "",
) -> None:
    db.add(
        KnowledgeRevision(
            experience_id=experience_id,
            version=ek.version,
            edited_by=user.id if user else None,
            editor_email=user.email if user else "system",
            action=action,
            snapshot={
                "problem": ek.problem,
                "context": getattr(ek, "context", ""),
                "root_cause": ek.root_cause,
                "symptoms": list(ek.symptoms or []),
                "tools": list(ek.tools or []),
                "solution_steps": list(ek.solution_steps or []),
                "outcome": ek.outcome,
                "lessons_learned": list(ek.lessons_learned or []),
                "warnings": list(ek.warnings or []),
                "missing_information": list(getattr(ek, "missing_information", None) or []),
                "keywords": list(ek.keywords or []),
                "review_badge": ek.review_badge,
            },
            notes=notes,
        )
    )


def _upsert_extraction(
    db: Session, experience: Experience, actor: Optional[User] = None
) -> ExtractedKnowledge:
    experience.status = "processing"
    db.flush()

    service = KnowledgeExtractionService()
    payload = service.extract(experience)

    ek = (
        db.query(ExtractedKnowledge)
        .filter(ExtractedKnowledge.experience_id == experience.id)
        .first()
    )
    if ek:
        ek.problem = payload.problem
        ek.context = payload.context
        ek.root_cause = payload.root_cause
        ek.symptoms = payload.symptoms
        ek.tools = payload.tools
        ek.solution_steps = payload.solution_steps
        ek.outcome = payload.outcome
        ek.lessons_learned = payload.lessons_learned
        ek.warnings = payload.warnings
        ek.missing_information = payload.missing_information
        ek.keywords = payload.keywords
        ek.ai_provider_used = payload.ai_provider_used
        ek.is_demo_mode = payload.is_demo_mode
        ek.review_badge = "pending_review"
        ek.version += 1
    else:
        ek = ExtractedKnowledge(
            experience_id=experience.id,
            problem=payload.problem,
            context=payload.context,
            root_cause=payload.root_cause,
            symptoms=payload.symptoms,
            tools=payload.tools,
            solution_steps=payload.solution_steps,
            outcome=payload.outcome,
            lessons_learned=payload.lessons_learned,
            warnings=payload.warnings,
            missing_information=payload.missing_information,
            keywords=payload.keywords,
            review_badge="pending_review",
            ai_provider_used=payload.ai_provider_used,
            is_demo_mode=payload.is_demo_mode,
        )
        db.add(ek)
    experience.status = "pending_review"
    db.flush()
    _record_revision(
        db,
        experience_id=experience.id,
        ek=ek,
        user=actor,
        action="extracted",
        notes="AI knowledge extraction",
    )
    return ek


@router.post("/completeness-check", response_model=CompletenessCheckOut)
def check_completeness_endpoint(
    payload: CompletenessCheckRequest,
    _: User = Depends(require_roles("expert", "admin")),
):
    """Phase 5.2: Validate experience details completeness before extraction."""
    report = check_experience_completeness(
        raw_description=payload.raw_description,
        symptoms_raw=payload.symptoms_raw,
        incident_context=payload.incident_context,
        possible_causes=payload.possible_causes,
        solution_steps_raw=payload.solution_steps_raw,
        final_outcome=payload.final_outcome,
        warnings_raw=payload.warnings_raw,
        unknown_fields=payload.unknown_fields,
    )
    return CompletenessCheckOut(
        is_complete=report.is_complete,
        missing_prompts=report.missing_prompts,
        completeness_score=report.completeness_score,
    )


@router.post("", response_model=ExperienceOut, status_code=status.HTTP_201_CREATED)
def create_experience(
    payload: ExperienceCreate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("expert", "admin")),
):
    dept = db.query(Department).filter(Department.id == payload.department_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found.")

    exp = Experience(
        title=payload.title.strip(),
        expert_name=payload.expert_name.strip(),
        expert_id=current_user.id,
        department_id=payload.department_id,
        problem_type=payload.problem_type.strip(),
        raw_description=payload.raw_description.strip(),
        symptoms_raw=payload.symptoms_raw.strip(),
        incident_context=payload.incident_context.strip(),
        possible_causes=payload.possible_causes.strip(),
        tools_used=payload.tools_used,
        solution_steps_raw=payload.solution_steps_raw.strip(),
        final_outcome=payload.final_outcome.strip(),
        lessons_learned=payload.lessons_learned.strip(),
        warnings_raw=payload.warnings_raw.strip(),
        unknown_fields=payload.unknown_fields,
        keywords=payload.keywords,
        capture_method=payload.capture_method,
        audio_transcript=payload.audio_transcript,
        audio_duration_seconds=payload.audio_duration_seconds,
        status="processing" if payload.auto_extract else "draft",
        is_demo_synthetic=False,
        source_reference=f"expert-capture:{current_user.email}",
    )
    db.add(exp)
    db.flush()

    if payload.auto_extract:
        _upsert_extraction(db, exp, actor=current_user)

    log_activity(
        db,
        action="experience.create",
        entity_type="experience",
        entity_id=str(exp.id),
        user=current_user,
        details={"title": exp.title, "capture_method": exp.capture_method},
        ip_address=get_client_ip(request),
    )
    db.commit()

    exp = (
        db.query(Experience)
        .options(
            joinedload(Experience.department),
            joinedload(Experience.extracted_knowledge),
        )
        .filter(Experience.id == exp.id)
        .first()
    )
    return serialize_experience(exp)


@router.get("", response_model=List[ExperienceOut])
def list_experiences(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    department_id: Optional[uuid.UUID] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    role_name = current_user.role.name if current_user.role else "employee"
    q = db.query(Experience).options(
        joinedload(Experience.department),
        joinedload(Experience.extracted_knowledge),
    )

    if role_name == "employee":
        q = q.filter(Experience.status == "approved")
    elif status_filter:
        q = q.filter(Experience.status == status_filter)

    if department_id:
        q = q.filter(Experience.department_id == department_id)

    items = q.order_by(Experience.created_at.desc()).all()
    return [serialize_experience(item) for item in items]


@router.get("/{experience_id}", response_model=ExperienceOut)
def get_experience(
    experience_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    exp = (
        db.query(Experience)
        .options(
            joinedload(Experience.department),
            joinedload(Experience.extracted_knowledge),
        )
        .filter(Experience.id == experience_id)
        .first()
    )
    if not exp:
        raise HTTPException(status_code=404, detail="Experience not found.")

    role_name = current_user.role.name if current_user.role else "employee"
    if role_name == "employee" and exp.status != "approved":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Unapproved experiences are restricted to experts and administrators.",
        )
    return serialize_experience(exp)


@router.get("/{experience_id}/revisions", response_model=List[KnowledgeRevisionOut])
def list_experience_revisions(
    experience_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    exp = db.query(Experience).filter(Experience.id == experience_id).first()
    if not exp:
        raise HTTPException(status_code=404, detail="Experience not found.")
    role_name = current_user.role.name if current_user.role else "employee"
    if role_name == "employee" and exp.status != "approved":
        raise HTTPException(status_code=403, detail="Forbidden")

    return (
        db.query(KnowledgeRevision)
        .filter(KnowledgeRevision.experience_id == experience_id)
        .order_by(KnowledgeRevision.created_at.desc())
        .all()
    )


@router.put("/{experience_id}", response_model=ExperienceOut)
def update_experience(
    experience_id: uuid.UUID,
    payload: ExperienceUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("expert", "admin")),
):
    exp = (
        db.query(Experience)
        .options(
            joinedload(Experience.department),
            joinedload(Experience.extracted_knowledge),
        )
        .filter(Experience.id == experience_id)
        .first()
    )
    if not exp:
        raise HTTPException(status_code=404, detail="Experience not found.")

    role_name = current_user.role.name if current_user.role else ""
    if role_name == "expert" and exp.expert_id and exp.expert_id != current_user.id and not exp.is_demo_synthetic:
        raise HTTPException(
            status_code=403,
            detail="Experts can only edit their own experiences.",
        )

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(exp, field, value)

    log_activity(
        db,
        action="experience.update",
        entity_type="experience",
        entity_id=str(exp.id),
        user=current_user,
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(exp)
    return serialize_experience(exp)


@router.put("/{experience_id}/knowledge", response_model=ExtractedKnowledgeOut)
def update_extracted_knowledge(
    experience_id: uuid.UUID,
    payload: ExtractedKnowledgeUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("expert", "admin")),
):
    """Edit extracted knowledge card without altering or deleting original raw experience text."""
    exp = db.query(Experience).filter(Experience.id == experience_id).first()
    if not exp:
        raise HTTPException(status_code=404, detail="Experience not found.")

    ek = (
        db.query(ExtractedKnowledge)
        .filter(ExtractedKnowledge.experience_id == experience_id)
        .first()
    )
    if not ek:
        ek = ExtractedKnowledge(experience_id=experience_id, problem=payload.problem)
        db.add(ek)

    ek.problem = payload.problem
    ek.context = payload.context
    ek.root_cause = payload.root_cause
    ek.symptoms = payload.symptoms
    ek.tools = payload.tools
    ek.solution_steps = payload.solution_steps
    ek.outcome = payload.outcome
    ek.lessons_learned = payload.lessons_learned
    ek.warnings = payload.warnings
    ek.missing_information = payload.missing_information
    ek.keywords = payload.keywords
    ek.review_notes = payload.review_notes or ""
    ek.reviewed_by = current_user.id
    ek.reviewed_at = datetime.now(timezone.utc)
    ek.version = (ek.version or 0) + 1
    if exp.status == "approved":
        ek.review_badge = "human_approved"
        EmbeddingService().upsert_experience_embedding(db, exp, ek)
    else:
        ek.review_badge = "pending_review"

    _record_revision(
        db,
        experience_id=experience_id,
        ek=ek,
        user=current_user,
        action="edited",
        notes=payload.review_notes or "Manual human revision",
    )

    log_activity(
        db,
        action="knowledge.edit",
        entity_type="extracted_knowledge",
        entity_id=str(ek.id),
        user=current_user,
        details={"experience_id": str(experience_id), "version": ek.version},
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(ek)
    return serialize_extracted(ek)


@router.post("/{experience_id}/approve", response_model=ExperienceOut)
def approve_experience(
    experience_id: uuid.UUID,
    payload: ReviewActionRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("expert", "admin")),
):
    exp = (
        db.query(Experience)
        .options(
            joinedload(Experience.department),
            joinedload(Experience.extracted_knowledge),
        )
        .filter(Experience.id == experience_id)
        .first()
    )
    if not exp:
        raise HTTPException(status_code=404, detail="Experience not found.")

    ek = exp.extracted_knowledge
    if ek is None:
        ek = _upsert_extraction(db, exp, actor=current_user)

    if payload.knowledge_override:
        ov = payload.knowledge_override
        ek.problem = ov.problem
        ek.context = ov.context
        ek.root_cause = ov.root_cause
        ek.symptoms = ov.symptoms
        ek.tools = ov.tools
        ek.solution_steps = ov.solution_steps
        ek.outcome = ov.outcome
        ek.lessons_learned = ov.lessons_learned
        ek.warnings = ov.warnings
        ek.missing_information = ov.missing_information
        ek.keywords = ov.keywords
        ek.version += 1

    now = datetime.now(timezone.utc)
    exp.status = "approved"
    exp.approved_by = current_user.id
    exp.approved_at = now

    ek.review_badge = "human_approved"
    ek.reviewed_by = current_user.id
    ek.reviewed_at = now
    ek.review_notes = payload.notes or ek.review_notes

    _record_revision(
        db,
        experience_id=exp.id,
        ek=ek,
        user=current_user,
        action="approved",
        notes=payload.notes or "Approved for institutional retrieval",
    )

    EmbeddingService().upsert_experience_embedding(db, exp, ek)
    RetrievalService().sync_relationships_for_experience(db, exp)

    log_activity(
        db,
        action="experience.approve",
        entity_type="experience",
        entity_id=str(exp.id),
        user=current_user,
        details={"title": exp.title, "notes": payload.notes},
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(exp)
    return serialize_experience(exp)


@router.post("/{experience_id}/reject", response_model=ExperienceOut)
def reject_experience(
    experience_id: uuid.UUID,
    payload: ReviewActionRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("expert", "admin")),
):
    exp = (
        db.query(Experience)
        .options(
            joinedload(Experience.department),
            joinedload(Experience.extracted_knowledge),
        )
        .filter(Experience.id == experience_id)
        .first()
    )
    if not exp:
        raise HTTPException(status_code=404, detail="Experience not found.")

    now = datetime.now(timezone.utc)
    exp.status = "rejected"
    if exp.extracted_knowledge:
        exp.extracted_knowledge.review_badge = "rejected"
        exp.extracted_knowledge.reviewed_by = current_user.id
        exp.extracted_knowledge.reviewed_at = now
        exp.extracted_knowledge.review_notes = payload.notes
        _record_revision(
            db,
            experience_id=exp.id,
            ek=exp.extracted_knowledge,
            user=current_user,
            action="rejected",
            notes=payload.notes or "Rejected during human review",
        )

    log_activity(
        db,
        action="experience.reject",
        entity_type="experience",
        entity_id=str(exp.id),
        user=current_user,
        details={"title": exp.title, "notes": payload.notes},
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(exp)
    return serialize_experience(exp)


@router.post("/{experience_id}/draft", response_model=ExperienceOut)
def save_as_draft(
    experience_id: uuid.UUID,
    payload: ReviewActionRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("expert", "admin")),
):
    exp = (
        db.query(Experience)
        .options(
            joinedload(Experience.department),
            joinedload(Experience.extracted_knowledge),
        )
        .filter(Experience.id == experience_id)
        .first()
    )
    if not exp:
        raise HTTPException(status_code=404, detail="Experience not found.")

    exp.status = "draft"
    if exp.extracted_knowledge:
        exp.extracted_knowledge.review_badge = "draft"
        exp.extracted_knowledge.review_notes = payload.notes
        _record_revision(
            db,
            experience_id=exp.id,
            ek=exp.extracted_knowledge,
            user=current_user,
            action="draft",
            notes=payload.notes or "Saved as draft",
        )

    log_activity(
        db,
        action="experience.draft",
        entity_type="experience",
        entity_id=str(exp.id),
        user=current_user,
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(exp)
    return serialize_experience(exp)


@router.delete("/{experience_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_experience(
    experience_id: uuid.UUID,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("expert", "admin")),
):
    exp = db.query(Experience).filter(Experience.id == experience_id).first()
    if not exp:
        raise HTTPException(status_code=404, detail="Experience not found.")

    role_name = current_user.role.name if current_user.role else ""
    if role_name == "expert" and exp.expert_id != current_user.id:
        raise HTTPException(
            status_code=403, detail="Only admins or the author expert can delete this record."
        )

    log_activity(
        db,
        action="experience.delete",
        entity_type="experience",
        entity_id=str(exp.id),
        user=current_user,
        details={"title": exp.title},
        ip_address=get_client_ip(request),
    )
    db.delete(exp)
    db.commit()
