import { NextResponse } from "next/server"
import { and, asc, eq, sql } from "drizzle-orm"
import { repoRoute } from "@/lib/api"
import { HttpError } from "@/lib/http-error"
import { LIMITS } from "@/lib/rate-limit"
import { parseId } from "@/lib/request-guards"
import { db } from "@/lib/db"
import { repositoryEvidence } from "@/db/schema"

export const GET = repoRoute(LIMITS.read, async ({ request, repo }) => {
  const file = new URL(request.url).searchParams.get("file")
  if (file === null) {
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
  const evidenceId = parseId(file)
  if (!evidenceId) throw new HttpError(400, "Invalid evidence id")
  const files = await db
    .select({ name: repositoryEvidence.name, content: repositoryEvidence.content })
    .from(repositoryEvidence)
    .where(and(eq(repositoryEvidence.repositoryId, repo.id), eq(repositoryEvidence.id, evidenceId)))
  if (!files.length) throw new HttpError(404, "Not found")
  return new NextResponse(new Uint8Array(files[0].content), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="evidence"; filename*=UTF-8''${encodeURIComponent(files[0].name)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  })
})
