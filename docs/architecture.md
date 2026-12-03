# System Architecture — HUMAN MEMORY AI

## Overview

**HUMAN MEMORY AI** is an institutional cognitive memory platform structured as a clean monorepo separating presentation (`frontend/`), REST API & RBAC (`backend/app/api`), AI/RAG pipeline (`backend/app/ai`), relational + vector persistence (`backend/app/models` + `database/`), and automated verification (`tests/`).

```
┌──────────────────────────────────────────────────────────────────────────┐
│                     React 18 + TypeScript + Tailwind                     │
│  Dashboard │ Capture (12-field) │ Extraction & Revisions │ Memory Library│
│  Smart Assistant + Clarification │ Related Graph │ Evaluation Scorecard  │
└───────────────────────────────┬──────────────────────────────────────────┘
                                │ HTTPS / REST + JWT Bearer
┌───────────────────────────────▼──────────────────────────────────────────┐
│                          FastAPI Application                             │
│  ┌──────────────┐  ┌──────────────────┐  ┌────────────────────────────┐  │
│  │ Auth & RBAC  │  │ Experience,      │  │ Upgraded AI / RAG Engine   │  │
│  │ Argon2 + JWT │  │ Completeness &   │  │  • QueryAnalyzerService    │  │
│  │ Expert /     │  │ Revision History │  │  • SmartQuestionAssistant  │  │
│  │ Employee /   │  │ (Immutable Raw   │  │  • Hybrid + Reranking      │  │
│  │ Admin        │  │  + Versioned EK) │  │  • Cause Disambiguation    │  │
│  └──────────────┘  └──────────────────┘  │  • Claim Attribution Check │  │
│                                          │  • Speech & Extraction     │  │
│                                          └────────────────────────────┘  │
└───────────────────────────────┬──────────────────────────────────────────┘
                                │ SQLAlchemy 2.x (Dual Dialect)
┌───────────────────────────────▼──────────────────────────────────────────┐
│         PostgreSQL 16 + pgvector + JSONB + FTS (Production/Docker)       │
│         SQLite Local Database (Zero-Setup Evaluation / Testing)          │
└──────────────────────────────────────────────────────────────────────────┘
```

## Upgraded RAG Flow

1. **Query Analysis (`QueryAnalyzerService`)**: Extracts domain, system/device, symptoms, and missing context. If ambiguous without clarification context, returns targeted clarifying questions (`status = "clarification_needed"`) rather than guessing.
2. **Hybrid Retrieval + Reranking (`RetrievalService`)**: Queries **approved** records only, combining 384-d semantic vectors (with Arabic normalization and colloquial synonym expansion) and field-targeted lexical alignment across Problem, Symptoms, Root Cause, Context, and Solution Steps.
3. **Disambiguation & Grounding (`ConfidenceGroundingService`)**: Compares top results; when competing root causes exist for similar symptoms, surfaces `cause_comparison` and `disambiguation_note`. Enforces strict threshold gating and `verify_answer_attribution` before returning `Knowledge Sources`.
