import { NextResponse } from "next/server"
import { and, desc, eq, sql } from "drizzle-orm"
import { getSession } from "@/lib/auth"
import { getRepository } from "@/lib/repositories"
import { db } from "@/lib/db"
import { repositoryRecords } from "@/db/schema"

type Context = { params: Promise<{ id: string }> }

async function authorized(context: Context) {
  const user = await getSession()
  if (!user) return null
  const { id } = await context.params
  return getRepository(user.id, Number(id))
}

const recordColumns = {
  id: repositoryRecords.id,
  kind: repositoryRecords.kind,
  payload: repositoryRecords.payload,
}

export async function GET(_request: Request, context: Context) {
  const repo = await authorized(context)
  if (!repo) return NextResponse.json({ error: "Not found" }, { status: 404 })
  const rows = await db
    .select(recordColumns)
    .from(repositoryRecords)
    .where(eq(repositoryRecords.repositoryId, repo.id))
    .orderBy(desc(repositoryRecords.createdAt), desc(repositoryRecords.id))
  return NextResponse.json(rows)
}

export async function POST(request: Request, context: Context) {
  const repo = await authorized(context)
  if (!repo) return NextResponse.json({ error: "Not found" }, { status: 404 })
  const body = await request.json().catch(() => null)
  if (typeof body?.text !== "string" || !body.text.trim() || body.text.length > 10000) {
    return NextResponse.json({ error: "A todo is required" }, { status: 400 })
  }
  const [row] = await db
    .insert(repositoryRecords)
    .values({
      repositoryId: repo.id,
      kind: "todo",
      payload: {
        text: body.text.trim(),
        status: "todo",
        createdAt: new Date().toISOString(),
      },
    })
    .returning(recordColumns)
  return NextResponse.json(row, { status: 201 })
}

export async function PATCH(request: Request, context: Context) {
  const repo = await authorized(context)
  if (!repo) return NextResponse.json({ error: "Not found" }, { status: 404 })
  const body = await request.json().catch(() => null)
  if (body?.kind === "finding") {
    if (
      !/^\d+$/.test(String(body.id)) ||
      typeof body.findingId !== "string" ||
      !["open", "resolved", "future"].includes(body.status)
    ) {
      return NextResponse.json({ error: "Invalid finding" }, { status: 400 })
    }
    const recordId = Number(body.id)
    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .select({ payload: repositoryRecords.payload })
        .from(repositoryRecords)
        .where(
          and(
            eq(repositoryRecords.id, recordId),
            eq(repositoryRecords.repositoryId, repo.id),
            eq(repositoryRecords.kind, "review"),
          ),
        )
        .for("update")
      const record = row?.payload as { findings?: Array<Record<string, unknown>> } | undefined
      const finding = record?.findings?.find((item) => String(item.id) === body.findingId)
      if (!finding || !record) return false
      finding.status = body.status === "resolved" ? "resolved" : "open"
      finding.future = body.status === "future"
      finding.resolvedAt = body.status === "resolved" ? new Date().toISOString() : null
      await tx
        .update(repositoryRecords)
        .set({ payload: record, updatedAt: sql`now()` })
        .where(and(eq(repositoryRecords.id, recordId), eq(repositoryRecords.repositoryId, repo.id)))
      return true
    })
    return updated ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Not found" }, { status: 404 })
  }
  if (!/^\d+$/.test(String(body?.id)) || !["todo", "done"].includes(body?.status)) {
    return NextResponse.json({ error: "Invalid todo" }, { status: 400 })
  }
  const rows = await db
    .update(repositoryRecords)
    .set({
      payload: sql`jsonb_set(${repositoryRecords.payload}, '{status}', to_jsonb(${body.status}::text))`,
      updatedAt: sql`now()`,
    })
    .where(
      and(
        eq(repositoryRecords.id, Number(body.id)),
        eq(repositoryRecords.repositoryId, repo.id),
        eq(repositoryRecords.kind, "todo"),
      ),
    )
    .returning(recordColumns)
  return rows.length ? NextResponse.json(rows[0]) : NextResponse.json({ error: "Not found" }, { status: 404 })
}
