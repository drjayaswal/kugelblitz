import { and, asc, eq, ne, sql } from "drizzle-orm"
import { db } from "./db"
import { skills } from "@/db/schema"

export interface Skill {
  id: number
  userId: number
  name: string
  content: string
  createdAt: string
  updatedAt: string
}

const skillColumns = {
  id: skills.id,
  userId: skills.userId,
  name: skills.name,
  content: skills.content,
  createdAt: skills.createdAt,
  updatedAt: skills.updatedAt,
}

export async function getUserSkills(userId: number): Promise<Skill[]> {
  return db
    .select(skillColumns)
    .from(skills)
    .where(eq(skills.userId, userId))
    .orderBy(asc(skills.name))
}

export async function getSkill(userId: number, skillId: number): Promise<Skill | null> {
  const rows = await db
    .select(skillColumns)
    .from(skills)
    .where(and(eq(skills.id, skillId), eq(skills.userId, userId)))
  return rows[0] ?? null
}

export async function createSkill(userId: number, name: string, content: string): Promise<Skill> {
  return db.transaction(async (tx) => {
    const existing = await tx
      .select({ id: skills.id })
      .from(skills)
      .where(and(eq(skills.userId, userId), eq(skills.name, name)))

    if (existing.length > 0) {
      throw new Error(`A skill named "${name}" already exists`)
    }

    const [inserted] = await tx
      .insert(skills)
      .values({ userId, name, content })
      .returning(skillColumns)
    return inserted
  })
}

export async function updateSkill(
  userId: number,
  skillId: number,
  name: string,
  content: string,
): Promise<Skill> {
  return db.transaction(async (tx) => {
    const conflict = await tx
      .select({ id: skills.id })
      .from(skills)
      .where(and(eq(skills.userId, userId), eq(skills.name, name), ne(skills.id, skillId)))

    if (conflict.length > 0) {
      throw new Error(`A skill named "${name}" already exists`)
    }

    const updated = await tx
      .update(skills)
      .set({ name, content, updatedAt: sql`now()` })
      .where(and(eq(skills.id, skillId), eq(skills.userId, userId)))
      .returning(skillColumns)

    if (updated.length === 0) throw new Error("Skill not found")
    return updated[0]
  })
}

export async function deleteSkill(userId: number, skillId: number): Promise<void> {
  await db.delete(skills).where(and(eq(skills.id, skillId), eq(skills.userId, userId)))
}
