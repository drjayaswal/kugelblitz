import { db } from "./db"
import { repositorySnapshots } from "@/db/schema"

export async function saveSnapshot(repositoryId: number, kind: string, payload: unknown) {
  await db.insert(repositorySnapshots).values({
    repositoryId,
    kind,
    payload,
  })
}
