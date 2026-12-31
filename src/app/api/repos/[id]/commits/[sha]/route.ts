import { NextResponse } from "next/server"
import { repoRoute } from "@/lib/api"
import { HttpError } from "@/lib/http-error"
import { LIMITS } from "@/lib/rate-limit"
import { readRepoFromGithub } from "@/lib/repo-github"

export const GET = repoRoute<{ id: string; sha: string }>(LIMITS.github, async ({ repo, params }) => {
  if (!/^[0-9a-f]{7,40}$/i.test(params.sha)) throw new HttpError(400, "Invalid commit SHA")
  const res = await readRepoFromGithub(repo, `/commits/${params.sha}`)
  return NextResponse.json(await res.json())
})
