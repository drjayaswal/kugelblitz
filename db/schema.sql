BEGIN;

-- ─── Users ────────────────────────────────────────────────────────────────────
-- Links Supabase Auth users (auth.users) to our application users table.
-- The github_id uniquely identifies the GitHub account.
CREATE TABLE IF NOT EXISTS users (
  id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  supabase_id          UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  github_id            BIGINT  NOT NULL UNIQUE,
  github_login         TEXT    NOT NULL,
  avatar_url           TEXT,
  github_access_token  TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── Repositories ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS repositories (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id        BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  github_id      BIGINT NOT NULL,
  full_name      TEXT   NOT NULL,
  default_branch TEXT,
  connected_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  disconnected_at TIMESTAMPTZ,
  UNIQUE(user_id, github_id)
);
CREATE INDEX IF NOT EXISTS repositories_user_id_idx ON repositories(user_id);

-- ─── Repository Snapshots ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS repository_snapshots (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  repository_id   BIGINT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
  kind            TEXT   NOT NULL,
  payload         JSONB  NOT NULL,
  captured_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS repository_snapshots_repo_kind_idx
  ON repository_snapshots(repository_id, kind, captured_at DESC);

-- ─── Repository Records ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS repository_records (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  repository_id BIGINT NOT NULL REFERENCES repositories(id),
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
  repository_id BIGINT NOT NULL REFERENCES repositories(id),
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

-- ─── Migrations (safe to run on existing DB) ──────────────────────────────────
ALTER TABLE repositories ADD COLUMN IF NOT EXISTS disconnected_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS github_access_token TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS supabase_id UUID
  REFERENCES auth.users(id) ON DELETE CASCADE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'users_supabase_id_key'
    AND conrelid = 'users'::regclass
  ) THEN
    ALTER TABLE users ADD CONSTRAINT users_supabase_id_key UNIQUE (supabase_id);
  END IF;
END $$;

-- ─── Row-Level Security ───────────────────────────────────────────────────────
-- The application accesses tables through the server-side pg connection
-- (DATABASE_URL) which connects as the DB owner and bypasses RLS.
-- The Supabase Data API (PostgREST) uses the anon/authenticated roles;
-- we selectively grant read access to specific tables below.

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE repositories ENABLE ROW LEVEL SECURITY;
ALTER TABLE repository_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE repository_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE repository_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE skills ENABLE ROW LEVEL SECURITY;

-- Revoke ALL from API roles by default (deny-first)
REVOKE ALL PRIVILEGES ON TABLE
  users, repositories, repository_snapshots,
  repository_records, repository_evidence, skills
FROM PUBLIC;

DO $$
DECLARE api_role text;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format(
        'REVOKE ALL PRIVILEGES ON TABLE users, repositories, repository_snapshots,
         repository_records, repository_evidence, skills FROM %I',
        api_role
      );
    END IF;
  END LOOP;
END $$;

-- ─── Data API: grant read access to repositories and skills ───────────────────
-- The authenticated role can only see rows that belong to the signed-in user.
-- These policies are enforced by PostgREST when using the anon/authenticated key.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    -- repositories: read own rows
    GRANT SELECT ON repositories TO authenticated;
    -- skills: read own rows
    GRANT SELECT ON skills TO authenticated;
    -- users: read own row
    GRANT SELECT ON users TO authenticated;
  END IF;
END $$;

-- RLS policies for Data API (PostgREST with Supabase Auth JWT)
-- repositories — owner sees their own
DROP POLICY IF EXISTS "repositories_select_own" ON repositories;
CREATE POLICY "repositories_select_own" ON repositories
  FOR SELECT TO authenticated
  USING (
    user_id = (
      SELECT id FROM users WHERE supabase_id = auth.uid()
    )
  );

-- skills — owner sees their own
DROP POLICY IF EXISTS "skills_select_own" ON skills;
CREATE POLICY "skills_select_own" ON skills
  FOR SELECT TO authenticated
  USING (
    user_id = (
      SELECT id FROM users WHERE supabase_id = auth.uid()
    )
  );

-- users — see own row only
DROP POLICY IF EXISTS "users_select_own" ON users;
CREATE POLICY "users_select_own" ON users
  FOR SELECT TO authenticated
  USING (supabase_id = auth.uid());

COMMIT;

