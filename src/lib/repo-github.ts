import { NextResponse } from "next/server"
import { fetchGithubApi, githubErrorPayload } from "./github"
import { getGithubToken } from "./github-token"
import { HttpError } from "./http-error"
import type { Repository } from "./repositories"
import { deleteSnapshots, getSnapshot, saveSnapshot } from "./snapshots"

const repoUrl = (repo: Repository) => `https://api.github.com/repos/${repo.fullName}`

/** Confirms with GitHub that the user can still read this repository. */
async function hasGithubAccess(repo: Repository, token: string | null): Promise<boolean> {
  const res = await fetchGithubApi(repoUrl(repo), token)
  await res.body?.cancel()
  if (res.status === 404) await deleteSnapshots(repo.id)
  return res.ok
}

/** Reads a path below the repository on GitHub, or throws a safe error. */
export async function readRepoFromGithub(
  repo: Repository,
  path: string,
  token?: string | null,
): Promise<Response> {
  const auth = token === undefined ? await getGithubToken(repo.userId) : token
  const res = await fetchGithubApi(`${repoUrl(repo)}${path}`, auth)
  if (res.ok) return res
  // A missing branch is also a 404, so ask about the repository itself before deleting.
  if (res.status === 404) await hasGithubAccess(repo, auth)
  const { error, code } = await githubErrorPayload(res)
  throw new HttpError(res.status, error, code)
}

/** Serves GitHub data, or a saved copy with `?cached=1` once access is confirmed. */
export async function serveRepoData(
  request: Request,
  repo: Repository,
  kind: string,
  path: string,
  transform?: (res: Response) => Promise<unknown>,
): Promise<Response> {
  const token = await getGithubToken(repo.userId)
  if (new URL(request.url).searchParams.get("cached") === "1") {
    if (!(await hasGithubAccess(repo, token))) throw new HttpError(404, "Not found")
    const saved = await getSnapshot(repo.id, kind)
    if (saved !== null) return NextResponse.json(saved)
  }
  const res = await readRepoFromGithub(repo, path, token)
  const data = transform ? await transform(res) : res.status === 204 ? [] : await res.json()
  await saveSnapshot(repo.id, kind, data)
  return NextResponse.json(data)
}
