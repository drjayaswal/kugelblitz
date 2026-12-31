import { repoRoute } from "@/lib/api"
import { LIMITS } from "@/lib/rate-limit"
import { serveRepoData } from "@/lib/repo-github"

export const GET = repoRoute(LIMITS.github, ({ request, repo }) =>
  serveRepoData(request, repo, "branches", "/branches?per_page=100"),
)
