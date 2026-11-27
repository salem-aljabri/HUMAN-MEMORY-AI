# HUMAN MEMORY AI — الذاكرة البشرية الذكية

> **Every Experience Becomes Knowledge. Every Knowledge Saves Time.**  
> *كل تجربة تتحول إلى معرفة.. وكل معرفة توفر الوقت*

**HUMAN MEMORY AI** is an institutional cognitive memory platform built for **Sheraa Hackathon 2026**. It transforms unstructured operational and engineering experiences inside experts' minds into verified, semantically connected, and source-cited organizational knowledge.

> **النسخة العربية المختصرة:** منصة ذكاء اصطناعي مؤسسية تحوّل الخبرات العملية اليومية من عقول الخبراء إلى أصول معرفية منظمة ومعتمدة بشريًا، مع مساعد معرفي يجيب اعتمادًا على المصادر المؤسسية المعتمدة فقط ويمنع الهلوسة تمامًا. راجع [دليل المحكّمين باللغة العربية](docs/demo-guide.md).

---

## The Problem

Organizations lose critical troubleshooting expertise whenever senior engineers rotate, retire, or resolve incidents informally in chats and personal notes. Traditional document archives store static files without structured root-cause knowledge, and generic chatbots hallucinate plausible-sounding but unverified fixes.

## Proposed Solution

**HUMAN MEMORY AI** enforces an 8-stage institutional knowledge lifecycle:

1. **Capture**: Experts log incidents via structured text or voice recording/audio upload.
2. **Transcribe**: `SpeechService` converts audio into an editable transcript before analysis.
3. **Extract**: `KnowledgeExtractionService` extracts Problem, Root Cause, Symptoms, Tools, Ordered Steps, Outcome, Lessons Learned, Warnings, and Keywords.
4. **Review**: Human experts/admins verify, edit, re-analyze, draft, reject, or approve. **No knowledge becomes searchable before human approval.**
5. **Store**: Original expert narratives remain preserved separately from editable extracted knowledge cards.
6. **Connect**: Approved experiences are automatically linked via semantic similarity in a visual Knowledge Graph.
7. **Retrieve**: Hybrid semantic vector + bilingual Arabic/English lexical search queries **approved** records only.
8. **Answer**: `ConfidenceGroundingService` blocks ungrounded answers; `AnswerGenerationService` responds with structured steps and clickable `Knowledge Sources`.

---

## Key Features

- **Arabic-First RTL SaaS UI** (`Cairo` & `IBM Plex Sans Arabic`) with instant **EN/LTR toggle** and Navy Dark enterprise theme (`#0B1120`, `#111C32`, `#2563EB`, `#38BDF8`).
- **Voice & Text Experience Capture**: Live browser recording with duration timer, audio file upload, and editable transcription.
- **Human-in-the-Loop Extraction & Review**: AI-extracted badge, pending review queue, inline editor, version tracking, and immutable original source text.
- **Strictly Grounded AI Knowledge Assistant**: Returns structured problem summary, solution, steps, warnings, expert attribution, similarity score, and clickable `Knowledge Sources` — or strictly refuses when verified knowledge is insufficient.
- **Interactive Knowledge Graph**: Visualizes real stored relationships (`experience_relationships`), similarities, and differences.
- **Live Evaluation Center**: 10 benchmark questions tied to the synthetic dataset. Never claims accuracy before execution — judges trigger live runs and inspect per-question results.
- **Role-Based Access Control (RBAC)**: Enforced in FastAPI (`expert`, `employee`, `admin`) with Argon2id password hashing, JWT authentication, protected audio uploads, and audit logging.
- **Transparent Demo Mode**: Works seamlessly without external API keys using local semantic retrieval and clearly labeled synthetic demo data.

---

## User Journey

1. Click **`Explore Demo`** on the login screen (or sign in as `expert`, `employee`, or `admin`).
2. Inspect or capture an experience in **Capture Experience** / **AI Extraction**.
3. Edit or approve the extracted knowledge card so it enters **Knowledge Memory**.
4. Query **Ask Your Organization's Memory** with rephrased Arabic/English questions and inspect cited **Knowledge Sources**.
5. Test an out-of-scope question to verify the **Anti-Hallucination Refusal**.
6. Explore **Related Experiences** graph and run the 10-question benchmark in **Evaluation Center**.

---

## Screenshots

> Run the application locally and capture screenshots into `docs/screenshots/` to populate these slots before publishing to GitHub:

