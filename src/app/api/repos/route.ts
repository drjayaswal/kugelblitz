import { NextResponse } from "next/server"
import { userRoute } from "@/lib/api"
import { getRepoDetails } from "@/lib/github"
import { getGithubToken } from "@/lib/github-token"
import { HttpError } from "@/lib/http-error"
import { LIMITS } from "@/lib/rate-limit"
import { connectRepository, disconnectRepository, getUserRepositories } from "@/lib/repositories"
import { parseId, readJsonObject } from "@/lib/request-guards"

const REPOSITORY_NAME = /^[A-Za-z0-9_-]{1,100}\/(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/

export const GET = userRoute(LIMITS.read, async ({ user }) =>
  NextResponse.json(await getUserRepositories(user.id)),
)

export const POST = userRoute([LIMITS.write, LIMITS.github], async ({ request, user }) => {
  const body = await readJsonObject(request)
  const githubId = parseId(body.githubId)
  if (!githubId || typeof body.fullName !== "string" || !REPOSITORY_NAME.test(body.fullName)) {
    throw new HttpError(400, "A valid githubId and owner/repository name are required")
  }

  const token = await getGithubToken(user.id)
  if (!token) throw new HttpError(403, "Grant repository access first")
  const authorized = await getRepoDetails(token, body.fullName)
  if (!authorized || authorized.id !== githubId) {
    throw new HttpError(403, "Repository is not accessible")
  }
  const repo = await connectRepository(
    user.id,
    authorized.id,
    authorized.full_name,
    authorized.default_branch,
  )
  return NextResponse.json(repo, { status: 201 })
})

export const DELETE = userRoute(LIMITS.write, async ({ request, user }) => {
  const id = parseId(new URL(request.url).searchParams.get("id"))
  if (!id) throw new HttpError(400, "id is required")
  await disconnectRepository(user.id, id)
  return NextResponse.json({ ok: true })
})
