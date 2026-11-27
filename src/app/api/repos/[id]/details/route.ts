import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { getRepository } from "@/lib/repositories"
import { saveSnapshot } from "@/lib/snapshots"
import { getGithubToken } from "@/lib/github-token"

async function githubFetch(path: string, token: string | null) {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
  }
  if (token) headers.Authorization = `Bearer ${token}`
  return fetch(`https://api.github.com${path}`, { headers })
}

type Params = { params: Promise<{ id: string }> }

export async function GET(_req: Request, { params }: Params) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params
  const repo = await getRepository(session.id, Number(id))
  if (!repo) return NextResponse.json({ error: "Not found" }, { status: 404 })

  const token = await getGithubToken(session.id)
  const res = await githubFetch(`/repos/${repo.fullName}`, token)
  if (!res.ok) return NextResponse.json({ error: "GitHub API error" }, { status: res.status })

  const data = await res.json()
  await saveSnapshot(repo.id, "details", data)
  return NextResponse.json(data)
}
