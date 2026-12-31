import { eq, sql } from "drizzle-orm"
import { rateLimits, repositories, skills, userAiConfigs, users } from "@/db/schema"
import type { SessionUser } from "./auth"
import { db } from "./db"
import { revokeGithubGrant } from "./github"
import { getGithubToken } from "./github-token"
import { HttpError } from "./http-error"
import { userSubject } from "./rate-limit"

/** Requires the user to type their GitHub username before an irreversible delete. */
export function assertDeleteConfirmed(user: SessionUser, confirmation: unknown): void {
  if (
    typeof confirmation !== "string" ||
    confirmation.trim().toLowerCase() !== user.githubLogin.toLowerCase()
  ) {
    throw new HttpError(400, "Type your GitHub username to confirm")
  }
}

/** Withdraws GitHub access. Returns false when the user should do it on GitHub instead. */
async function revokeGithubAccess(userId: number): Promise<boolean> {
  let token: string | null
  try {
    token = await getGithubToken(userId)
  } catch {
    return false // Stored with an old encryption key, so it cannot be read
  }
  return token ? revokeGithubGrant(token) : true
}

/** Deletes everything the user stored, but keeps the account and its sessions. */
export async function deleteUserData(userId: number): Promise<{ githubRevoked: boolean }> {
  const githubRevoked = await revokeGithubAccess(userId)
  await db.transaction(async (tx) => {
    // Snapshots, records and evidence are deleted with their repository
    await tx.delete(repositories).where(eq(repositories.userId, userId))
    await tx.delete(skills).where(eq(skills.userId, userId))
    await tx.delete(userAiConfigs).where(eq(userAiConfigs.userId, userId))
    await tx
      .update(users)
      .set({ githubAccessToken: null, updatedAt: sql`now()` })
      .where(eq(users.id, userId))
  })
  return { githubRevoked }
}

/** Deletes the account and everything that belongs to it, including all sessions. */
export async function deleteUserAccount(userId: number): Promise<{ githubRevoked: boolean }> {
  const githubRevoked = await revokeGithubAccess(userId)
  await db.transaction(async (tx) => {
    await tx.delete(users).where(eq(users.id, userId))
    await tx.delete(rateLimits).where(sql`starts_with(${rateLimits.key}, ${`${userSubject(userId)}:`})`)
  })
  return { githubRevoked }
}
