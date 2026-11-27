# System Architecture — HUMAN MEMORY AI

## Overview

**HUMAN MEMORY AI** is an institutional cognitive memory platform designed as a modular monorepo separating presentation (`frontend/`), REST API & RBAC (`backend/app/api`), AI/RAG orchestration (`backend/app/ai`), relational + vector persistence (`backend/app/models` + `database/`), and verification (`tests/`).

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        React + TypeScript + Tailwind                    │
│   Dashboard │ Capture │ Extraction/Review │ Memory │ Assistant │ Graph  │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ HTTPS / REST + JWT Bearer
┌───────────────────────────────▼─────────────────────────────────────────┐
│                          FastAPI Application                            │
│  ┌──────────────┐  ┌──────────────────┐  ┌───────────────────────────┐  │
│  │ Auth & RBAC  │  │ Experience &     │  │ AI Engine Abstraction     │  │
│  │ Argon2 + JWT │  │ Review Workflow  │  │  • SpeechService          │  │
│  │ Expert /     │  │ (Immutable Raw   │  │  • KnowledgeExtraction    │  │
│  │ Employee /   │  │  + Versioned EK) │  │  • EmbeddingService       │  │
│  │ Admin        │  │                  │  │  • RetrievalService       │  │
│  └──────────────┘  └──────────────────┘  │  • GroundingService       │  │
│                                          │  • AnswerGeneration       │  │
│                                          └───────────────────────────┘  │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ SQLAlchemy 2.x (Dual Dialect)
┌───────────────────────────────▼─────────────────────────────────────────┐
│             PostgreSQL 16 + pgvector + JSONB + FTS (Prod/Docker)        │
│             SQLite Local Database (Zero-Setup Demo / Testing)           │
└─────────────────────────────────────────────────────────────────────────┘
```

## Core Knowledge Cycle

1. **Capture**: Experts submit text narratives or audio recordings (`/api/experiences`, `/api/ai/transcribe`).
2. **Transcribe**: `SpeechService` converts audio to an editable transcript (external Whisper-compatible API or transparent Demo simulation).
3. **Extract**: `KnowledgeExtractionService` parses problem, root cause, symptoms, tools, ordered steps, outcome, warnings, lessons, and keywords into `extracted_knowledge`.
4. **Review**: Human experts/admins review, edit, re-analyze, draft, reject, or approve. **Unapproved experiences never enter search or assistant retrieval.**
5. **Store**: Original narratives remain preserved in `experiences` independently from edits in `extracted_knowledge`.
6. **Connect**: `RetrievalService.sync_relationships_for_experience` links semantically related approved records in `experience_relationships` with similarities and differences.
7. **Retrieve**: Hybrid semantic vector similarity + Arabic/English normalized lexical scoring searches **only** `status = 'approved'`.
8. **Answer**: `ConfidenceGroundingService` blocks ungrounded responses when evidence falls below threshold; `AnswerGenerationService` outputs structured answers with clickable `Knowledge Sources`.

## AI Provider Abstraction

`backend/app/ai/providers.py` defines `BaseAIProvider` with two implementations:
- `DemoAIProvider`: Deterministic local bilingual semantic embedding (384-d), structured extraction, and strictly source-grounded synthesis when no external `AI_API_KEY` is configured.
- `OpenAICompatibleProvider`: Connects to OpenAI or any OpenAI-compatible endpoint configured via environment variables (`AI_BASE_URL`, `AI_API_KEY`, `AI_CHAT_MODEL`, `AI_EMBEDDING_MODEL`, `AI_STT_MODEL`).
