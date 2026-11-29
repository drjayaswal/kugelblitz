import { NextResponse } from "next/server"
import { and, asc, eq, sql } from "drizzle-orm"
import { getSession } from "@/lib/auth"
import { getRepository } from "@/lib/repositories"
import { db } from "@/lib/db"
import { repositoryEvidence } from "@/db/schema"

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSession()
  if (!user) return new NextResponse(null, { status: 401 })
  const repo = await getRepository(user.id, Number((await params).id))
  if (!repo) return new NextResponse(null, { status: 404 })
  const evidenceId = new URL(request.url).searchParams.get("file")
  if (!evidenceId) {
    const files = await db
      .select({
        id: repositoryEvidence.id,
        folder: repositoryEvidence.folder,
        name: repositoryEvidence.name,
        size: sql<number>`octet_length(${repositoryEvidence.content})`,
      })
      .from(repositoryEvidence)
      .where(eq(repositoryEvidence.repositoryId, repo.id))
      .orderBy(asc(repositoryEvidence.folder), asc(repositoryEvidence.name))
    return NextResponse.json(files)
  }
  if (!/^\d+$/.test(evidenceId)) return new NextResponse(null, { status: 400 })
  const files = await db
    .select({ name: repositoryEvidence.name, content: repositoryEvidence.content })
    .from(repositoryEvidence)
    .where(and(eq(repositoryEvidence.repositoryId, repo.id), eq(repositoryEvidence.id, Number(evidenceId))))
  if (!files.length) return new NextResponse(null, { status: 404 })
  return new NextResponse(new Uint8Array(files[0].content), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="evidence"; filename*=UTF-8''${encodeURIComponent(files[0].name)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  })
}
