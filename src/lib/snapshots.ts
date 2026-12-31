import { and, eq, sql } from "drizzle-orm"
import { db } from "./db"
import { repositorySnapshots } from "@/db/schema"

const MAX_SNAPSHOTS_PER_REPOSITORY = 200

/** Saves the latest copy of one kind of GitHub data, replacing the previous copy. */
export async function saveSnapshot(repositoryId: number, kind: string, payload: unknown) {
  await db
    .insert(repositorySnapshots)
    .values({ repositoryId, kind, payload })
    .onConflictDoUpdate({
      target: [repositorySnapshots.repositoryId, repositorySnapshots.kind],
      set: { payload: sql`excluded.payload`, capturedAt: sql`now()` },
    })

  // Each branch and page has its own kind, so cap how many one repository can hold.
  await db.execute(sql`
    DELETE FROM repository_snapshots
    WHERE id IN (
      SELECT id FROM repository_snapshots
      WHERE repository_id = ${repositoryId}
      ORDER BY captured_at DESC, id DESC
      OFFSET ${MAX_SNAPSHOTS_PER_REPOSITORY}
    )`)
}

export async function getSnapshot<T = unknown>(
  repositoryId: number,
  kind: string,
): Promise<T | null> {
  const rows = await db
    .select({ payload: repositorySnapshots.payload })
    .from(repositorySnapshots)
    .where(and(eq(repositorySnapshots.repositoryId, repositoryId), eq(repositorySnapshots.kind, kind)))
  return (rows[0]?.payload as T | undefined) ?? null
}

export async function deleteSnapshots(repositoryId: number): Promise<void> {
  await db.delete(repositorySnapshots).where(eq(repositorySnapshots.repositoryId, repositoryId))
}
