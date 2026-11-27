import { cookies } from "next/headers"
import { createHash, randomBytes } from "node:crypto"
import { query, withTx } from "./db"

export interface SessionUser {
  id: number
  githubId: number
  githubLogin: string
  avatarUrl: string | null
}

const SESSION_COOKIE = "kgb_session"
const SESSION_TTL_DAYS = 30

function hashToken(token: string): Buffer {
  return createHash("sha256").update(token).digest()
}

export function generateToken(): string {
  return randomBytes(32).toString("hex")
}

export async function createSession(userId: number): Promise<string> {
  const token = generateToken()
  const tokenHash = hashToken(token)
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000)

  await query(
    `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)`,
    [tokenHash, userId, expiresAt],
  )

  return token
}

export async function getSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE)?.value
  if (!token) return null

  const tokenHash = hashToken(token)
  const rows = await query<{
    user_id: number
    github_id: number
    github_login: string
    avatar_url: string | null
  }>(
    `SELECT u.id as user_id, u.github_id, u.github_login, u.avatar_url
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [tokenHash],
  )

  if (rows.length === 0) return null
  const row = rows[0]
  return {
    id: row.user_id,
    githubId: row.github_id,
    githubLogin: row.github_login,
    avatarUrl: row.avatar_url,
  }
}

export async function setSessionCookie(token: string) {
  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: SESSION_TTL_DAYS * 24 * 60 * 60,
    path: "/",
  })
}

export async function clearSessionCookie() {
  const cookieStore = await cookies()
  cookieStore.delete(SESSION_COOKIE)
}

export async function deleteSession() {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE)?.value
  if (token) {
    const tokenHash = hashToken(token)
    await query(`DELETE FROM sessions WHERE token_hash = $1`, [tokenHash]).catch(() => null)
  }
  cookieStore.delete(SESSION_COOKIE)
}

export async function upsertUser(githubId: number, githubLogin: string, avatarUrl: string | null): Promise<number> {
  return withTx(async (client) => {
    const existing = await client.query<{ id: number }>(
      `SELECT id FROM users WHERE github_id = $1`,
      [githubId],
    )
    if (existing.rows.length > 0) {
      await client.query(
        `UPDATE users SET github_login = $1, avatar_url = $2, updated_at = now() WHERE github_id = $3`,
        [githubLogin, avatarUrl, githubId],
      )
      return existing.rows[0].id
    }
    const inserted = await client.query<{ id: number }>(
      `INSERT INTO users (github_id, github_login, avatar_url) VALUES ($1, $2, $3) RETURNING id`,
      [githubId, githubLogin, avatarUrl],
    )
    return inserted.rows[0].id
  })
}
