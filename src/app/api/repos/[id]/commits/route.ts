import { repoRoute } from "@/lib/api"
import { HttpError } from "@/lib/http-error"
import { LIMITS } from "@/lib/rate-limit"
import { serveRepoData } from "@/lib/repo-github"

const MAX_PAGE = 1000
const EMPTY = { commits: [], hasMore: false, nextPage: null }

function clampInt(raw: string | null, fallback: number, max: number): number {
  const value = Math.trunc(Number(raw ?? fallback)) || fallback
  return Math.min(Math.max(1, value), max)
}

export const GET = repoRoute(LIMITS.github, async ({ request, repo }) => {
  const { searchParams } = new URL(request.url)
  const branch = searchParams.get("branch") ?? repo.defaultBranch ?? ""
  if (branch.length > 255 || /[\u0000-\u001f]/.test(branch)) throw new HttpError(400, "Invalid branch")
  const page = clampInt(searchParams.get("page"), 1, MAX_PAGE)
  const perPage = clampInt(searchParams.get("per_page"), 100, 100)

  const query = new URLSearchParams({ per_page: String(perPage), page: String(page) })
  if (branch) query.set("sha", branch)

  try {
    return await serveRepoData(
      request,
      repo,
      `commits:${branch}:p${page}`,
      `/commits?${query}`,
      async (res) => {
        const commits = (await res.json()) as unknown[]
        const link = res.headers.get("link")
        const hasMore = link ? /<[^>]+>;\s*rel="next"/.test(link) : commits.length >= perPage
        return { commits, hasMore, nextPage: hasMore ? page + 1 : null }
      },
    )
  } catch (error) {
    if (error instanceof HttpError && error.status === 409 && /repository is empty/i.test(error.message)) {
      return Response.json(EMPTY)
    }
    throw error
  }
})
