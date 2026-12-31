-- Upgrades a database created before the security hardening release.
-- Back up first. Run as the role the app connects with (the table owner), then
-- deploy the new version straight away. Safe to run more than once.
--
-- Effects: everyone has to sign in again, and only the newest GitHub snapshot of
-- each kind is kept (older copies were never read by the app).
BEGIN;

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

-- Keep only the newest snapshot of each kind.
DELETE FROM repository_snapshots older
USING repository_snapshots newer
WHERE older.repository_id = newer.repository_id
  AND older.kind = newer.kind
  AND (older.captured_at, older.id) < (newer.captured_at, newer.id);

DROP INDEX IF EXISTS repository_snapshots_repo_kind_idx;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'repository_snapshots_repository_id_kind_key'
      AND conrelid = 'public.repository_snapshots'::regclass
  ) THEN
    ALTER TABLE repository_snapshots
      ADD CONSTRAINT repository_snapshots_repository_id_kind_key UNIQUE (repository_id, kind);
  END IF;
END $$;

-- Deleting a user or repository must also delete its records and evidence.
DO $$
DECLARE
  c RECORD;
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['repository_records', 'repository_evidence'] LOOP
    FOR c IN
      SELECT conname FROM pg_constraint
      WHERE contype = 'f'
        AND conrelid = format('public.%I', t)::regclass
        AND confrelid = 'public.repositories'::regclass
    LOOP
      EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', t, c.conname);
    END LOOP;
    EXECUTE format(
      'ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (repository_id) REFERENCES public.repositories(id) ON DELETE CASCADE',
      t, t || '_repository_id_fkey');
  END LOOP;
END $$;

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
