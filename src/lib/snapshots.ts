import { and, desc, eq } from "drizzle-orm"
import { db } from "./db"
import { repositorySnapshots } from "@/db/schema"

export async function saveSnapshot(repositoryId: number, kind: string, payload: unknown) {
  await db.insert(repositorySnapshots).values({
    repositoryId,
    kind,
    payload,
  })
}

export async function getLatestSnapshot<T = unknown>(
  repositoryId: number,
  kind: string,
): Promise<{ payload: T; capturedAt: string } | null> {
  const rows = await db
    .select({
      payload: repositorySnapshots.payload,
      capturedAt: repositorySnapshots.capturedAt,
    })
    .from(repositorySnapshots)
    .where(and(eq(repositorySnapshots.repositoryId, repositoryId), eq(repositorySnapshots.kind, kind)))
    .orderBy(desc(repositorySnapshots.capturedAt), desc(repositorySnapshots.id))
    .limit(1)

  if (!rows[0]) return null
  return {
    payload: rows[0].payload as T,
    capturedAt: rows[0].capturedAt,
  }
}
