from __future__ import annotations

from typing import List
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session, joinedload

from app.ai import get_ai_provider
from app.api.deps import get_client_ip, get_current_user, require_roles
from app.core.config import get_settings
from app.core.database import engine, get_db
from app.models.entities import ActivityLog, Department, Role, User
from app.schemas import (
    AIStatusOut,
    ActivityLogOut,
    DepartmentCreate,
    DepartmentOut,
    RoleOut,
    UserOut,
    UserRoleUpdate,
)
from app.services.audit_service import log_activity
from app.services.serializers import serialize_user

router = APIRouter(prefix="/api/admin", tags=["Administration"])


@router.get("/users", response_model=List[UserOut])
def list_users(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    users = (
        db.query(User)
        .options(joinedload(User.role), joinedload(User.department))
        .order_by(User.created_at.desc())
        .all()
    )
    return [serialize_user(u) for u in users]


@router.patch("/users/{user_id}", response_model=UserOut)
def update_user_role(
    user_id: uuid.UUID,
    payload: UserRoleUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    user = (
        db.query(User)
        .options(joinedload(User.role), joinedload(User.department))
        .filter(User.id == user_id)
        .first()
    )
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    role = db.query(Role).filter(Role.name == payload.role_name).first()
    if not role:
        raise HTTPException(status_code=404, detail="Role not found.")

    user.role_id = role.id
    if payload.is_active is not None:
        user.is_active = payload.is_active
    if payload.department_id is not None:
        user.department_id = payload.department_id

    log_activity(
        db,
        action="admin.update_user",
        entity_type="user",
        entity_id=str(user.id),
        user=current_user,
        details={"new_role": payload.role_name, "is_active": user.is_active},
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(user)
    return serialize_user(user)


@router.get("/roles", response_model=List[RoleOut])
def list_roles(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    return db.query(Role).order_by(Role.name.asc()).all()


@router.get("/departments", response_model=List[DepartmentOut])
def list_admin_departments(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return db.query(Department).order_by(Department.name_en.asc()).all()


@router.post("/departments", response_model=DepartmentOut, status_code=status.HTTP_201_CREATED)
def create_department(
    payload: DepartmentCreate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    existing = db.query(Department).filter(Department.name == payload.name.strip()).first()
    if existing:
        raise HTTPException(status_code=409, detail="Department already exists.")

    dept = Department(
        name=payload.name.strip(),
        name_ar=payload.name_ar.strip(),
        name_en=payload.name_en.strip(),
        description=payload.description.strip(),
    )
    db.add(dept)
    log_activity(
        db,
        action="admin.create_department",
        entity_type="department",
        user=current_user,
        details={"name": dept.name},
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(dept)
    return dept


@router.get("/logs", response_model=List[ActivityLogOut])
def list_activity_logs(
    limit: int = 50,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    return (
        db.query(ActivityLog)
        .order_by(ActivityLog.created_at.desc())
        .limit(limit)
        .all()
    )


@router.get("/ai-status", response_model=AIStatusOut)
def get_ai_status(
    _: User = Depends(get_current_user),
):
    """Expose AI provider status safely without ever leaking secrets or API keys."""
    settings = get_settings()
    provider = get_ai_provider()
    return AIStatusOut(
        provider=provider.provider_name,
        is_demo_mode=provider.is_demo_mode,
        connected=not provider.is_demo_mode,
        chat_model=settings.AI_CHAT_MODEL if settings.is_live_ai_configured else "local-grounded-synthesis",
        embedding_model=settings.AI_EMBEDDING_MODEL if settings.is_live_ai_configured else "local-bilingual-v1",
        stt_model=settings.AI_STT_MODEL if settings.is_live_ai_configured else "demo-stt-simulator",
        has_api_key=bool(settings.AI_API_KEY.strip()),
        database_dialect=engine.dialect.name,
    )
