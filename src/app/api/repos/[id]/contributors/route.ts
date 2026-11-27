import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { getRepository } from "@/lib/repositories"
import { saveSnapshot } from "@/lib/snapshots"
import { getGithubToken } from "@/lib/github-token"

type Params = { params: Promise<{ id: string }> }

export async function GET(_req: Request, { params }: Params) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params
  const repo = await getRepository(session.id, Number(id))
  if (!repo) return NextResponse.json({ error: "Not found" }, { status: 404 })

  const token = await getGithubToken(session.id)
  const headers: Record<string, string> = { Accept: "application/vnd.github+json" }
  if (token) headers.Authorization = `Bearer ${token}`

  const res = await fetch(
    `https://api.github.com/repos/${repo.fullName}/contributors?per_page=50`,
    { headers },
  )
  if (!res.ok) return NextResponse.json({ error: "GitHub API error" }, { status: res.status })

  const data = res.status === 204 ? [] : await res.json()
  await saveSnapshot(repo.id, "contributors", data)
  return NextResponse.json(data)
}
