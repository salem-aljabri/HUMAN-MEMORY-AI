# Database Design — HUMAN MEMORY AI

## Core Principles

- **UUID Primary Keys** across all 13 tables (`GUID` dialect-aware type: PostgreSQL `UUID` / SQLite `CHAR(36)`).
- **Separation of Raw Source & Extracted Knowledge**: Editing `extracted_knowledge` increments `version` and never deletes or overwrites `experiences.raw_description`.
- **Approval Gate**: `experiences.status` (`draft`, `extracted`, `pending_review`, `approved`, `rejected`) enforces strict isolation before institutional retrieval.
- **pgvector & JSONB**: Production/Docker uses PostgreSQL 16 with `pgvector` (`Vector(384)`) and `JSONB` columns, plus GIN full-text indexing (`database/init.sql`).

## Tables

| Table | Purpose |
|---|---|
| `roles` | RBAC definitions (`expert`, `employee`, `admin`) |
| `departments` | Organizational domains (Maintenance, Electrical, Networks, Operations, IT Support) |
| `users` | Authenticated accounts with Argon2id password hashes |
| `experiences` | Original captured expert narratives, audio metadata, and approval status |
| `extracted_knowledge` | Structured AI/human-reviewed knowledge cards linked 1:1 to `experiences` |
| `experience_embeddings` | 384-d semantic vectors (`Vector(384)`) and searchable composite text |
| `experience_relationships` | Directed/weighted semantic links (`similarity_score`, `similarities`, `differences`) |
| `questions` | Natural-language queries asked in the AI Knowledge Assistant |
| `answers` | Grounded / partial / refused structured responses with `confidence_score` |
| `answer_sources` | Traceable join linking each `answer` to cited `experiences` and relevance rank |
| `evaluation_questions` | 10 benchmark questions with reference answers and expected source IDs |
| `evaluation_results` | Timestamped benchmark run outcomes (`run_id`, `is_correct`, `top_similarity_score`) |
| `activity_logs` | Security and workflow audit trail (sanitized against secrets/passwords) |
