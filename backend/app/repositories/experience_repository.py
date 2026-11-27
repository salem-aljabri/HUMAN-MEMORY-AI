from __future__ import annotations

from typing import List, Optional
import uuid

from sqlalchemy.orm import Session, joinedload

from app.models.entities import Experience


class ExperienceRepository:
    """Data-access helpers enforcing approved-only filtering for institutional memory."""

    @staticmethod
    def get_by_id(db: Session, experience_id: uuid.UUID) -> Optional[Experience]:
        return (
            db.query(Experience)
            .options(
                joinedload(Experience.department),
                joinedload(Experience.extracted_knowledge),
            )
            .filter(Experience.id == experience_id)
            .first()
        )

    @staticmethod
    def list_approved(db: Session, department_id: Optional[uuid.UUID] = None) -> List[Experience]:
        q = (
            db.query(Experience)
            .options(
                joinedload(Experience.department),
                joinedload(Experience.extracted_knowledge),
            )
            .filter(Experience.status == "approved")
        )
        if department_id:
            q = q.filter(Experience.department_id == department_id)
        return q.order_by(Experience.created_at.desc()).all()
