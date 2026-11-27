BEGIN;
CREATE TABLE IF NOT EXISTS users (
  id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  github_id            BIGINT  NOT NULL UNIQUE,
  github_login         TEXT    NOT NULL,
  avatar_url           TEXT,
  github_access_token  TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash  BYTEA    PRIMARY KEY,
  user_id     BIGINT   NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions(user_id);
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
ALTER TABLE repositories ADD COLUMN IF NOT EXISTS disconnected_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS github_access_token TEXT;
CREATE TABLE IF NOT EXISTS repository_snapshots (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  repository_id   BIGINT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
  kind            TEXT   NOT NULL,
  payload         JSONB  NOT NULL,
  captured_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS repository_snapshots_repo_kind_idx
  ON repository_snapshots(repository_id, kind, captured_at DESC);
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

CREATE TABLE IF NOT EXISTS repository_evidence (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  repository_id BIGINT NOT NULL REFERENCES repositories(id),
  folder TEXT NOT NULL CHECK (folder IN ('screenshots', 'responses', 'data')),
  name TEXT NOT NULL,
  content BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(repository_id, folder, name)
);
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

COMMIT;
