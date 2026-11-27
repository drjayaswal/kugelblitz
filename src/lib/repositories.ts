import { query, withTx } from "./db"

export interface Repository {
  id: number
  userId: number
  githubId: number
  fullName: string
  defaultBranch: string | null
  connectedAt: string
}

export async function getUserRepositories(userId: number): Promise<Repository[]> {
  const rows = await query<{
    id: number
    user_id: number
    github_id: number
    full_name: string
    default_branch: string | null
    connected_at: string
  }>(
    `SELECT id, user_id, github_id, full_name, default_branch, connected_at
     FROM repositories
     WHERE user_id = $1 AND disconnected_at IS NULL
     ORDER BY connected_at DESC`,
    [userId],
  )
  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    githubId: r.github_id,
    fullName: r.full_name,
    defaultBranch: r.default_branch,
    connectedAt: r.connected_at,
  }))
}

export async function connectRepository(
  userId: number,
  githubId: number,
  fullName: string,
  defaultBranch: string | null,
): Promise<Repository> {
  return withTx(async (client) => {
    const existing = await client.query<{ id: number }>(
      `SELECT id FROM repositories WHERE user_id = $1 AND github_id = $2`,
      [userId, githubId],
    )
    if (existing.rows.length > 0) {
      const updated = await client.query<{
        id: number
        user_id: number
        github_id: number
        full_name: string
        default_branch: string | null
        connected_at: string
      }>(
        `UPDATE repositories
         SET full_name = $1, default_branch = $2, disconnected_at = NULL
         WHERE user_id = $3 AND github_id = $4
         RETURNING id, user_id, github_id, full_name, default_branch, connected_at`,
        [fullName, defaultBranch, userId, githubId],
      )
      const r = updated.rows[0]
      return {
        id: r.id,
        userId: r.user_id,
        githubId: r.github_id,
        fullName: r.full_name,
        defaultBranch: r.default_branch,
        connectedAt: r.connected_at,
      }
    }
    const inserted = await client.query<{
      id: number
      user_id: number
      github_id: number
      full_name: string
      default_branch: string | null
      connected_at: string
    }>(
      `INSERT INTO repositories (user_id, github_id, full_name, default_branch)
       VALUES ($1, $2, $3, $4)
       RETURNING id, user_id, github_id, full_name, default_branch, connected_at`,
      [userId, githubId, fullName, defaultBranch],
    )
    const r = inserted.rows[0]
    return {
      id: r.id,
      userId: r.user_id,
      githubId: r.github_id,
      fullName: r.full_name,
      defaultBranch: r.default_branch,
      connectedAt: r.connected_at,
    }
  })
}

export async function disconnectRepository(userId: number, repoId: number): Promise<void> {
  await query(
    `UPDATE repositories SET disconnected_at = now() WHERE id = $1 AND user_id = $2`,
    [repoId, userId],
  )
}

export async function getRepository(userId: number, repoId: number): Promise<Repository | null> {
  const rows = await query<{
    id: number
    user_id: number
    github_id: number
    full_name: string
    default_branch: string | null
    connected_at: string
  }>(
    `SELECT id, user_id, github_id, full_name, default_branch, connected_at
     FROM repositories
     WHERE id = $1 AND user_id = $2 AND disconnected_at IS NULL`,
    [repoId, userId],
  )
  if (rows.length === 0) return null
  const r = rows[0]
  return {
    id: r.id,
    userId: r.user_id,
    githubId: r.github_id,
    fullName: r.full_name,
    defaultBranch: r.default_branch,
    connectedAt: r.connected_at,
  }
}
