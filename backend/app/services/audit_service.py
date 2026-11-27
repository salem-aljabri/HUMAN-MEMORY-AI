from __future__ import annotations

from typing import Any, Dict, Optional
import uuid

from sqlalchemy.orm import Session

from app.models.entities import ActivityLog, User


def log_activity(
    db: Session,
    *,
    action: str,
    entity_type: str,
    entity_id: Optional[str] = None,
    user: Optional[User] = None,
    details: Optional[Dict[str, Any]] = None,
    ip_address: Optional[str] = None,
) -> ActivityLog:
    """Persist an audit log entry without ever storing passwords or secrets."""
    safe_details = dict(details or {})
    for sensitive in ("password", "api_key", "token", "secret", "authorization"):
        safe_details.pop(sensitive, None)

    entry = ActivityLog(
        user_id=user.id if user else None,
        user_email=user.email if user else None,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id else None,
        details=safe_details,
        ip_address=ip_address,
    )
    db.add(entry)
    db.flush()
    return entry
