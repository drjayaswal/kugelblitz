import { NextResponse } from "next/server"
import { and, desc, eq, sql } from "drizzle-orm"
import { getSession } from "@/lib/auth"
import { getRepository } from "@/lib/repositories"
import { db } from "@/lib/db"
import { repositoryRecords } from "@/db/schema"

type Context = { params: Promise<{ id: string }> }

const VALID_TODO_STATUS = ["todo", "in_progress", "done", "future"] as const
const VALID_PRIORITY = ["low", "medium", "high", "urgent"] as const

async function authorized(context: Context) {
  const user = await getSession()
  if (!user) return null
  const { id } = await context.params
  return getRepository(user.id, Number(id))
}

const recordColumns = {
  id: repositoryRecords.id,
  kind: repositoryRecords.kind,
  sourceKey: repositoryRecords.sourceKey,
  payload: repositoryRecords.payload,
  createdAt: repositoryRecords.createdAt,
  updatedAt: repositoryRecords.updatedAt,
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
  const rawTitle =
    typeof body?.title === "string"
      ? body.title
      : typeof body?.text === "string"
        ? body.text
        : ""
  if (!rawTitle.trim() || rawTitle.length > 10000) {
    return NextResponse.json({ error: "A todo title is required" }, { status: 400 })
  }

  const status = VALID_TODO_STATUS.includes(body?.status) ? body.status : "todo"
  const priority = VALID_PRIORITY.includes(body?.priority) ? body.priority : "medium"
  const description =
    typeof body?.description === "string" ? body.description.trim().slice(0, 20000) : ""
  const tags = Array.isArray(body?.tags)
    ? body.tags
        .filter((t: unknown): t is string => typeof t === "string" && t.trim().length > 0)
        .map((t: string) => t.trim().slice(0, 32))
        .slice(0, 8)
    : []

  const linkedCommit =
    body?.linkedCommit && typeof body.linkedCommit === "object" && typeof body.linkedCommit.sha === "string"
      ? {
          sha: String(body.linkedCommit.sha).slice(0, 40),
          subject:
            typeof body.linkedCommit.subject === "string"
              ? body.linkedCommit.subject.slice(0, 200)
              : undefined,
          branch:
            typeof body.linkedCommit.branch === "string"
              ? body.linkedCommit.branch.slice(0, 120)
              : undefined,
        }
      : undefined

  const now = new Date().toISOString()

  const [row] = await db
    .insert(repositoryRecords)
    .values({
      repositoryId: repo.id,
      kind: "todo",
      payload: {
        title: rawTitle.trim(),
        text: rawTitle.trim(),
        description,
        status,
        priority,
        tags,
        ...(linkedCommit ? { linkedCommit } : {}),
        createdAt: now,
        updatedAt: now,
        ...(status === "done" ? { doneAt: now } : {}),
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

  if (!/^\d+$/.test(String(body?.id))) {
    return NextResponse.json({ error: "Invalid todo id" }, { status: 400 })
  }

  const recordId = Number(body.id)
  const updatedRow = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ payload: repositoryRecords.payload })
      .from(repositoryRecords)
      .where(
        and(
          eq(repositoryRecords.id, recordId),
          eq(repositoryRecords.repositoryId, repo.id),
          eq(repositoryRecords.kind, "todo"),
        ),
      )
      .for("update")
    if (!existing) return null

    const nextPayload: Record<string, unknown> = { ...existing.payload }
    const now = new Date().toISOString()

    if (typeof body.title === "string") {
      if (!body.title.trim() || body.title.length > 10000) {
        throw new Error("INVALID_TITLE")
      }
      nextPayload.title = body.title.trim()
      nextPayload.text = body.title.trim()
    } else if (typeof body.text === "string") {
      if (!body.text.trim() || body.text.length > 10000) {
        throw new Error("INVALID_TITLE")
      }
      nextPayload.title = body.text.trim()
      nextPayload.text = body.text.trim()
    }

    if (typeof body.description === "string") {
      nextPayload.description = body.description.trim().slice(0, 20000)
    }

    if (body.status !== undefined) {
      if (!VALID_TODO_STATUS.includes(body.status)) {
        throw new Error("INVALID_STATUS")
      }
      nextPayload.status = body.status
      nextPayload.doneAt = body.status === "done" ? now : null
    }

    if (body.priority !== undefined) {
      if (!VALID_PRIORITY.includes(body.priority)) {
        throw new Error("INVALID_PRIORITY")
      }
      nextPayload.priority = body.priority
    }

    if (Array.isArray(body.tags)) {
      nextPayload.tags = body.tags
        .filter((t: unknown): t is string => typeof t === "string" && t.trim().length > 0)
        .map((t: string) => t.trim().slice(0, 32))
        .slice(0, 8)
    }

    nextPayload.updatedAt = now

    const [saved] = await tx
      .update(repositoryRecords)
      .set({ payload: nextPayload, updatedAt: sql`now()` })
      .where(and(eq(repositoryRecords.id, recordId), eq(repositoryRecords.repositoryId, repo.id)))
      .returning(recordColumns)

    return saved ?? null
  }).catch((err: Error) => {
    if (err.message === "INVALID_TITLE") return "INVALID_TITLE" as const
    if (err.message === "INVALID_STATUS") return "INVALID_STATUS" as const
    if (err.message === "INVALID_PRIORITY") return "INVALID_PRIORITY" as const
    throw err
  })

  if (updatedRow === "INVALID_TITLE" || updatedRow === "INVALID_STATUS" || updatedRow === "INVALID_PRIORITY") {
    return NextResponse.json({ error: "Invalid todo payload" }, { status: 400 })
  }
  return updatedRow
    ? NextResponse.json(updatedRow)
    : NextResponse.json({ error: "Not found" }, { status: 404 })
}

export async function DELETE(request: Request, context: Context) {
  const repo = await authorized(context)
  if (!repo) return NextResponse.json({ error: "Not found" }, { status: 404 })

  const { searchParams } = new URL(request.url)
  const idParam = searchParams.get("id")
  if (!idParam || !/^\d+$/.test(idParam)) {
    return NextResponse.json({ error: "Invalid record id" }, { status: 400 })
  }

  const deleted = await db
    .delete(repositoryRecords)
    .where(
      and(
        eq(repositoryRecords.id, Number(idParam)),
        eq(repositoryRecords.repositoryId, repo.id),
      ),
    )
    .returning({ id: repositoryRecords.id })

  return deleted.length
    ? NextResponse.json({ ok: true, id: deleted[0].id })
    : NextResponse.json({ error: "Not found" }, { status: 404 })
}
