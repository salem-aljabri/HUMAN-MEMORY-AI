from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_client_ip, get_current_user
from app.core.database import get_db
from app.core.security import create_access_token, hash_password, verify_password
from app.models.entities import Role, User
from app.schemas import (
    DemoLoginRequest,
    LoginRequest,
    RegisterRequest,
    TokenResponse,
    UserOut,
)
from app.services.audit_service import log_activity
from app.services.serializers import serialize_user

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

DEMO_EMAIL_BY_ROLE = {
    "expert": "expert@humanmemory.ai",
    "employee": "employee@humanmemory.ai",
    "admin": "admin@humanmemory.ai",
}


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    user = (
        db.query(User)
        .options(joinedload(User.role), joinedload(User.department))
        .filter(User.email == payload.email.lower().strip())
        .first()
    )
    if not user or not verify_password(payload.password, user.password_hash):
        log_activity(
            db,
            action="auth.login_failed",
            entity_type="user",
            details={"email": payload.email.lower().strip()},
            ip_address=get_client_ip(request),
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is deactivated.",
        )

    token = create_access_token(
        subject=str(user.id),
        role=user.role.name,
        extra_claims={"email": user.email},
    )
    log_activity(
        db,
        action="auth.login",
        entity_type="user",
        entity_id=str(user.id),
        user=user,
        ip_address=get_client_ip(request),
    )
    db.commit()
    return TokenResponse(access_token=token, user=serialize_user(user))


@router.post("/demo", response_model=TokenResponse)
def demo_login(
    payload: DemoLoginRequest, request: Request, db: Session = Depends(get_db)
):
    """One-click Explore Demo sign-in for hackathon judges."""
    email = DEMO_EMAIL_BY_ROLE[payload.role]
    user = (
        db.query(User)
        .options(joinedload(User.role), joinedload(User.department))
        .filter(User.email == email, User.is_demo_account.is_(True))
        .first()
    )
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Demo account is not seeded yet.",
        )
    token = create_access_token(
        subject=str(user.id),
        role=user.role.name,
        extra_claims={"email": user.email, "demo": True},
    )
    log_activity(
        db,
        action="auth.demo_login",
        entity_type="user",
        entity_id=str(user.id),
        user=user,
        details={"role": payload.role},
        ip_address=get_client_ip(request),
    )
    db.commit()
    return TokenResponse(access_token=token, user=serialize_user(user))


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest, request: Request, db: Session = Depends(get_db)
):
    email = payload.email.lower().strip()
    existing = db.query(User).filter(User.email == email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email is already registered.",
        )

    # Always assign least-privilege 'employee' role on self-registration
    employee_role = db.query(Role).filter(Role.name == "employee").first()
    if not employee_role:
        raise HTTPException(status_code=500, detail="Default role not initialized.")

    user = User(
        email=email,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role_id=employee_role.id,
        department_id=payload.department_id,
        is_active=True,
        is_demo_account=False,
    )
    db.add(user)
    db.flush()

    user = (
        db.query(User)
        .options(joinedload(User.role), joinedload(User.department))
        .filter(User.id == user.id)
        .first()
    )
    token = create_access_token(
        subject=str(user.id),
        role=user.role.name,
        extra_claims={"email": user.email},
    )
    log_activity(
        db,
        action="auth.register",
        entity_type="user",
        entity_id=str(user.id),
        user=user,
        ip_address=get_client_ip(request),
    )
    db.commit()
    return TokenResponse(access_token=token, user=serialize_user(user))


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return serialize_user(current_user)
