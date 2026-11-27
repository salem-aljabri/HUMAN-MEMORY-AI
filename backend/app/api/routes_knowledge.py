from __future__ import annotations

from typing import List, Optional
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload

from app.ai import RetrievalService
from app.ai.text_utils import normalize_text
from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.entities import Department, Experience, User
from app.schemas import (
    DepartmentOut,
    KnowledgeSearchItem,
    RelatedExperienceLinkOut,
    RelatedGraphOut,
)
from app.services.serializers import serialize_experience

router = APIRouter(prefix="/api/knowledge", tags=["Knowledge Memory"])


@router.get("/departments", response_model=List[DepartmentOut])
def list_departments(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return db.query(Department).order_by(Department.name_en.asc()).all()


@router.get("", response_model=List[KnowledgeSearchItem])
def search_knowledge(
    q: Optional[str] = Query(default=None),
    mode: str = Query(default="hybrid", pattern="^(hybrid|text|semantic)$"),
    department_id: Optional[uuid.UUID] = None,
    expert_name: Optional[str] = None,
    sort: str = Query(default="newest", pattern="^(newest|relevance)$"),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Search and browse ONLY human-approved experiences."""
    base_query = (
        db.query(Experience)
        .options(
            joinedload(Experience.department),
            joinedload(Experience.extracted_knowledge),
        )
        .filter(Experience.status == "approved")
    )

    if department_id:
        base_query = base_query.filter(Experience.department_id == department_id)
    if expert_name:
        base_query = base_query.filter(Experience.expert_name.ilike(f"%{expert_name.strip()}%"))

    if not q or not q.strip():
        items = base_query.order_by(Experience.created_at.desc()).all()
        return [KnowledgeSearchItem(experience=serialize_experience(e)) for e in items]

    query_text = q.strip()
    if mode == "text":
        norm_q = normalize_text(query_text)
        items = base_query.order_by(Experience.created_at.desc()).all()
        matched: List[KnowledgeSearchItem] = []
        for exp in items:
            haystack = normalize_text(
                " ".join(
                    [
                        exp.title,
                        exp.expert_name,
                        exp.problem_type,
                        exp.raw_description,
                        " ".join(exp.keywords or []),
                        exp.extracted_knowledge.problem if exp.extracted_knowledge else "",
                        exp.extracted_knowledge.root_cause if exp.extracted_knowledge else "",
                    ]
                )
            )
            if norm_q in haystack or all(w in haystack for w in norm_q.split() if len(w) >= 2):
                matched.append(
                    KnowledgeSearchItem(experience=serialize_experience(exp), similarity_score=1.0)
                )
        return matched

    # Semantic or Hybrid search across approved experiences
    dept_name = None
    if department_id:
        dept = db.query(Department).filter(Department.id == department_id).first()
        dept_name = dept.name if dept else None

    retrieved = RetrievalService().retrieve_approved(
        db=db,
        query=query_text,
        top_k=50,
        department_name=dept_name,
    )
    results: List[KnowledgeSearchItem] = []
    for item in retrieved:
        exp = item.experience
        if expert_name and expert_name.strip().lower() not in exp.expert_name.lower():
            continue
        if item.similarity_score >= 0.16:
            results.append(
                KnowledgeSearchItem(
                    experience=serialize_experience(exp),
                    similarity_score=item.similarity_score,
                )
            )

    if sort == "newest":
        results.sort(key=lambda x: x.experience.created_at, reverse=True)
    else:
        results.sort(key=lambda x: x.similarity_score or 0.0, reverse=True)
    return results


@router.get("/related/{experience_id}", response_model=RelatedGraphOut)
def get_related_experiences(
    experience_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    graph = RetrievalService().get_related_graph(db, experience_id)
    if not graph["primary"]:
        raise HTTPException(
            status_code=404,
            detail="Approved experience not found.",
        )

    related_out = [
        RelatedExperienceLinkOut(
            experience=serialize_experience(item["experience"]),
            similarity_score=item["similarity_score"],
            relationship_type=item["relationship_type"],
            similarities=item["similarities"],
            differences=item["differences"],
        )
        for item in graph["related"]
    ]
    return RelatedGraphOut(
        primary=serialize_experience(graph["primary"]),
        related=related_out,
    )
