from __future__ import annotations

from pathlib import Path
from typing import Optional
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from sqlalchemy.orm import Session, joinedload

from app.ai import SpeechService
from app.api.deps import get_client_ip, require_roles
from app.api.routes_experiences import _upsert_extraction
from app.core.config import get_settings
from app.core.database import get_db
from app.models.entities import Experience, User
from app.schemas import ExtractRequest, ExtractedKnowledgeOut, TranscriptionOut
from app.services.audit_service import log_activity
from app.services.serializers import serialize_extracted

router = APIRouter(prefix="/api/ai", tags=["AI Pipeline"])

ALLOWED_AUDIO_EXTENSIONS = {".wav", ".mp3", ".webm", ".ogg", ".m4a", ".mp4"}


@router.post("/extract", response_model=ExtractedKnowledgeOut)
def extract_experience_knowledge(
    payload: ExtractRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("expert", "admin")),
):
    exp = (
        db.query(Experience)
        .options(joinedload(Experience.extracted_knowledge))
        .filter(Experience.id == payload.experience_id)
        .first()
    )
    if not exp:
        raise HTTPException(status_code=404, detail="Experience not found.")

    ek = _upsert_extraction(db, exp)
    log_activity(
        db,
        action="ai.extract",
        entity_type="experience",
        entity_id=str(exp.id),
        user=current_user,
        details={"provider": ek.ai_provider_used, "is_demo_mode": ek.is_demo_mode},
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(ek)
    return serialize_extracted(ek)


@router.post("/transcribe", response_model=TranscriptionOut)
async def transcribe_audio(
    request: Request,
    file: UploadFile = File(...),
    duration_seconds: Optional[int] = Form(default=None),
    browser_transcript_hint: Optional[str] = Form(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("expert", "admin")),
):
    settings = get_settings()
    orig_name = file.filename or "recording.webm"
    ext = Path(orig_name).suffix.lower() or ".webm"
    if ext not in ALLOWED_AUDIO_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported audio format '{ext}'. Allowed: {', '.join(sorted(ALLOWED_AUDIO_EXTENSIONS))}",
        )

    content = await file.read()
    max_bytes = settings.MAX_AUDIO_SIZE_MB * 1024 * 1024
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"Audio file exceeds {settings.MAX_AUDIO_SIZE_MB} MB limit.",
        )

    file_id = f"{uuid.uuid4()}{ext}"
    # Store audio inside protected backend upload dir (never exposed via static file server)
    saved_path = settings.audio_upload_path / file_id
    saved_path.write_bytes(content)

    result = SpeechService().transcribe(
        file_path=str(saved_path),
        filename=orig_name,
        browser_transcript_hint=browser_transcript_hint,
    )

    log_activity(
        db,
        action="ai.transcribe",
        entity_type="audio",
        entity_id=file_id,
        user=current_user,
        details={
            "size_bytes": len(content),
            "duration_seconds": duration_seconds,
            "is_demo_mode": result.is_demo_mode,
        },
        ip_address=get_client_ip(request),
    )
    db.commit()

    return TranscriptionOut(
        transcript=result.transcript,
        audio_file_id=file_id,
        duration_seconds=duration_seconds,
        is_demo_mode=result.is_demo_mode,
        provider=result.provider,
        notice=result.notice,
    )
