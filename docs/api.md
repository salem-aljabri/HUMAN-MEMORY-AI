# REST API Reference — HUMAN MEMORY AI

Interactive OpenAPI / Swagger documentation is automatically served at `/docs` when running the FastAPI backend (`http://127.0.0.1:8000/docs`).

## Authentication & Demo Access
- `POST /api/auth/login` — Authenticate with email and password (returns JWT Bearer token)
- `POST /api/auth/register` — Self-register as least-privilege `employee`
- `POST /api/auth/demo` — Instant `Explore Demo` login (`expert` | `employee` | `admin`)
- `GET /api/auth/me` — Retrieve authenticated user profile & role

## Experiences & Review Workflow (Expert / Admin RBAC)
- `POST /api/experiences` — Capture a new experience (text or voice) and optionally run AI extraction
- `GET /api/experiences` — List experiences (Employees only receive `approved`; Experts/Admins can filter all statuses)
- `GET /api/experiences/{id}` — Get experience detail (returns `403` if Employee requests an unapproved item)
- `PUT /api/experiences/{id}` — Update raw experience metadata
- `DELETE /api/experiences/{id}` — Delete experience (Admin or owning Expert)
- `PUT /api/experiences/{id}/knowledge` — Edit `extracted_knowledge` without altering original raw text
- `POST /api/experiences/{id}/approve` — Human approval; generates embedding and syncs related links
- `POST /api/experiences/{id}/reject` — Reject extraction
- `POST /api/experiences/{id}/draft` — Save as draft

## AI Pipeline
- `POST /api/ai/extract` — Run or re-run `KnowledgeExtractionService` on an experience
- `POST /api/ai/transcribe` — Upload audio (`.wav`, `.mp3`, `.webm`, `.ogg`, `.m4a`) to protected storage and run `SpeechService`

## Knowledge Memory & Graph
- `GET /api/knowledge` — Hybrid/text/semantic search across **approved** experiences only
- `GET /api/knowledge/related/{id}` — Retrieve primary node and stored `experience_relationships`
- `GET /api/knowledge/departments` — List organizational departments

## AI Knowledge Assistant (Grounded RAG)
- `POST /api/assistant/ask` — Retrieve approved sources, run `ConfidenceGroundingService`, and return grounded answer or explicit anti-hallucination refusal
- `GET /api/assistant/history` — Retrieve recent Q&As with source citations

## Evaluation Center & Dashboard
- `GET /api/evaluation/questions` — List the 10 benchmark questions
- `POST /api/evaluation/run` — Execute live benchmark and persist `EvaluationResult` rows
- `GET /api/evaluation/results` — Return latest measured evaluation run (or `has_run: false` before first run)
- `GET /api/dashboard/stats` — Real-time DB metrics, top domains, and knowledge growth timeline

## System Administration (Admin RBAC)
- `GET /api/admin/users` — List all users
- `PATCH /api/admin/users/{id}` — Update user role or active status
- `GET /api/admin/roles` — List roles and permissions
- `POST /api/admin/departments` — Create a new department
- `GET /api/admin/logs` — Inspect sanitized audit logs
- `GET /api/admin/ai-status` — Inspect AI provider connectivity & mode (never exposes API keys)
