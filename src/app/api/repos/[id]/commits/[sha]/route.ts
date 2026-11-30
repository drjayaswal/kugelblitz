import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { getRepository } from "@/lib/repositories"
import { getGithubToken } from "@/lib/github-token"
import { fetchGithubApi, githubErrorPayload } from "@/lib/github"

type Params = { params: Promise<{ id: string; sha: string }> }

export async function GET(_req: Request, { params }: Params) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id, sha } = await params
  if (!/^[0-9a-f]{7,40}$/i.test(sha)) {
    return NextResponse.json({ error: "Invalid commit SHA" }, { status: 400 })
  }

  const repo = await getRepository(session.id, Number(id))
  if (!repo) return NextResponse.json({ error: "Not found" }, { status: 404 })

  const token = await getGithubToken(session.id)
  const res = await fetchGithubApi(
    `https://api.github.com/repos/${repo.fullName}/commits/${sha}`,
    token,
  )
  if (!res.ok) {
    return NextResponse.json(await githubErrorPayload(res), { status: res.status })
  }

  const data = await res.json()
  return NextResponse.json(data)
}
