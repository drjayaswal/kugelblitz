import { repoRoute } from "@/lib/api"
import { LIMITS } from "@/lib/rate-limit"
import { serveRepoData } from "@/lib/repo-github"

export const GET = repoRoute(LIMITS.github, ({ request, repo }) =>
  serveRepoData(request, repo, "contributors", "/contributors?per_page=50"),
)
