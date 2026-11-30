import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { getRepository } from "@/lib/repositories"
import { getLatestSnapshot, saveSnapshot } from "@/lib/snapshots"
import { getGithubToken } from "@/lib/github-token"
import { fetchGithubApi, githubErrorPayload } from "@/lib/github"

type Params = { params: Promise<{ id: string }> }

function parseHasNext(linkHeader: string | null, itemCount: number, perPage: number): boolean {
  if (linkHeader) {
    return /<[^>]+>;\s*rel="next"/.test(linkHeader)
  }
  return itemCount >= perPage
}

export async function GET(req: Request, { params }: Params) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params
  const repo = await getRepository(session.id, Number(id))
  if (!repo) return NextResponse.json({ error: "Not found" }, { status: 404 })

  const { searchParams } = new URL(req.url)
  const branch = searchParams.get("branch") ?? repo.defaultBranch ?? ""
  const page = Math.max(1, Number(searchParams.get("page") ?? 1) || 1)
  const per_page = Math.min(Math.max(1, Number(searchParams.get("per_page") ?? 100) || 100), 100)
  const cachedOnly = searchParams.get("cached") === "1"

  const snapshotKey = `commits:${branch}:p${page}`
  if (cachedOnly) {
    const cached = await getLatestSnapshot<{ commits: unknown[]; hasMore: boolean; nextPage: number | null } | unknown[]>(
      repo.id,
      snapshotKey,
    )
    if (cached) {
      if (Array.isArray(cached.payload)) {
        return NextResponse.json({
          commits: cached.payload,
          hasMore: cached.payload.length >= per_page,
          nextPage: cached.payload.length >= per_page ? page + 1 : null,
          cached: true,
        })
      }
      return NextResponse.json({ ...cached.payload, cached: true })
    }
  }

  const token = await getGithubToken(session.id)
  const qs = new URLSearchParams({
    per_page: String(per_page),
    page: String(page),
  })
  if (branch) qs.set("sha", branch)

  const res = await fetchGithubApi(
    `https://api.github.com/repos/${repo.fullName}/commits?${qs}`,
    token,
  )
  if (!res.ok) {
    if (res.status === 409) {
      const error = await res.json().catch(() => null)
      if (typeof error?.message === "string" && /git repository is empty/i.test(error.message)) {
        const empty = { commits: [], hasMore: false, nextPage: null }
        await saveSnapshot(repo.id, snapshotKey, empty)
        return NextResponse.json(empty)
      }
    }
    return NextResponse.json(await githubErrorPayload(res), { status: res.status })
  }

  const commits = (await res.json()) as unknown[]
  const hasMore = parseHasNext(res.headers.get("link"), commits.length, per_page)
  const payload = {
    commits,
    hasMore,
    nextPage: hasMore ? page + 1 : null,
  }
  await saveSnapshot(repo.id, snapshotKey, payload)
  return NextResponse.json(payload)
}
