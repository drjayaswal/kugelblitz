import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { getRepository } from "@/lib/repositories"
import { getLatestSnapshot, saveSnapshot } from "@/lib/snapshots"
import { getGithubToken } from "@/lib/github-token"
import { fetchGithubApi, githubErrorPayload } from "@/lib/github"

type Params = { params: Promise<{ id: string }> }

export async function GET(req: Request, { params }: Params) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params
  const repo = await getRepository(session.id, Number(id))
  if (!repo) return NextResponse.json({ error: "Not found" }, { status: 404 })

  const { searchParams } = new URL(req.url)
  if (searchParams.get("cached") === "1") {
    const cached = await getLatestSnapshot(repo.id, "contributors")
    if (cached) return NextResponse.json(cached.payload)
  }

  const token = await getGithubToken(session.id)
  const res = await fetchGithubApi(
    `https://api.github.com/repos/${repo.fullName}/contributors?per_page=50`,
    token,
  )
  if (!res.ok) {
    return NextResponse.json(await githubErrorPayload(res), { status: res.status })
  }

  const data = res.status === 204 ? [] : await res.json()
  await saveSnapshot(repo.id, "contributors", data)
  return NextResponse.json(data)
}
