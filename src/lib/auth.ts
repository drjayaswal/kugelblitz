import { cache } from "react"
import { cookies } from "next/headers"
import { connection } from "next/server"
import { randomUUID } from "node:crypto"
import { and, eq, gt, lt, sql } from "drizzle-orm"
import { db } from "./db"
import { users, userSessions } from "@/db/schema"
import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE,
  signSessionToken,
  verifySessionToken,
} from "./session"
import type { GithubUser } from "./github"

export interface SessionUser {
  /** Internal DB user id (from our users table) */
  id: number
  githubId: number
  githubLogin: string
  avatarUrl: string | null
}

/**
 * Session lookup: verifies the HMAC-signed cookie AND confirms that the session
 * has not been revoked. Deduplicated per request with React cache().
 */
export const getSession = cache(async (): Promise<SessionUser | null> => {
  await connection()
  const cookieStore = await cookies()
  const payload = await verifySessionToken(cookieStore.get(SESSION_COOKIE_NAME)?.value)
  if (!payload) return null

  const rows = await db
    .select({
      id: users.id,
      githubId: users.githubId,
      githubLogin: users.githubLogin,
      avatarUrl: users.avatarUrl,
    })
    .from(userSessions)
    .innerJoin(users, eq(users.id, userSessions.userId))
    .where(
      and(
        eq(userSessions.id, payload.sessionId),
        eq(userSessions.userId, payload.userId),
        gt(userSessions.expiresAt, sql`now()`),
      ),
    )
    .limit(1)

  return rows[0] ?? null
})

/**
 * Upserts a GitHub user into the `users` table on sign-in.
 */
export async function upsertGithubUser(githubUser: GithubUser): Promise<SessionUser> {
  const rows = await db
    .insert(users)
    .values({
      githubId: githubUser.id,
      githubLogin: githubUser.login,
      avatarUrl: githubUser.avatar_url ?? null,
    })
    .onConflictDoUpdate({
      target: users.githubId,
      set: {
        githubLogin: githubUser.login,
        avatarUrl: githubUser.avatar_url ?? null,
        updatedAt: sql`now()`,
      },
    })
    .returning({
      id: users.id,
      githubId: users.githubId,
      githubLogin: users.githubLogin,
      avatarUrl: users.avatarUrl,
    })

  if (rows.length === 0) {
    throw new Error("Failed to upsert user record")
  }
  return rows[0]
}

/** Starts a server-side session and returns the signed cookie value for it. */
export async function createSessionToken(user: SessionUser): Promise<string> {
  const sessionId = randomUUID()
  const token = await signSessionToken({ sessionId, userId: user.id, githubId: user.githubId })
  await db
    .delete(userSessions)
    .where(and(eq(userSessions.userId, user.id), lt(userSessions.expiresAt, sql`now()`)))
  await db.insert(userSessions).values({
    id: sessionId,
    userId: user.id,
    expiresAt: new Date(Date.now() + SESSION_MAX_AGE * 1000).toISOString(),
  })
  return token
}

/** Signs out this browser: revokes the session on the server and clears the cookie. */
export async function signOut(): Promise<void> {
  const cookieStore = await cookies()
  const payload = await verifySessionToken(cookieStore.get(SESSION_COOKIE_NAME)?.value)
  cookieStore.delete(SESSION_COOKIE_NAME)
  if (payload) await db.delete(userSessions).where(eq(userSessions.id, payload.sessionId))
}
