-- Migration: Add Supabase Auth integration to existing database
-- Run this once against your Supabase Postgres database to add the
-- supabase_id column to the users table and set up Data API access.
--
-- How to run:
--   psql "$DATABASE_URL" -f db/migrate-to-supabase-auth.sql
-- Or paste into Supabase Dashboard → SQL Editor → Run

BEGIN;

-- 1. Link users table to Supabase Auth
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS supabase_id UUID
  REFERENCES auth.users(id) ON DELETE CASCADE;

-- Make it unique (safe to run if column already exists)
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

-- 2. Drop the old sessions table (no longer needed — Supabase Auth manages sessions)
-- Only drop it if it's empty or you've verified no active sessions need preserving.
-- Uncomment the line below when you're ready:
-- DROP TABLE IF EXISTS sessions;

-- 3. Enable RLS on users (if not already)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE repositories ENABLE ROW LEVEL SECURITY;
ALTER TABLE skills ENABLE ROW LEVEL SECURITY;

-- 4. Grant Data API read access to authenticated role
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT SELECT ON repositories TO authenticated;
    GRANT SELECT ON skills TO authenticated;
    GRANT SELECT ON users TO authenticated;
  END IF;
END $$;

-- 5. RLS policies for Data API access (PostgREST with Supabase Auth JWT)
-- Repositories: authenticated users can only see their own
DROP POLICY IF EXISTS "repositories_select_own" ON repositories;
CREATE POLICY "repositories_select_own" ON repositories
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT id FROM users WHERE supabase_id = auth.uid())
  );

-- Skills: authenticated users can only see their own
DROP POLICY IF EXISTS "skills_select_own" ON skills;
CREATE POLICY "skills_select_own" ON skills
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT id FROM users WHERE supabase_id = auth.uid())
  );

-- Users: authenticated users can see only their own row
DROP POLICY IF EXISTS "users_select_own" ON users;
CREATE POLICY "users_select_own" ON users
  FOR SELECT TO authenticated
  USING (supabase_id = auth.uid());

COMMIT;
