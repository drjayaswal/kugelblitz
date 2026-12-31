import { and, asc, eq, ne, sql } from "drizzle-orm"
import { skills } from "@/db/schema"
import { db } from "./db"
import { HttpError } from "./http-error"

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

const MAX_SKILLS_PER_USER = 200

const duplicateName = (name: string) => new HttpError(400, `A skill named "${name}" already exists`)

export async function createSkill(userId: number, name: string, content: string): Promise<Skill> {
  if ((await db.$count(skills, eq(skills.userId, userId))) >= MAX_SKILLS_PER_USER) {
    throw new HttpError(400, `You can save up to ${MAX_SKILLS_PER_USER} skills`)
  }
  const [inserted] = await db
    .insert(skills)
    .values({ userId, name, content })
    .onConflictDoNothing({ target: [skills.userId, skills.name] })
    .returning(skillColumns)
  if (!inserted) throw duplicateName(name)
  return inserted
}

export async function updateSkill(
  userId: number,
  skillId: number,
  name: string,
  content: string,
): Promise<Skill> {
  const [conflict] = await db
    .select({ id: skills.id })
    .from(skills)
    .where(and(eq(skills.userId, userId), eq(skills.name, name), ne(skills.id, skillId)))
  if (conflict) throw duplicateName(name)

  const [updated] = await db
    .update(skills)
    .set({ name, content, updatedAt: sql`now()` })
    .where(and(eq(skills.id, skillId), eq(skills.userId, userId)))
    .returning(skillColumns)
  if (!updated) throw new HttpError(404, "Skill not found")
  return updated
}

export async function deleteSkill(userId: number, skillId: number): Promise<void> {
  await db.delete(skills).where(and(eq(skills.id, skillId), eq(skills.userId, userId)))
}