- `docs/screenshots/01-dashboard.png` — *Dashboard & Collective Memory Analytics (Pending local capture)*
- `docs/screenshots/02-capture-extraction.png` — *Experience Capture & AI Extraction Review (Pending local capture)*
- `docs/screenshots/03-assistant-grounded.png` — *Grounded AI Assistant with Knowledge Sources (Pending local capture)*
- `docs/screenshots/04-evaluation-center.png` — *Evaluation Center Benchmark Results (Pending local capture)*

---

## Architecture

See [docs/architecture.md](docs/architecture.md), [docs/database.md](docs/database.md), and [docs/api.md](docs/api.md) for detailed diagrams and specifications.

```text
human-memory-ai/
├── frontend/          # React 18, TypeScript, Vite, Tailwind CSS, TanStack Query
├── backend/           # Python 3.12, FastAPI, SQLAlchemy 2, Alembic, AI Engine
├── database/          # PostgreSQL + pgvector init.sql & idempotent seed.py
├── docs/              # Architecture, DB schema, API docs, Arabic judge guide
├── tests/             # End-to-end pytest suite (lifecycle, RAG, RBAC, eval)
├── docker-compose.yml # PostgreSQL (pgvector) + Backend + Frontend
├── .env.example
└── LICENSE
```

---

## Tech Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons, React Router v6, TanStack Query
- **Backend**: Python 3.12+, FastAPI, Pydantic v2, SQLAlchemy 2.x, Alembic, Argon2id, PyJWT
- **Database**: PostgreSQL 16 + `pgvector` + `JSONB` + Full-Text Search (with automatic local SQLite compatibility for zero-setup demos/tests)
- **AI Layer**: Swappable provider abstraction (`DemoAIProvider` local semantic RAG / `OpenAICompatibleProvider`)

---

## Installation & Running Locally

### Option 1: Local Zero-Setup Run (Python + Node)

**1. Backend & Seeded Database**
```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
python ../database/seed.py
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

**2. Frontend**
```bash
cd frontend
npm install
npm run dev
```
Open `http://127.0.0.1:5173`. Swagger API docs are available at `http://127.0.0.1:8000/docs`.

### Option 2: Docker Compose (PostgreSQL + pgvector + Backend + Frontend)
```bash
cp .env.example .env
docker compose up --build
```
- Frontend: `http://localhost:3000`
- Backend API & Swagger: `http://localhost:8000/docs`

---

## Environment Variables

Copy `.env.example` to `.env` and adjust as needed. Never commit `.env` or real API keys.

- `DATABASE_URL`: Defaults to `sqlite:///./human_memory.db` for local run; set to `postgresql+psycopg://postgres:postgres@localhost:5432/human_memory` for PostgreSQL + pgvector.
- `JWT_SECRET_KEY`: Strong random secret for signing JWT tokens.
- `AI_PROVIDER`: `"demo"` (default) or `"openai"` / `"openai_compatible"`.
- `AI_API_KEY`: Optional external provider key; when empty, Demo Mode is transparently activated.

---

## Demo Login Credentials

Or click **`Explore Demo`** on the login screen for 1-click access:

| Role | Email | Password | Permissions |
|---|---|---|---|
| **Expert** | `expert@humanmemory.ai` | `Expert@2026` | Capture, extract, edit, approve/reject experiences |
| **Employee** | `employee@humanmemory.ai` | `Employee@2026` | Ask AI Assistant, search approved memory, view sources |
| **Admin** | `admin@humanmemory.ai` | `Admin@2026` | Full governance, user roles, departments, logs, AI status |

> **Dataset Notice**: The seeded 10+1 operational experiences are clearly labeled **Synthetic Demo Data** (`is_demo_synthetic = true`) created for demonstration and evaluation.

---

## Running Tests

```bash
cd backend
.\.venv\Scripts\python.exe -m pytest ../tests -v
```

Tests verify experience creation, AI extraction, editing without losing raw source text, human approval, isolation of unapproved records, semantic graph relationships, grounded answers, anti-hallucination refusal, RBAC enforcement, audio transcription, and the 10-question Evaluation Center benchmark.

---

## Prototype Limitations

- When no external `AI_API_KEY` is provided, Speech-to-Text, Knowledge Extraction, and Answer Synthesis run via deterministic local algorithms and clearly indicate **Demo Mode**.
- Local zero-setup mode uses SQLite JSON vector storage; production deployments should use the included PostgreSQL + `pgvector` configuration.

## Future Roadmap

- Multi-tenant organization workspaces with SSO / OIDC integration.
- Background asynchronous batch re-indexing and feedback loops from field technicians.
- Real-time streaming Whisper Arabic dialect transcription and automated SOP export (PDF/Markdown).
