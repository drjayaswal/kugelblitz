const GITHUB_TIMEOUT_MS = 15_000
const MAX_REPO_PAGES = 20

const githubFetch = (url: string, init: RequestInit = {}) =>
  fetch(url, { ...init, signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS) })

export function getGithubAuthUrl(state: string, scopes: string[]): string {
  const clientId = process.env.GITHUB_CLIENT_ID
  if (!clientId) throw new Error("GITHUB_CLIENT_ID is not set")
  const appUrl = process.env.APP_URL ?? "http://localhost:3000"
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${appUrl}/auth/callback`,
    scope: scopes.join(" "),
    state,
  })
  return `https://github.com/login/oauth/authorize?${params}`
}

export async function exchangeCode(code: string): Promise<string> {
  const res = await githubFetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      client_id: process.env.GITHUB_CLIENT_ID,
      client_secret: process.env.GITHUB_CLIENT_SECRET,
      code,
    }),
  })
  const data = (await res.json()) as { access_token?: string; error?: string }
  if (!data.access_token) {
    throw new Error(data.error ?? "GitHub did not return an access token")
  }
  return data.access_token
}

export interface GithubUser {
  id: number
  login: string
  avatar_url: string
  name: string | null
}

export async function getGithubUser(accessToken: string): Promise<GithubUser> {
  const res = await githubFetch("https://api.github.com/user", {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/vnd.github+json",
    },
  })
  if (!res.ok) throw new Error("Failed to fetch GitHub user")
  return res.json() as Promise<GithubUser>
}

export interface GithubRepo {
  id: number
  full_name: string
  default_branch: string
  private: boolean
  description: string | null
  html_url: string
  created_at?: string
  updated_at: string
  pushed_at?: string
  language: string | null
  stargazers_count: number
  forks_count: number
}

export async function listUserRepos(accessToken: string): Promise<GithubRepo[]> {
  const repos: GithubRepo[] = []
  let page = 1
  while (page <= MAX_REPO_PAGES) {
    const res = await githubFetch(
      `https://api.github.com/user/repos?per_page=100&page=${page}&sort=updated`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/vnd.github+json",
        },
      },
    )
    if (!res.ok) throw new Error(`GitHub repository listing failed (${res.status})`)
    const batch = (await res.json()) as GithubRepo[]
    repos.push(...batch)
    if (batch.length < 100) break
    page++
  }
  return repos
}

export async function getRepoDetails(accessToken: string, fullName: string): Promise<GithubRepo | null> {
  const res = await githubFetch(`https://api.github.com/repos/${fullName}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/vnd.github+json",
    },
  })
  if (!res.ok) return null
  return res.json() as Promise<GithubRepo>
}

/**
 * Withdraws the app's access to the user's GitHub account, which invalidates every
 * token GitHub issued to it. Returns false when GitHub could not confirm it.
 */
export async function revokeGithubGrant(accessToken: string): Promise<boolean> {
  const clientId = process.env.GITHUB_CLIENT_ID ?? ""
  const credentials = Buffer.from(`${clientId}:${process.env.GITHUB_CLIENT_SECRET ?? ""}`)
  try {
    const res = await githubFetch(
      `https://api.github.com/applications/${encodeURIComponent(clientId)}/grant`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Basic ${credentials.toString("base64")}`,
          Accept: "application/vnd.github+json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ access_token: accessToken }),
      },
    )
    // 404 and 422 mean the token is already invalid
    return res.status === 204 || res.status === 404 || res.status === 422
  } catch {
    return false
  }
}

/**
 * Fetches a GitHub REST API URL with optional bearer token.
 * If GitHub responds 401 for an expired/revoked token, retries anonymously once
 * so public repositories still load seamlessly.
 */
export async function fetchGithubApi(
  url: string,
  token: string | null,
): Promise<Response> {
  const baseHeaders: Record<string, string> = {
    Accept: "application/vnd.github+json",
  }
  const res = await githubFetch(url, {
    headers: token ? { ...baseHeaders, Authorization: `Bearer ${token}` } : baseHeaders,
  })
  if (res.status === 401 && token) {
    const anonRes = await githubFetch(url, { headers: baseHeaders })
    if (anonRes.ok || anonRes.status === 204) {
      return anonRes
    }
    return res
  }
  return res
}

export async function githubErrorPayload(res: Response) {
  const body = (await res.json().catch(() => null)) as { message?: string } | null
  const message =
    typeof body?.message === "string" && body.message.trim()
      ? body.message
      : `GitHub API error (${res.status})`
  const code = res.status === 401 ? "GITHUB_RECONNECT_REQUIRED" : "GITHUB_API_ERROR"
  return { error: message, code }
}
