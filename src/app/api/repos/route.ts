import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { connectRepository, getUserRepositories, disconnectRepository } from "@/lib/repositories"
import { getGithubToken } from "@/lib/github-token"
import { getRepoDetails } from "@/lib/github"

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const repos = await getUserRepositories(session.id)
    return NextResponse.json(repos)
  } catch {
    return NextResponse.json({ error: "Failed to fetch repositories" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const body = await request.json().catch(() => null)
  if (!body?.githubId || !body?.fullName) {
    return NextResponse.json({ error: "githubId and fullName are required" }, { status: 400 })
  }

  try {
    const token = await getGithubToken(session.id)
    if (!token) return NextResponse.json({ error: "Grant repository access first" }, { status: 403 })
    const authorized = await getRepoDetails(token, String(body.fullName))
    if (!authorized || String(authorized.id) !== String(body.githubId)) {
      return NextResponse.json({ error: "Repository is not accessible" }, { status: 403 })
    }
    const repo = await connectRepository(
      session.id,
      authorized.id,
      authorized.full_name,
      authorized.default_branch,
    )
    return NextResponse.json(repo, { status: 201 })
  } catch {
    return NextResponse.json({ error: "Failed to connect repository" }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const repoId = Number(searchParams.get("id"))
  if (!repoId) return NextResponse.json({ error: "id is required" }, { status: 400 })

  try {
    await disconnectRepository(session.id, repoId)
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: "Failed to disconnect repository" }, { status: 500 })
  }
}
