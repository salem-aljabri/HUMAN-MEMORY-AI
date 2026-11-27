-- HUMAN MEMORY AI — PostgreSQL + pgvector Initialization Script
-- Creates required extensions and full-text / vector indexes.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS vector;

-- Note: Tables are managed via SQLAlchemy / Alembic migrations.
-- Once tables are created, the following indexes accelerate hybrid search:

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'experience_embeddings') THEN
        CREATE INDEX IF NOT EXISTS idx_exp_embeddings_ivfflat
        ON experience_embeddings USING ivfflat (embedding vector_cosine_ops)
        WITH (lists = 16);
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'experiences') THEN
        CREATE INDEX IF NOT EXISTS idx_experiences_fts
        ON experiences USING gin (
            to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(raw_description, '') || ' ' || coalesce(final_outcome, ''))
        );
    END IF;
END $$;
