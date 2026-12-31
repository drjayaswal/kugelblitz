BEGIN;

-- ─── Users ────────────────────────────────────────────────────────────────────
-- The github_id uniquely identifies the GitHub account.
CREATE TABLE IF NOT EXISTS users (
  id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  github_id            BIGINT  NOT NULL UNIQUE,
  github_login         TEXT    NOT NULL,
  avatar_url           TEXT,
  github_access_token  TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── Repositories ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS repositories (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  github_id       BIGINT NOT NULL,
  full_name       TEXT   NOT NULL,
  default_branch  TEXT,
  connected_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  disconnected_at TIMESTAMPTZ,
  UNIQUE(user_id, github_id)
);
CREATE INDEX IF NOT EXISTS repositories_user_id_idx ON repositories(user_id);

-- ─── User Sessions ────────────────────────────────────────────────────────────
-- One row per signed-in browser. Deleting the row signs that browser out.
CREATE TABLE IF NOT EXISTS user_sessions (
  id         UUID PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS user_sessions_user_id_idx ON user_sessions(user_id);

-- ─── Rate Limits ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS rate_limits (
  key          TEXT PRIMARY KEY,
  window_start TIMESTAMPTZ NOT NULL,
  hits         INTEGER NOT NULL
);

-- ─── Repository Snapshots ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS repository_snapshots (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  repository_id   BIGINT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
  kind            TEXT   NOT NULL,
  payload         JSONB  NOT NULL,
  captured_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT repository_snapshots_repository_id_kind_key UNIQUE (repository_id, kind)
);

-- ─── Repository Records ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS repository_records (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  repository_id BIGINT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('review', 'todo')),
  source_key TEXT,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (repository_id, kind, source_key)
);
CREATE INDEX IF NOT EXISTS repository_records_repo_idx ON repository_records(repository_id, kind);

-- ─── Repository Evidence ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS repository_evidence (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  repository_id BIGINT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
  folder TEXT NOT NULL CHECK (folder IN ('screenshots', 'responses', 'data')),
  name TEXT NOT NULL,
  content BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(repository_id, folder, name)
);

-- ─── Skills ───────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS skills (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       TEXT   NOT NULL,
  content    TEXT   NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, name)
);
CREATE INDEX IF NOT EXISTS skills_user_id_idx ON skills(user_id);

-- ─── User AI Configs ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS user_ai_configs (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id           BIGINT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  provider          TEXT   NOT NULL CHECK (provider IN ('openai', 'anthropic', 'gemini', 'custom')),
  model             TEXT   NOT NULL,
  base_url          TEXT,
  api_key_encrypted TEXT   NOT NULL,
  key_last4         TEXT   NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── Access protection ────────────────────────────────────────────────────────
-- The app connects as the table owner, which bypasses row-level security. Every
-- other role, including the Neon and Supabase Data API roles, is denied.
DO $$
DECLARE
  t TEXT;
  r TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['users', 'user_sessions', 'rate_limits', 'repositories',
    'repository_snapshots', 'repository_records', 'repository_evidence', 'skills', 'user_ai_configs']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', t);
    FOREACH r IN ARRAY ARRAY['anon', 'anonymous', 'authenticated'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
        EXECUTE format('REVOKE ALL ON public.%I FROM %I', t, r);
      END IF;
    END LOOP;
  END LOOP;
END $$;

COMMIT;
