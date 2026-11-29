import { createClient } from "@/lib/supabase/server"
import { connection } from "next/server"
import { query } from "./db"

export interface SessionUser {
  /** Internal DB user id (from our users table) */
  id: number
  githubId: number
  githubLogin: string
  avatarUrl: string | null
  /** Supabase Auth UUID (sub) */
  supabaseId: string
}

/**
 * Returns the currently signed-in user by reading the Supabase Auth session.
 * Supabase Auth is the source of truth for authentication; we look up the
 * matching row in our `users` table using the GitHub user id stored in
 * user_metadata during the OAuth callback.
 */
export async function getSession(): Promise<SessionUser | null> {
  await connection()
  const supabase = await createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) return null

  const githubId = user.user_metadata?.provider_id
    ? Number(user.user_metadata.provider_id)
    : user.user_metadata?.user_name
      ? null
      : null

  if (!githubId) return null

  // Upsert the user row so it always exists (handles first sign-in and updates)
  const rows = await query<{
    id: number
    github_id: number
    github_login: string
    avatar_url: string | null
  }>(
    `INSERT INTO users (supabase_id, github_id, github_login, avatar_url)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (github_id) DO UPDATE
       SET supabase_id  = EXCLUDED.supabase_id,
           github_login = EXCLUDED.github_login,
           avatar_url   = EXCLUDED.avatar_url,
           updated_at   = now()
     RETURNING id, github_id, github_login, avatar_url`,
    [
      user.id,
      githubId,
      user.user_metadata?.user_name ?? user.user_metadata?.preferred_username ?? "",
      user.user_metadata?.avatar_url ?? null,
    ],
  )

  if (rows.length === 0) return null
  const row = rows[0]
  return {
    id: row.id,
    githubId: row.github_id,
    githubLogin: row.github_login,
    avatarUrl: row.avatar_url,
    supabaseId: user.id,
  }
}

/**
 * Sign out the current user from Supabase Auth.
 */
export async function signOut(): Promise<void> {
  const supabase = await createClient()
  await supabase.auth.signOut()
}
