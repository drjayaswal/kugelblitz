import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { getRepository } from "@/lib/repositories"
import { query, withTx } from "@/lib/db"

type Context = { params: Promise<{ id: string }> }

async function authorized(context: Context) {
  const user = await getSession()
  if (!user) return null
  const { id } = await context.params
  return getRepository(user.id, Number(id))
}

export async function GET(_request: Request, context: Context) {
  const repo = await authorized(context)
  if (!repo) return NextResponse.json({ error: "Not found" }, { status: 404 })
  const rows = await query("SELECT id, kind, payload FROM repository_records WHERE repository_id = $1 ORDER BY created_at DESC, id DESC", [repo.id])
  return NextResponse.json(rows)
}

export async function POST(request: Request, context: Context) {
  const repo = await authorized(context)
  if (!repo) return NextResponse.json({ error: "Not found" }, { status: 404 })
  const body = await request.json().catch(() => null)
  if (typeof body?.text !== "string" || !body.text.trim() || body.text.length > 10000) return NextResponse.json({ error: "A todo is required" }, { status: 400 })
  const rows = await query("INSERT INTO repository_records (repository_id, kind, payload) VALUES ($1, 'todo', $2::jsonb) RETURNING id, kind, payload", [repo.id, JSON.stringify({ text: body.text.trim(), status: "todo", createdAt: new Date().toISOString() })])
  return NextResponse.json(rows[0], { status: 201 })
}

export async function PATCH(request: Request, context: Context) {
  const repo = await authorized(context)
  if (!repo) return NextResponse.json({ error: "Not found" }, { status: 404 })
  const body = await request.json().catch(() => null)
  if (body?.kind === "finding") {
    if (!/^\d+$/.test(String(body.id)) || typeof body.findingId !== "string" || !["open", "resolved", "future"].includes(body.status)) return NextResponse.json({ error: "Invalid finding" }, { status: 400 })
    const updated = await withTx(async (client) => {
      const result = await client.query<{ payload: { findings?: Array<Record<string, unknown>> } }>("SELECT payload FROM repository_records WHERE id = $1 AND repository_id = $2 AND kind = 'review' FOR UPDATE", [body.id, repo.id])
      const record = result.rows[0]?.payload
      const finding = record?.findings?.find((item) => String(item.id) === body.findingId)
      if (!finding) return false
      finding.status = body.status === "resolved" ? "resolved" : "open"
      finding.future = body.status === "future"
      finding.resolvedAt = body.status === "resolved" ? new Date().toISOString() : null
      await client.query("UPDATE repository_records SET payload = $1::jsonb, updated_at = now() WHERE id = $2 AND repository_id = $3", [JSON.stringify(record), body.id, repo.id])
      return true
    })
    return updated ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Not found" }, { status: 404 })
  }
  if (!/^\d+$/.test(String(body?.id)) || !["todo", "done"].includes(body?.status)) return NextResponse.json({ error: "Invalid todo" }, { status: 400 })
  const rows = await query("UPDATE repository_records SET payload = jsonb_set(payload, '{status}', to_jsonb($1::text)), updated_at = now() WHERE id = $2 AND repository_id = $3 AND kind = 'todo' RETURNING id, kind, payload", [body.status, body.id, repo.id])
  return rows.length ? NextResponse.json(rows[0]) : NextResponse.json({ error: "Not found" }, { status: 404 })
}
