import { query, withTx } from "./db"

export interface Skill {
  id: number
  userId: number
  name: string
  content: string
  createdAt: string
  updatedAt: string
}

export async function getUserSkills(userId: number): Promise<Skill[]> {
  const rows = await query<{
    id: number
    user_id: number
    name: string
    content: string
    created_at: string
    updated_at: string
  }>(
    `SELECT id, user_id, name, content, created_at, updated_at
     FROM skills
     WHERE user_id = $1
     ORDER BY name ASC`,
    [userId],
  )
  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    name: r.name,
    content: r.content,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }))
}

export async function getSkill(userId: number, skillId: number): Promise<Skill | null> {
  const rows = await query<{
    id: number
    user_id: number
    name: string
    content: string
    created_at: string
    updated_at: string
  }>(
    `SELECT id, user_id, name, content, created_at, updated_at
     FROM skills WHERE id = $1 AND user_id = $2`,
    [skillId, userId],
  )
  if (rows.length === 0) return null
  const r = rows[0]
  return {
    id: r.id,
    userId: r.user_id,
    name: r.name,
    content: r.content,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }
}

export async function createSkill(userId: number, name: string, content: string): Promise<Skill> {
  return withTx(async (client) => {
    const existing = await client.query<{ id: number }>(
      `SELECT id FROM skills WHERE user_id = $1 AND name = $2`,
      [userId, name],
    )
    if (existing.rows.length > 0) {
      throw new Error(`A skill named "${name}" already exists`)
    }
    const inserted = await client.query<{
      id: number
      user_id: number
      name: string
      content: string
      created_at: string
      updated_at: string
    }>(
      `INSERT INTO skills (user_id, name, content) VALUES ($1, $2, $3)
       RETURNING id, user_id, name, content, created_at, updated_at`,
      [userId, name, content],
    )
    const r = inserted.rows[0]
    return {
      id: r.id,
      userId: r.user_id,
      name: r.name,
      content: r.content,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }
  })
}

export async function updateSkill(userId: number, skillId: number, name: string, content: string): Promise<Skill> {
  return withTx(async (client) => {
                                                 
    const conflict = await client.query<{ id: number }>(
      `SELECT id FROM skills WHERE user_id = $1 AND name = $2 AND id != $3`,
      [userId, name, skillId],
    )
    if (conflict.rows.length > 0) {
      throw new Error(`A skill named "${name}" already exists`)
    }
    const updated = await client.query<{
      id: number
      user_id: number
      name: string
      content: string
      created_at: string
      updated_at: string
    }>(
      `UPDATE skills SET name = $1, content = $2, updated_at = now()
       WHERE id = $3 AND user_id = $4
       RETURNING id, user_id, name, content, created_at, updated_at`,
      [name, content, skillId, userId],
    )
    if (updated.rows.length === 0) throw new Error("Skill not found")
    const r = updated.rows[0]
    return {
      id: r.id,
      userId: r.user_id,
      name: r.name,
      content: r.content,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }
  })
}

export async function deleteSkill(userId: number, skillId: number): Promise<void> {
  await query(`DELETE FROM skills WHERE id = $1 AND user_id = $2`, [skillId, userId])
}
