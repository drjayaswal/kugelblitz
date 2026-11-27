import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { getRepository } from "@/lib/repositories"
import { query } from "@/lib/db"

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSession()
  if (!user) return new NextResponse(null, { status: 401 })
  const repo = await getRepository(user.id, Number((await params).id))
  if (!repo) return new NextResponse(null, { status: 404 })
  const evidenceId = new URL(request.url).searchParams.get("file")
  if (!evidenceId) {
    const files = await query("SELECT id, folder, name, octet_length(content) AS size FROM repository_evidence WHERE repository_id = $1 ORDER BY folder, name", [repo.id])
    return NextResponse.json(files)
  }
  if (!/^\d+$/.test(evidenceId)) return new NextResponse(null, { status: 400 })
  const files = await query<{ name: string; content: Buffer }>("SELECT name, content FROM repository_evidence WHERE repository_id = $1 AND id = $2", [repo.id, evidenceId])
  if (!files.length) return new NextResponse(null, { status: 404 })
  return new NextResponse(new Uint8Array(files[0].content), { headers: { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="evidence"; filename*=UTF-8''${encodeURIComponent(files[0].name)}`, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" } })
}
