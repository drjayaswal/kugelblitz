import { query } from "./db"

                                                                          
export async function saveSnapshot(repositoryId: number, kind: string, payload: unknown) {
  await query(
    "INSERT INTO repository_snapshots (repository_id, kind, payload) VALUES ($1, $2, $3::jsonb)",
    [repositoryId, kind, JSON.stringify(payload)],
  )
}
