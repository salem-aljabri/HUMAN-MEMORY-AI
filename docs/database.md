# Database Design — HUMAN MEMORY AI

## Core Principles

- **UUID Primary Keys** across all 16 tables (`GUID` dialect-aware type: PostgreSQL `UUID` / SQLite `CHAR(36)`).
- **Separation of Raw Source & Extracted Knowledge**: Editing `extracted_knowledge` increments `version`, appends a snapshot to `knowledge_revisions`, and never deletes or overwrites `experiences.raw_description`.
- **Approval Gate**: `experiences.status` (`draft`, `processing`, `extracted`, `pending_review`, `approved`, `rejected`) enforces strict isolation before institutional retrieval.
- **Safe Schema Evolution**: `init_db()` runs `_sync_missing_columns()` to safely add new columns to existing SQLite or PostgreSQL databases without data loss.

## Tables (16 Total)

| Table | Purpose |
|---|---|
| `roles` | RBAC definitions (`expert`, `employee`, `admin`) |
| `departments` | Organizational domains |
| `users` | Authenticated accounts with Argon2id password hashes |
| `experiences` | Original captured expert narratives, symptoms, context, warnings, unknown flags, and approval status |
| `extracted_knowledge` | Structured knowledge cards (`problem`, `context`, `root_cause`, `missing_information`, etc.) |
| `knowledge_revisions` | Full versioned audit trail of extractions, edits, approvals, and rejections |
| `experience_embeddings` | 384-d semantic vectors (`Vector(384)`) and composite searchable text |
| `experience_relationships` | Weighted semantic links (`similarity_score`, `similarities`, `differences`) |
| `questions` | User queries, clarification context, and `parsed_intent` |
| `answers` | Grounded / partial / clarification_needed / refused responses, stage timings, & `source_reliability_score` |
| `answer_sources` | Traceable citations (`experience_id`, `expert_name`, `knowledge_version`, `match_reason`, `claim_verified`) |
| `evaluation_questions` | 10 baseline benchmark questions |
| `evaluation_results` | Timestamped benchmark run outcomes (`is_correct`, `source_verified`, `problem_understood`, `response_time_ms`) |
| `resolution_comparisons` | Traditional manual search vs. HUMAN MEMORY AI resolution speed measurements |
| `user_feedback` | Structured user testing evaluation responses |
| `activity_logs` | Security and workflow audit trail (sanitized against secrets) |
