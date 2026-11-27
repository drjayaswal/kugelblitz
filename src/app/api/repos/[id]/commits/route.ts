import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { getRepository } from "@/lib/repositories"
import { saveSnapshot } from "@/lib/snapshots"
import { getGithubToken } from "@/lib/github-token"

type Params = { params: Promise<{ id: string }> }

export async function GET(req: Request, { params }: Params) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params
  const repo = await getRepository(session.id, Number(id))
  if (!repo) return NextResponse.json({ error: "Not found" }, { status: 404 })

  const { searchParams } = new URL(req.url)
  const branch = searchParams.get("branch") ?? repo.defaultBranch ?? ""
  const per_page = Math.min(Number(searchParams.get("per_page") ?? 30), 100)

  const token = await getGithubToken(session.id)
  const headers: Record<string, string> = { Accept: "application/vnd.github+json" }
  if (token) headers.Authorization = `Bearer ${token}`

  const qs = new URLSearchParams({ per_page: String(per_page) })
  if (branch) qs.set("sha", branch)

  const res = await fetch(
    `https://api.github.com/repos/${repo.fullName}/commits?${qs}`,
    { headers },
  )
  if (!res.ok) {
    if (res.status === 409) {
      const error = await res.json().catch(() => null)
      if (typeof error?.message === "string" && /git repository is empty/i.test(error.message)) {
        await saveSnapshot(repo.id, `commits:${branch}`, [])
        return NextResponse.json([])
      }
    }
    return NextResponse.json({ error: "GitHub API error" }, { status: res.status })
  }

  const data = await res.json()
  await saveSnapshot(repo.id, `commits:${branch}`, data)
  return NextResponse.json(data)
}
