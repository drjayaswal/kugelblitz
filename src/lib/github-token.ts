import { eq, sql } from "drizzle-orm"
import { db } from "./db"
import { users } from "@/db/schema"
import { decryptSecret, encryptSecret } from "./crypto"

export async function storeGithubToken(userId: number, token: string) {
  const value = encryptSecret(token)
  await db
    .update(users)
    .set({ githubAccessToken: value, updatedAt: sql`now()` })
    .where(eq(users.id, userId))
}

export async function getGithubToken(userId: number): Promise<string | null> {
  const rows = await db
    .select({ githubAccessToken: users.githubAccessToken })
    .from(users)
    .where(eq(users.id, userId))
  const value = rows[0]?.githubAccessToken
  if (!value) return null
  try {
    return decryptSecret(value)
  } catch {
    throw new Error("Stored GitHub token is not encrypted; reconnect your account")
  }
}
