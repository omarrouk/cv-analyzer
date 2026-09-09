CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS analysis_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  status VARCHAR(20) NOT NULL DEFAULT 'processing',
  cv_text TEXT,
  jd_text TEXT,
  cv_embedding vector(768),
  jd_embedding vector(768),
  similarity_score FLOAT,
  result JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '3 hours'
);

CREATE INDEX IF NOT EXISTS idx_expires_at ON analysis_sessions (expires_at);
