import { createClient } from "@/lib/supabase/server"
import { connection } from "next/server"
import { sql } from "drizzle-orm"
import { db } from "./db"
import { users } from "@/db/schema"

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
  const rows = await db
    .insert(users)
    .values({
      supabaseId: user.id,
      githubId,
      githubLogin: user.user_metadata?.user_name ?? user.user_metadata?.preferred_username ?? "",
      avatarUrl: user.user_metadata?.avatar_url ?? null,
    })
    .onConflictDoUpdate({
      target: users.githubId,
      set: {
        supabaseId: user.id,
        githubLogin: user.user_metadata?.user_name ?? user.user_metadata?.preferred_username ?? "",
        avatarUrl: user.user_metadata?.avatar_url ?? null,
        updatedAt: sql`now()`,
      },
    })
    .returning({
      id: users.id,
      githubId: users.githubId,
      githubLogin: users.githubLogin,
      avatarUrl: users.avatarUrl,
    })

  if (rows.length === 0) return null
  const row = rows[0]
  return {
    id: row.id,
    githubId: row.githubId,
    githubLogin: row.githubLogin,
    avatarUrl: row.avatarUrl,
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
