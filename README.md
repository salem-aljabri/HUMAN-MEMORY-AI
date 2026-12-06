# HUMAN MEMORY AI — الذاكرة البشرية الذكية

> **Every Experience Becomes Knowledge. Every Knowledge Saves Time.**  
> *كل تجربة تتحول إلى معرفة.. وكل معرفة توفر الوقت*

**HUMAN MEMORY AI** is an institutional cognitive memory platform developed for **Sheraa Hackathon 2026**. It captures operational and engineering expertise from domain experts, extracts structured knowledge via AI, enforces human-in-the-loop approval before indexing, clarifies ambiguous user questions, disambiguates competing root causes, and delivers strictly source-cited answers.

> **النسخة العربية المختصرة:** منصة ذكاء اصطناعي مؤسسية تحوّل الخبرات العملية من عقول الخبراء إلى أصول معرفية منظمة ومعتمدة بشريًا، مع مساعد معرفي يتعامل مع الأسئلة الغامضة ويقترح صياغات أفضل ويجيب بالمصادر المعتمدة فقط ويمنع الهلوسة. راجع [دليل المحكّمين](docs/demo-guide.md)، و[سجل التطوير](DEVELOPMENT-LOG.md)، و[تقرير الاختبارات](TEST-REPORT.md).

---

## Problem & Proposed Solution

- **The Problem:** Critical troubleshooting knowledge is trapped in informal chats and experts' heads; traditional archives store raw unsearchable files, generic chatbots hallucinate unverified fixes, and non-expert users struggle to formulate technical queries or distinguish similar symptoms with different root causes.
- **The Solution:** An 8-stage verified knowledge pipeline:
  `Capture` → `Transcribe` → `Extract` → `Human Review & Approve` → `Store (Immutable Raw + Versioned Knowledge)` → `Connect (Knowledge Graph)` → `Hybrid Retrieve + Rerank` → `Verify Sources & Grounded Answer`

---

## Key Features Implemented

- **Semantic & Hybrid Retrieval with Reranking:** Bilingual Arabic/English normalization, colloquial synonym expansion (e.g., طلمبة/مضخة، ماتور/محرك، نت/شبكة), and multi-field matching across Problem, Symptoms, Root Cause, Context, and Solution Steps — strictly restricted to `approved` records.
- **Ambiguity Detection & Clarification Loop:** Detects underspecified queries (e.g., *"عندي مشكلة في المضخة"*) and asks targeted clarifying questions before searching rather than guessing.
- **Smart Question Assistant:** Analyzes draft queries against actual stored institutional memory, flags missing details, suggests clearer rewrites, and surfaces memory-grounded prompts.
- **Similar-Problem Disambiguation:** When multiple approved experiences share symptoms but have different root causes, displays side-by-side cause comparison instead of merging them into one claim.
- **100% Source Attribution & Anti-Hallucination:** Tracks `experience_id`, `expert_name`, `knowledge_version`, `experience_created_at`, `match_reason`, and `claim_verified`; explicitly refuses out-of-scope questions.
- **Structured Capture & Human-in-the-Loop Governance:** 12-field capture (text or voice), completeness check before extraction, explicit *"Unknown"* toggles, `missing_information` detection, and immutable raw source with `knowledge_revisions` audit log.
- **Evaluation, Speed & User Testing Center:** Measures Retrieval Accuracy (10 baseline + 7 extended cases), Source Reliability, Question Understanding, Traditional-vs-AI Resolution Time Reduction, and exportable User Testing feedback.
- **Arabic RTL / English LTR SaaS UI:** Navy Dark (`#0B1120`, `#111C32`, `#2563EB`, `#38BDF8`), `Explore Demo` 1-click judge access, role switcher (`Expert`, `Employee`, `Admin`), and interactive 7-step Judge Tour.

---

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons, React Router v6, TanStack Query
- **Backend:** Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2.x, Alembic, Argon2id, PyJWT
- **Database:** PostgreSQL 16 + `pgvector` + `JSONB` + Full-Text Search (with automatic zero-setup SQLite compatibility for local evaluation)
- **AI Abstraction:** Swappable `BaseAIProvider` (`DemoAIProvider` local semantic engine when no API key is configured / `OpenAICompatibleProvider` via `.env`)

---

## Running Locally

### Option 1: Zero-Setup Local Run

**1. Backend**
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
Open `http://127.0.0.1:5173` and click **`Explore Demo`**. Swagger docs: `http://127.0.0.1:8000/docs`.

### Option 2: Docker Compose (PostgreSQL + pgvector)
```bash
cp .env.example .env
docker compose up --build
```

### Option 3: Deploy on Render (Blueprint)
A complete [render.yaml](render.yaml) Blueprint is included for 1-click deployment of Managed PostgreSQL 16 + FastAPI Web Service + React Static Site. See [docs/render-deployment.md](docs/render-deployment.md) for step-by-step setup and PostgreSQL migration instructions.

---

## Demo Accounts

| Role | Email | Password |
|---|---|---|
| **Expert** | `expert@humanmemory.ai` | `Expert@2026` |
| **Employee** | `employee@humanmemory.ai` | `Employee@2026` |
| **Admin** | `admin@humanmemory.ai` | `Admin@2026` |

> All seeded experiences are clearly marked **Synthetic Demo Data** (`is_demo_synthetic = true`).

---

## Running Tests

```bash
cd backend
.\.venv\Scripts\python.exe -m pytest ../tests -v
```
- Verified output: **8/8 tests passed** (`tests/test_human_memory_ai.py` and `tests/test_extended_and_stress.py`).
- See [TEST-REPORT.md](TEST-REPORT.md) for measured baseline, extended, speed, and concurrency results, and [DEVELOPMENT-LOG.md](DEVELOPMENT-LOG.md) for the full engineering changelog.

---

## Screenshots

> Capture live browser screenshots after running locally into `docs/screenshots/`:
- `docs/screenshots/01-dashboard.png`
- `docs/screenshots/02-assistant-clarification.png`
- `docs/screenshots/03-capture-completeness.png`
- `docs/screenshots/04-evaluation-scorecard.png`

---

## Prototype Limitations

- Without an external `AI_API_KEY`, Speech-to-Text, Knowledge Extraction, and Synthesis operate in transparent **Demo Mode** using deterministic bilingual algorithms.
- Load testing was verified under 5 concurrent threads in local SQLite mode; high-volume production load should use the included PostgreSQL + `pgvector` Docker deployment.
