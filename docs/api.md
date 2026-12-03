# REST API Reference — HUMAN MEMORY AI

Interactive OpenAPI / Swagger documentation is automatically served at `/docs` (`http://127.0.0.1:8000/docs`).

## Authentication & Demo Access
- `POST /api/auth/login` — Authenticate with email & password (returns JWT Bearer token)
- `POST /api/auth/register` — Self-register as least-privilege `employee`
- `POST /api/auth/demo` — Instant `Explore Demo` login (`expert` | `employee` | `admin`)
- `GET /api/auth/me` — Retrieve authenticated user profile & role

## Experiences, Completeness & Review Workflow (Expert / Admin RBAC)
- `POST /api/experiences/completeness-check` — Validate field completeness before extraction (respecting `unknown_fields`)
- `POST /api/experiences` — Capture a 12-field experience (text or voice) and extract structured knowledge
- `GET /api/experiences` — List experiences (Employees only receive `approved`; Experts/Admins can filter all statuses)
- `GET /api/experiences/{id}` — Get experience detail (`403` if Employee requests an unapproved item)
- `GET /api/experiences/{id}/revisions` — Retrieve versioned revision history (`knowledge_revisions`)
- `PUT /api/experiences/{id}` — Update raw experience metadata
- `DELETE /api/experiences/{id}` — Delete experience (Admin or owning Expert)
- `PUT /api/experiences/{id}/knowledge` — Edit `extracted_knowledge` without altering original raw text (logs revision)
- `POST /api/experiences/{id}/approve` — Human approval; generates embedding, syncs related links, and logs revision
- `POST /api/experiences/{id}/reject` — Reject extraction & log revision
- `POST /api/experiences/{id}/draft` — Save as draft & log revision

## AI Pipeline
- `POST /api/ai/extract` — Run or re-run `KnowledgeExtractionService` on an experience
- `POST /api/ai/transcribe` — Upload audio (`.wav`, `.mp3`, `.webm`, `.ogg`, `.m4a`) to protected storage and run `SpeechService`

## Knowledge Memory & Graph
- `GET /api/knowledge` — Hybrid/text/semantic search across **approved** experiences only
- `GET /api/knowledge/related/{id}` — Retrieve primary node and stored `experience_relationships`
- `GET /api/knowledge/departments` — List organizational departments

## AI Knowledge Assistant (Grounded RAG + Clarification)
- `POST /api/assistant/suggest` — **Smart Question Assistant** suggesting rewrites and memory-grounded prompts
- `POST /api/assistant/ask` — Analyze query, request clarification if ambiguous (`clarification_needed`), or retrieve approved sources with Reranking, disambiguate competing root causes, verify source attribution, and record stage timings
- `GET /api/assistant/history` — Retrieve recent Q&As with source citations

## Evaluation Center, Speed Benchmark & User Feedback
- `GET /api/evaluation/questions` — List the 10 baseline benchmark questions
- `POST /api/evaluation/run` — Execute live benchmark (Accuracy, Source Reliability %, Question Understanding %, ms latency)
- `GET /api/evaluation/results` — Return latest measured evaluation run
- `POST /api/evaluation/run-extended` — Execute 7-case extended diagnostics (colloquialisms, non-tech, bilingual, ambiguity, disambiguation, refusal)
- `POST /api/evaluation/speed-comparison` — Measure live AI time vs. manual search time and compute % reduction
- `GET /api/evaluation/speed-comparison` — List recorded speed benchmarks
- `POST /api/evaluation/feedback` — Submit user testing evaluation survey
- `GET /api/evaluation/feedback` — List user testing results & summary rates
- `GET /api/dashboard/stats` — Real-time DB metrics, retrieval accuracy, source reliability, time reduction, and growth chart

## System Administration (Admin RBAC)
- `GET /api/admin/users` / `PATCH /api/admin/users/{id}` — Manage users & roles
- `GET /api/admin/roles` — List roles and permissions
- `POST /api/admin/departments` — Create a new department
- `GET /api/admin/logs` — Inspect sanitized audit logs
- `GET /api/admin/ai-status` — Inspect AI provider connectivity & mode (never exposes API keys)
